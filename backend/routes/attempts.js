const express = require('express');
const { pool } = require('../db/database');
const { correctToBand, calculateOverallBand, bandToCEFR } = require('../db/bandScore');
const { requireAdminAuth } = require('../middleware/auth');
const { gradeWriting } = require('../db/writingGrader');
const { generateCertificatePdf } = require('../db/certificateGenerator');

const router = express.Router();

// POST /api/attempts/start -> start a new attempt for a student
router.post('/start', async (req, res) => {
  const { full_name, birth_date, birth_year, phone, test_id } = req.body;
  if (!full_name || !test_id) {
    return res.status(400).json({ error: 'Full name and test selection are required.' });
  }

  try {
    const { rows: testRows } = await pool.query('SELECT * FROM tests WHERE id = $1 AND is_active = 1', [test_id]);
    if (!testRows[0]) {
      return res.status(404).json({ error: 'Test not found.' });
    }

    // birth_date is stored as 'YYYY-MM-DD'; birth_year is derived from it for backward compatibility
    const derivedYear = birth_date ? Number(String(birth_date).slice(0, 4)) : (birth_year || null);

    const { rows: studentRows } = await pool.query(
      'INSERT INTO students (full_name, birth_date, birth_year, phone) VALUES ($1, $2, $3, $4) RETURNING id',
      [full_name, birth_date || null, derivedYear, phone || null]
    );
    const studentId = studentRows[0].id;

    const { rows: attemptRows } = await pool.query(
      'INSERT INTO attempts (student_id, test_id, status) VALUES ($1, $2, $3) RETURNING id',
      [studentId, test_id, 'in_progress']
    );

    res.json({ attempt_id: attemptRows[0].id, student_id: studentId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not start the attempt.' });
  }
});

// Helper: grades a given section (listening/reading) and returns the correct count
async function gradeSection(attemptId, testId, section, answers) {
  const { rows: questions } = await pool.query(
    'SELECT * FROM questions WHERE test_id = $1 AND section = $2',
    [testId, section]
  );

  let correctCount = 0;

  for (const q of questions) {
    const studentAns = answers[q.question_number] ?? answers[String(q.question_number)] ?? null;
    let isCorrect = 0;

    if (studentAns != null && q.correct_answer && q.correct_answer !== 'TBD') {
      if (q.question_type === 'mcq_multi') {
        try {
          const correctArr = JSON.parse(q.correct_answer);
          const studentArr = Array.isArray(studentAns) ? studentAns : [studentAns];
          const setsMatch = correctArr.length === studentArr.length &&
            correctArr.every((v) => studentArr.includes(v));
          isCorrect = setsMatch ? 1 : 0;
        } catch (e) {
          isCorrect = 0;
        }
      } else {
        const normalizedCorrect = String(q.correct_answer).trim().toLowerCase();
        const normalizedStudent = String(studentAns).trim().toLowerCase();
        isCorrect = normalizedCorrect === normalizedStudent ? 1 : 0;
      }
    }

    if (isCorrect) correctCount++;

    await pool.query(
      `INSERT INTO attempt_answers (attempt_id, question_id, student_answer, is_correct)
       VALUES ($1, $2, $3, $4)`,
      [
        attemptId,
        q.id,
        typeof studentAns === 'object' ? JSON.stringify(studentAns) : (studentAns ?? ''),
        isCorrect,
      ]
    );
  }

  return { correctCount, total: questions.length };
}

// Recomputes and saves the overall band from whichever of L/R/W/S are currently known
async function refreshOverallBand(attempt) {
  const overallBand = calculateOverallBand({
    listeningBand: attempt.listening_band,
    readingBand: attempt.reading_band,
    writingBand: attempt.writing_band,
    speakingBand: attempt.speaking_band,
  });
  if (overallBand != null) {
    await pool.query('UPDATE attempts SET overall_band = $1, band_score = $2 WHERE id = $3', [
      overallBand,
      overallBand,
      attempt.id,
    ]);
  }
  return overallBand;
}

async function getAttempt(id) {
  const { rows } = await pool.query('SELECT * FROM attempts WHERE id = $1', [id]);
  return rows[0];
}

// POST /api/attempts/:id/submit -> submit answers for one section (listening or reading)
// body: { section: 'listening' | 'reading', answers: { "1": "value", "15-16": ["A","C"], ... } }
router.post('/:id/submit', async (req, res) => {
  const { id } = req.params;
  const { answers, section } = req.body;
  const sec = section === 'reading' ? 'reading' : 'listening';

  try {
    const attempt = await getAttempt(id);
    if (!attempt) {
      return res.status(404).json({ error: 'Attempt not found.' });
    }
    if (attempt.status === 'completed') {
      return res.status(400).json({ error: 'This attempt has already been completed.' });
    }

    const { correctCount, total } = await gradeSection(attempt.id, attempt.test_id, sec, answers || {});
    const band = correctToBand(correctCount);

    if (sec === 'listening') {
      await pool.query('UPDATE attempts SET listening_score = $1, listening_band = $2 WHERE id = $3', [
        correctCount,
        band,
        attempt.id,
      ]);

      return res.json({
        attempt_id: attempt.id,
        section: 'listening',
        total_score: correctCount,
        total_questions: total,
        band_score: band,
      });
    }

    // Reading is the last auto-graded section -> compute a running total (writing added later)
    const updated = await getAttempt(attempt.id);
    const listeningScore = updated.listening_score || 0;
    const listeningTotal = 40;
    const overallCorrect = listeningScore + correctCount;
    const overallTotal = listeningTotal + total;

    await pool.query(
      `UPDATE attempts
       SET reading_score = $1, reading_band = $2, total_score = $3, total_questions = $4
       WHERE id = $5`,
      [correctCount, band, overallCorrect, overallTotal, attempt.id]
    );

    res.json({
      attempt_id: attempt.id,
      section: 'reading',
      total_score: correctCount,
      total_questions: total,
      band_score: band,
      listening_score: listeningScore,
      listening_band: updated.listening_band,
      overall_score: overallCorrect,
      overall_total: overallTotal,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not submit your answers.' });
  }
});

// POST /api/attempts/:id/submit-writing -> save Task 1 / Task 2 texts, then grade with AI.
// Note: the student never receives a certificate here - only their scores, so they know how
// they did. The actual PDF is released later by an admin, once Speaking has been graded too.
router.post('/:id/submit-writing', async (req, res) => {
  const { id } = req.params;
  const { task1_text, task2_text } = req.body;

  try {
    const attempt = await getAttempt(id);
    if (!attempt) {
      return res.status(404).json({ error: 'Attempt not found.' });
    }

    await pool.query(
      `UPDATE attempts
       SET writing_task1_text = $1, writing_task2_text = $2, finished_at = NOW(), status = 'completed'
       WHERE id = $3`,
      [task1_text || '', task2_text || '', attempt.id]
    );

    // Try to grade Writing with AI right away. If it fails (e.g. no API key configured),
    // we still mark the attempt as completed - an admin can trigger grading later.
    let writingGrading = null;
    let gradingError = null;
    try {
      writingGrading = await gradeWriting(task1_text || '', task2_text || '');
    } catch (err) {
      gradingError = err.message;
    }

    if (writingGrading) {
      await pool.query(
        `UPDATE attempts
         SET writing_task1_band = $1, writing_task2_band = $2, writing_band = $3,
             writing_feedback = $4, writing_graded_at = NOW()
         WHERE id = $5`,
        [
          writingGrading.task1_band,
          writingGrading.task2_band,
          writingGrading.writing_band,
          writingGrading.feedback,
          attempt.id,
        ]
      );
    }

    const updated = await getAttempt(id);
    const overallBand = await refreshOverallBand(updated);

    res.json({
      attempt_id: attempt.id,
      listening_score: updated.listening_score,
      listening_band: updated.listening_band,
      reading_score: updated.reading_score,
      reading_band: updated.reading_band,
      writing_band: updated.writing_band,
      writing_task1_band: updated.writing_task1_band,
      writing_task2_band: updated.writing_task2_band,
      writing_feedback: updated.writing_feedback ? JSON.parse(updated.writing_feedback) : null,
      overall_band: overallBand,
      writing_submitted: true,
      writing_grading_error: gradingError,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not submit your Writing answers.' });
  }
});

// POST /api/attempts/:id/grade-writing -> (re-)grade Writing with AI, e.g. if it failed at submit time
// Admin-protected: retrying AI grading is an administrative action
router.post('/:id/grade-writing', requireAdminAuth, async (req, res) => {
  const { id } = req.params;

  try {
    const attempt = await getAttempt(id);
    if (!attempt) {
      return res.status(404).json({ error: 'Attempt not found.' });
    }

    const writingGrading = await gradeWriting(attempt.writing_task1_text || '', attempt.writing_task2_text || '');

    await pool.query(
      `UPDATE attempts
       SET writing_task1_band = $1, writing_task2_band = $2, writing_band = $3,
           writing_feedback = $4, writing_graded_at = NOW()
       WHERE id = $5`,
      [
        writingGrading.task1_band,
        writingGrading.task2_band,
        writingGrading.writing_band,
        writingGrading.feedback,
        attempt.id,
      ]
    );

    const updated = await getAttempt(id);
    const overallBand = await refreshOverallBand(updated);

    res.json({ success: true, ...writingGrading, overall_band: overallBand });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || 'Failed to grade writing.' });
  }
});

// PATCH /api/attempts/:id/speaking -> admin manually enters the Speaking band (0-9, 0.5 steps)
router.patch('/:id/speaking', requireAdminAuth, async (req, res) => {
  const { id } = req.params;
  const { speaking_band } = req.body;

  const band = Number(speaking_band);
  if (isNaN(band) || band < 0 || band > 9) {
    return res.status(400).json({ error: 'Speaking band must be a number between 0 and 9.' });
  }

  try {
    const attempt = await getAttempt(id);
    if (!attempt) {
      return res.status(404).json({ error: 'Attempt not found.' });
    }

    await pool.query('UPDATE attempts SET speaking_band = $1, speaking_graded_at = NOW() WHERE id = $2', [
      band,
      attempt.id,
    ]);

    const updated = await getAttempt(id);
    const overallBand = await refreshOverallBand(updated);

    res.json({ success: true, speaking_band: band, overall_band: overallBand });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not save the Speaking band.' });
  }
});

// PATCH /api/attempts/:id/release-certificate -> admin marks the certificate as ready/released
router.patch('/:id/release-certificate', requireAdminAuth, async (req, res) => {
  const { id } = req.params;
  try {
    const attempt = await getAttempt(id);
    if (!attempt) {
      return res.status(404).json({ error: 'Attempt not found.' });
    }
    await pool.query('UPDATE attempts SET certificate_released = 1 WHERE id = $1', [id]);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not release the certificate.' });
  }
});

// GET /api/attempts/:id/certificate -> download the PDF certificate (ADMIN ONLY).
// Students never receive this directly - certificates are handed out by an administrator
// once Speaking has been graded.
router.get('/:id/certificate', requireAdminAuth, async (req, res) => {
  const { id } = req.params;

  try {
    const { rows } = await pool.query(
      `SELECT a.*, s.full_name, s.birth_year, s.birth_date, t.title AS test_title
       FROM attempts a
       JOIN students s ON a.student_id = s.id
       JOIN tests t ON a.test_id = t.id
       WHERE a.id = $1`,
      [id]
    );
    const attempt = rows[0];

    if (!attempt) {
      return res.status(404).json({ error: 'Attempt not found.' });
    }
    if (attempt.status !== 'completed') {
      return res.status(400).json({ error: 'This attempt is not completed yet.' });
    }

    const pdfBuffer = await generateCertificatePdf({
      studentName: attempt.full_name,
      birthDate: attempt.birth_date,
      birthYear: attempt.birth_year,
      testTitle: attempt.test_title,
      testDate: new Date(attempt.finished_at || attempt.started_at).toLocaleDateString('en-GB', {
        year: 'numeric', month: 'long', day: 'numeric',
      }),
      listeningBand: attempt.listening_band,
      readingBand: attempt.reading_band,
      writingBand: attempt.writing_band,
      speakingBand: attempt.speaking_band,
      overallBand: attempt.overall_band,
      cefrLevel: bandToCEFR(attempt.overall_band),
      certificateId: `ALZ-${String(attempt.id).padStart(6, '0')}`,
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="IELTS-Mock-Certificate-${attempt.id}.pdf"`);
    res.send(pdfBuffer);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to generate the certificate PDF.' });
  }
});

// GET /api/attempts/stats/overview (admin-protected) -> aggregate stats: totals, monthly breakdown,
// and per-question wrong-answer counts across all attempts
router.get('/stats/overview', requireAdminAuth, async (req, res) => {
  try {
    const { rows: totalRows } = await pool.query('SELECT COUNT(*) AS c FROM attempts');
    const totalAttempts = Number(totalRows[0].c);

    const { rows: completedRows } = await pool.query(
      "SELECT COUNT(*) AS c FROM attempts WHERE status = 'completed'"
    );
    const completedAttempts = Number(completedRows[0].c);

    // Monthly breakdown: how many attempts were started in each calendar month
    const { rows: monthlyRows } = await pool.query(`
      SELECT to_char(started_at, 'YYYY-MM') AS month, COUNT(*) AS count
      FROM attempts
      GROUP BY month
      ORDER BY month ASC
    `);

    // Per-question wrong-answer counts, grouped by test/section/question number
    const { rows: questionStatsRows } = await pool.query(`
      SELECT
        q.test_id,
        q.section,
        q.question_number,
        q.question_text,
        COUNT(*) AS total_answered,
        SUM(CASE WHEN aa.is_correct = 0 THEN 1 ELSE 0 END) AS wrong_count
      FROM attempt_answers aa
      JOIN questions q ON aa.question_id = q.id
      GROUP BY q.test_id, q.section, q.question_number, q.question_text
      ORDER BY q.section, q.question_number
    `);

    // Full student list: who took the test, when, and their overall band
    const { rows: studentRows } = await pool.query(`
      SELECT
        a.id AS attempt_id,
        s.full_name,
        s.birth_date,
        s.birth_year,
        t.test_number,
        a.overall_band,
        a.listening_band,
        a.reading_band,
        a.writing_band,
        a.speaking_band,
        a.status,
        a.started_at,
        a.finished_at
      FROM attempts a
      JOIN students s ON a.student_id = s.id
      JOIN tests t ON a.test_id = t.id
      ORDER BY a.started_at DESC
    `);

    res.json({
      total_attempts: totalAttempts,
      completed_attempts: completedAttempts,
      monthly: monthlyRows.map((m) => ({ month: m.month, count: Number(m.count) })),
      question_stats: questionStatsRows.map((q) => ({
        ...q,
        total_answered: Number(q.total_answered),
        wrong_count: Number(q.wrong_count),
      })),
      students: studentRows,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not load statistics.' });
  }
});

// ============ ADMIN: view all results ============
// GET /api/attempts (admin-protected) -> list of all attempts
router.get('/', requireAdminAuth, async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT
        a.id AS attempt_id,
        s.full_name,
        s.birth_year,
        s.birth_date,
        s.phone,
        t.title AS test_title,
        t.test_number,
        a.listening_score,
        a.listening_band,
        a.reading_score,
        a.reading_band,
        a.writing_band,
        a.speaking_band,
        a.overall_band,
        a.total_score,
        a.total_questions,
        a.band_score,
        a.certificate_released,
        CASE WHEN a.writing_task1_text IS NOT NULL AND a.writing_task1_text != '' THEN 1 ELSE 0 END AS has_writing,
        a.status,
        a.started_at,
        a.finished_at
      FROM attempts a
      JOIN students s ON a.student_id = s.id
      JOIN tests t ON a.test_id = t.id
      ORDER BY a.started_at DESC
    `);

    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not load results.' });
  }
});

// GET /api/attempts/:id (admin-protected) -> full detail for one attempt, including every answer
router.get('/:id', requireAdminAuth, async (req, res) => {
  const { id } = req.params;

  try {
    const { rows } = await pool.query(
      `SELECT a.*, s.full_name, s.birth_year, s.birth_date, s.phone, t.title AS test_title
       FROM attempts a
       JOIN students s ON a.student_id = s.id
       JOIN tests t ON a.test_id = t.id
       WHERE a.id = $1`,
      [id]
    );
    const attempt = rows[0];

    if (!attempt) {
      return res.status(404).json({ error: 'Attempt not found.' });
    }

    const { rows: answers } = await pool.query(
      `SELECT aa.*, q.section, q.question_number, q.question_type, q.question_text, q.correct_answer
       FROM attempt_answers aa
       JOIN questions q ON aa.question_id = q.id
       WHERE aa.attempt_id = $1
       ORDER BY q.section, q.question_number`,
      [id]
    );

    res.json({
      attempt: {
        ...attempt,
        writing_feedback: attempt.writing_feedback ? JSON.parse(attempt.writing_feedback) : null,
      },
      answers,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not load this attempt.' });
  }
});

module.exports = router;

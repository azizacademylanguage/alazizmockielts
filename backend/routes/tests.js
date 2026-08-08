const express = require('express');
const { pool } = require('../db/database');
const { requireAdminAuth } = require('../middleware/auth');
const { getWritingPrompts } = require('../db/writingGrader');

const router = express.Router();

// GET /api/tests -> active mock tests only (public, for students)
router.get('/', async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, title, test_number, audio_path FROM tests WHERE is_active = 1 ORDER BY test_number'
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not load tests.' });
  }
});

// GET /api/tests/random -> one random active test for Browse Mock Tests.
router.get('/random', async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, title, test_number, audio_path FROM tests WHERE is_active = 1 ORDER BY RANDOM() LIMIT 1'
    );
    if (!rows[0]) return res.status(404).json({ error: 'No active mock tests are available.' });
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not choose a mock test.' });
  }
});

// Admin can see and enable/disable every test.
router.get('/admin/all', requireAdminAuth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, title, test_number, audio_path, is_active FROM tests ORDER BY test_number'
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not load mock tests.' });
  }
});

router.patch('/admin/:id/active', requireAdminAuth, async (req, res) => {
  const isActive = req.body.is_active ? 1 : 0;
  try {
    const result = await pool.query('UPDATE tests SET is_active = $1 WHERE id = $2', [isActive, req.params.id]);
    if (!result.rowCount) return res.status(404).json({ error: 'Mock test not found.' });
    res.json({ success: true, id: Number(req.params.id), is_active: isActive });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not update the mock test.' });
  }
});

// One source of truth for Writing prompts: the same text is shown to students and sent to AI.
router.get('/:id/writing-prompts', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT id, title, test_number, is_active FROM tests WHERE id = $1', [req.params.id]);
    const test = rows[0];
    if (!test) return res.status(404).json({ error: 'Test not found.' });
    res.json({ test, prompts: getWritingPrompts(test.test_number) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not load Writing prompts.' });
  }
});

// GET /api/tests/:id/questions?section=listening|reading -> questions for a test section (no answers, for students)
router.get('/:id/questions', async (req, res) => {
  const { id } = req.params;
  const section = req.query.section === 'reading' ? 'reading' : 'listening';

  try {
    const { rows: testRows } = await pool.query(
      'SELECT id, title, test_number, audio_path, is_active FROM tests WHERE id = $1',
      [id]
    );
    const test = testRows[0];
    if (!test) {
      return res.status(404).json({ error: 'Test not found.' });
    }

    const { rows: questions } = await pool.query(
      `SELECT id, part_number, question_number, question_type, question_text, options_json
       FROM questions
       WHERE test_id = $1 AND section = $2
       ORDER BY question_number`,
      [id, section]
    );

    const formatted = questions.map((q) => ({
      id: q.id,
      part: q.part_number,
      number: q.question_number,
      type: q.question_type,
      text: q.question_text,
      options: q.options_json ? JSON.parse(q.options_json) : null,
    }));

    res.json({ test, section, questions: formatted });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not load questions.' });
  }
});

module.exports = router;

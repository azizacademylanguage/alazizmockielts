import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/client';
import AdminLayout from '../components/AdminLayout';
import '../styles/admin.css';
import '../styles/attemptDetail.css';

function formatStudentAnswer(raw) {
  if (raw == null || raw === '') return '—';
  // multi-select answers are stored as a JSON array string, e.g. ["A","D"]
  if (typeof raw === 'string' && raw.trim().startsWith('[')) {
    try {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return arr.filter(Boolean).join(', ') || '—';
    } catch (e) {
      // fall through to plain text
    }
  }
  return raw;
}

function formatCorrectAnswer(raw) {
  if (raw == null || raw === 'TBD') return 'Not entered yet';
  if (typeof raw === 'string' && raw.trim().startsWith('[')) {
    try {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return arr.join(', ');
    } catch (e) {
      // fall through
    }
  }
  return raw;
}

function SectionTable({ title, answers }) {
  if (answers.length === 0) return null;
  const correctCount = answers.filter((a) => a.is_correct).length;

  return (
    <div className="detail-card">
      <div className="detail-card-header">
        <div className="detail-card-title">{title}</div>
        <div className="detail-card-score">{correctCount} / {answers.length} correct</div>
      </div>
      <table className="detail-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Question</th>
            <th>Correct answer</th>
            <th>Student's answer</th>
            <th>Result</th>
          </tr>
        </thead>
        <tbody>
          {answers.map((a) => (
            <tr key={a.id} className={a.is_correct ? 'row-correct' : 'row-incorrect'}>
              <td className="detail-qnum">{a.question_number}</td>
              <td className="detail-qtext">{a.question_text || '—'}</td>
              <td>{formatCorrectAnswer(a.correct_answer)}</td>
              <td>{formatStudentAnswer(a.student_answer)}</td>
              <td className="detail-result">
                {a.is_correct ? <span className="tick-good">✓</span> : <span className="tick-bad">✗</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function AttemptDetail() {
  const { attemptId } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [candidateId, setCandidateId] = useState('');
  const [sex, setSex] = useState('');
  const [savingCandidate, setSavingCandidate] = useState(false);
  const [candidateMessage, setCandidateMessage] = useState('');
  const [certificateReleased, setCertificateReleased] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem('admin_token');
    if (!token) {
      navigate('/admin/login');
      return;
    }
    api.get(`/attempts/${attemptId}`, { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => {
        setData(res.data);
        setCandidateId(res.data.attempt.candidate_id || '');
        setSex(res.data.attempt.sex || '');
        setCertificateReleased(Boolean(res.data.attempt.certificate_released));
      })
      .catch((err) => {
        if (err.response?.status === 401) {
          localStorage.removeItem('admin_token');
          navigate('/admin/login');
        } else {
          setError('Could not load this attempt.');
        }
      })
      .finally(() => setLoading(false));
  }, [attemptId]);

  async function saveCandidateDetails() {
    if (!candidateId.trim() || !sex) {
      setCandidateMessage('Candidate ID and Sex are required.');
      return;
    }
    const token = localStorage.getItem('admin_token');
    setSavingCandidate(true);
    setCandidateMessage('');
    try {
      const res = await api.patch(`/attempts/${attemptId}/candidate-details`, {
        candidate_id: candidateId,
        sex,
      }, { headers: { Authorization: `Bearer ${token}` } });
      setCandidateId(res.data.candidate_id);
      setData((current) => ({
        ...current,
        attempt: { ...current.attempt, candidate_id: res.data.candidate_id, sex: res.data.sex, certificate_released: 0 },
      }));
      setCertificateReleased(false);
      setCandidateMessage('Candidate details saved.');
    } catch (err) {
      setCandidateMessage(err.response?.data?.error || 'Could not save candidate details.');
    } finally {
      setSavingCandidate(false);
    }
  }

  async function releaseCertificate() {
    const token = localStorage.getItem('admin_token');
    setCandidateMessage('');
    try {
      await api.patch(`/attempts/${attemptId}/release-certificate`, {}, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setCertificateReleased(true);
      setCandidateMessage('Certificate released. The student can now download it with their recovery code.');
    } catch (err) {
      setCandidateMessage(err.response?.data?.error || 'Could not release the certificate.');
    }
  }

  async function downloadCertificate() {
    const token = localStorage.getItem('admin_token');
    try {
      const res = await api.get(`/attempts/${attemptId}/certificate`, {
        responseType: 'blob',
        headers: { Authorization: `Bearer ${token}` },
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `AL-AZIZ-TRF-${candidateId || attemptId}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setCandidateMessage(err.response?.data?.error || 'Could not generate the certificate.');
    }
  }

  if (loading) {
    return (
      <AdminLayout title="Loading..." backTo="/admin/dashboard">
        <div className="admin-empty">Loading...</div>
      </AdminLayout>
    );
  }
  if (error || !data) {
    return (
      <AdminLayout title="Attempt not found" backTo="/admin/dashboard">
        <div className="error-text">{error || 'Attempt not found.'}</div>
      </AdminLayout>
    );
  }

  const { attempt, answers } = data;
  const listeningAnswers = answers.filter((a) => a.section === 'listening');
  const readingAnswers = answers.filter((a) => a.section === 'reading');
  const feedback = attempt.writing_feedback;

  return (
    <AdminLayout
      title={attempt.full_name}
      subtitle={`${attempt.test_title} · Born ${attempt.birth_date ? new Date(attempt.birth_date).toLocaleDateString('en-GB') : (attempt.birth_year || '—')} · Started ${new Date(attempt.started_at).toLocaleString('en-GB')}`}
      backTo="/admin/dashboard"
    >
      <div className="admin-stats">
        <div className="stat-card resume-detail-card">
          <div className="stat-value resume-detail-code">{attempt.resume_code ? `${attempt.resume_code.slice(0, 3)} ${attempt.resume_code.slice(3)}` : '—'}</div>
          <div className="stat-label">Recovery code</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{attempt.listening_score != null ? attempt.listening_score : '—'}<span className="stat-value-sub">/40</span></div>
          <div className="stat-label">Listening ({attempt.listening_band ?? '—'})</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{attempt.reading_score != null ? attempt.reading_score : '—'}<span className="stat-value-sub">/40</span></div>
          <div className="stat-label">Reading ({attempt.reading_band ?? '—'})</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{attempt.writing_band != null ? Number(attempt.writing_band).toFixed(1) : '—'}</div>
          <div className="stat-label">Writing band</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{attempt.speaking_band != null ? Number(attempt.speaking_band).toFixed(1) : '—'}</div>
          <div className="stat-label">Speaking band</div>
        </div>
        <div className="stat-card">
          <div className="stat-value accent">{attempt.overall_band != null ? Number(attempt.overall_band).toFixed(1) : '—'}</div>
          <div className="stat-label">Overall band</div>
        </div>
      </div>

      <div className="detail-card candidate-admin-card">
        <div className="detail-card-header">
          <div>
            <div className="detail-card-title">Certificate candidate details</div>
            <div className="candidate-admin-help">The student enters their names. Candidate ID and Sex are completed by the administrator.</div>
          </div>
          {attempt.status === 'completed' && (
            <button
              className="candidate-download-btn"
              onClick={downloadCertificate}
              disabled={attempt.speaking_band == null || !candidateId || !sex}
              title={attempt.speaking_band == null ? 'Enter a Speaking band first' : (!candidateId || !sex ? 'Save Candidate ID and Sex first' : '')}
            >
              Download certificate
            </button>
          )}
        </div>

        <div className="candidate-admin-grid">
          <label>
            <span>Family Name</span>
            <input value={attempt.family_name || attempt.full_name || ''} readOnly />
          </label>
          <label>
            <span>First Name(s)</span>
            <input value={attempt.first_name || attempt.full_name || ''} readOnly />
          </label>
          <label>
            <span>Candidate ID</span>
            <input
              value={candidateId}
              onChange={(e) => setCandidateId(e.target.value.toUpperCase())}
              placeholder="e.g. AZ170001"
              maxLength={30}
            />
          </label>
          <label>
            <span>Sex (M/F)</span>
            <select value={sex} onChange={(e) => setSex(e.target.value)}>
              <option value="">Select...</option>
              <option value="M">M</option>
              <option value="F">F</option>
            </select>
          </label>
          <label>
            <span>Country of Nationality</span>
            <input value="UZBEKISTAN" readOnly />
          </label>
          <label>
            <span>First Language</span>
            <input value="UZBEK" readOnly />
          </label>
        </div>
        <div className="candidate-admin-actions">
          <button className="candidate-save-btn" onClick={saveCandidateDetails} disabled={savingCandidate}>
            {savingCandidate ? 'Saving...' : 'Save candidate details'}
          </button>
          <button
            className={`candidate-release-btn ${certificateReleased ? 'released' : ''}`}
            onClick={releaseCertificate}
            disabled={certificateReleased || attempt.status !== 'completed' || attempt.speaking_band == null || !candidateId || !sex}
          >
            {certificateReleased ? 'Released to student' : 'Release certificate to student'}
          </button>
          {candidateMessage && <span className="candidate-admin-message">{candidateMessage}</span>}
        </div>
      </div>

      <SectionTable title="Listening — question by question" answers={listeningAnswers} />
      <SectionTable title="Reading — question by question" answers={readingAnswers} />

      {(attempt.writing_task1_text || attempt.writing_task2_text) && (
        <div className="detail-card">
          <div className="detail-card-header">
            <div className="detail-card-title">Writing</div>
            {attempt.writing_band != null && (
              <div className="detail-card-score">Overall Writing band: {Number(attempt.writing_band).toFixed(1)}</div>
            )}
          </div>

          <div className="writing-block">
            <div className="writing-block-header">
              <span>Task 1</span>
              {attempt.writing_task1_band != null && <span className="band-pill">{Number(attempt.writing_task1_band).toFixed(1)}</span>}
            </div>
            <div className="writing-block-text">{attempt.writing_task1_text || '(No response submitted.)'}</div>
            {feedback?.task1_feedback && (
              <div className="writing-block-feedback"><b>AI feedback:</b> {feedback.task1_feedback}</div>
            )}
          </div>

          <div className="writing-block">
            <div className="writing-block-header">
              <span>Task 2</span>
              {attempt.writing_task2_band != null && <span className="band-pill">{Number(attempt.writing_task2_band).toFixed(1)}</span>}
            </div>
            <div className="writing-block-text">{attempt.writing_task2_text || '(No response submitted.)'}</div>
            {feedback?.task2_feedback && (
              <div className="writing-block-feedback"><b>AI feedback:</b> {feedback.task2_feedback}</div>
            )}
          </div>

          {(feedback?.strengths || feedback?.improvements) && (
            <div className="writing-summary">
              {feedback?.strengths && <div><b>Strengths:</b> {feedback.strengths}</div>}
              {feedback?.improvements && <div><b>To improve:</b> {feedback.improvements}</div>}
            </div>
          )}
        </div>
      )}
    </AdminLayout>
  );
}

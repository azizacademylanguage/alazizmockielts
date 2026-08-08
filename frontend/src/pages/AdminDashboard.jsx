import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import AdminLayout from '../components/AdminLayout';
import '../styles/admin.css';

const SPEAKING_OPTIONS = [];
for (let b = 0; b <= 9; b += 0.5) SPEAKING_OPTIONS.push(b);

export default function AdminDashboard() {
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [gradingId, setGradingId] = useState(null);
  const [speakingDrafts, setSpeakingDrafts] = useState({});
  const [savingSpeakingId, setSavingSpeakingId] = useState(null);
  const [copiedCode, setCopiedCode] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    const token = localStorage.getItem('admin_token');
    if (!token) {
      navigate('/admin/login');
      return;
    }
    loadAttempts(token);
  }, []);

  function loadAttempts(token) {
    setLoading(true);
    api.get('/attempts', { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => setAttempts(res.data))
      .catch((err) => {
        if (err.response?.status === 401) {
          localStorage.removeItem('admin_token');
          navigate('/admin/login');
        } else {
          setError('Could not load results.');
        }
      })
      .finally(() => setLoading(false));
  }

  async function handleRetryGrading(attemptId) {
    const token = localStorage.getItem('admin_token');
    setGradingId(attemptId);
    try {
      await api.post(`/attempts/${attemptId}/grade-writing`, {}, {
        headers: { Authorization: `Bearer ${token}` },
      });
      loadAttempts(token);
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to grade writing.');
    } finally {
      setGradingId(null);
    }
  }

  async function handleSaveSpeaking(attemptId) {
    const token = localStorage.getItem('admin_token');
    const value = speakingDrafts[attemptId];
    if (value === undefined || value === '') return;
    setSavingSpeakingId(attemptId);
    try {
      await api.patch(`/attempts/${attemptId}/speaking`, { speaking_band: Number(value) }, {
        headers: { Authorization: `Bearer ${token}` },
      });
      loadAttempts(token);
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to save the Speaking band.');
    } finally {
      setSavingSpeakingId(null);
    }
  }

  async function handleDownloadCertificate(attemptId) {
    const token = localStorage.getItem('admin_token');
    try {
      const res = await api.get(`/attempts/${attemptId}/certificate`, {
        responseType: 'blob',
        headers: { Authorization: `Bearer ${token}` },
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `IELTS-Mock-Certificate-${attemptId}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert('Could not generate the certificate for this attempt.');
    }
  }

  async function copyResumeCode(code) {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode((current) => current === code ? null : current), 1600);
    } catch {
      window.prompt('Copy this recovery code:', code);
    }
  }

  const completedCount = attempts.filter((a) => a.status === 'completed').length;
  const scoredCompleted = attempts.filter((a) => a.status === 'completed' && a.overall_band != null);
  const avgBand = scoredCompleted.length > 0
    ? (scoredCompleted.reduce((sum, a) => sum + Number(a.overall_band), 0) / scoredCompleted.length).toFixed(1)
    : '—';

  return (
    <AdminLayout title="Results" subtitle="Every mock test attempt, scored and ready to review.">
      <div className="admin-stats">
        <div className="stat-card">
          <div className="stat-value">{attempts.length}</div>
          <div className="stat-label">Total attempts</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{completedCount}</div>
          <div className="stat-label">Completed</div>
        </div>
        <div className="stat-card">
          <div className="stat-value accent">{avgBand}</div>
          <div className="stat-label">Average band</div>
        </div>
      </div>

      {loading && <div className="admin-empty">Loading...</div>}
      {error && <div className="error-text">{error}</div>}

      {!loading && attempts.length === 0 && (
        <div className="admin-empty">No one has taken a mock test yet.</div>
      )}

      {!loading && attempts.length > 0 && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>DOB</th>
                <th>Test</th>
                <th>Recovery code</th>
                <th>Listening</th>
                <th>Reading</th>
                <th>Writing</th>
                <th>Speaking</th>
                <th>Overall</th>
                <th>Status</th>
                <th>Started</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {attempts.map((a) => (
                <tr key={a.attempt_id}>
                  <td className="cell-name">{a.full_name}</td>
                  <td>{a.birth_date ? new Date(a.birth_date).toLocaleDateString('en-GB') : (a.birth_year || '—')}</td>
                  <td>Cambridge 17 Mock {a.test_number}</td>
                  <td>
                    <button className={`resume-code-pill ${copiedCode === a.resume_code ? 'copied' : ''}`} onClick={() => copyResumeCode(a.resume_code)} title="Copy recovery code">
                      <span>{a.resume_code ? `${a.resume_code.slice(0, 3)} ${a.resume_code.slice(3)}` : '—'}</span>
                      <small>{copiedCode === a.resume_code ? 'Copied' : 'Copy'}</small>
                    </button>
                  </td>
                  <td>
                    {a.listening_score != null ? (
                      <span className="score-stack">
                        <span className="score-main">{a.listening_score}/40</span>
                        <span className="score-sub">{a.listening_band ?? '—'}</span>
                      </span>
                    ) : '—'}
                  </td>
                  <td>
                    {a.reading_score != null ? (
                      <span className="score-stack">
                        <span className="score-main">{a.reading_score}/40</span>
                        <span className="score-sub">{a.reading_band ?? '—'}</span>
                      </span>
                    ) : '—'}
                  </td>
                  <td>
                    {a.writing_band != null
                      ? <span className="band-pill">{Number(a.writing_band).toFixed(1)}</span>
                      : a.has_writing
                        ? (
                          <button
                            className="retry-btn"
                            onClick={() => handleRetryGrading(a.attempt_id)}
                            disabled={gradingId === a.attempt_id}
                          >
                            {gradingId === a.attempt_id ? 'Grading...' : 'Grade AI'}
                          </button>
                        )
                        : '—'}
                  </td>
                  <td>
                    {a.status !== 'completed' ? '—' : a.speaking_band != null ? (
                      <span className="band-pill">{Number(a.speaking_band).toFixed(1)}</span>
                    ) : (
                      <div className="speaking-input-row">
                        <select
                          className="speaking-select"
                          value={speakingDrafts[a.attempt_id] ?? ''}
                          onChange={(e) => setSpeakingDrafts((prev) => ({ ...prev, [a.attempt_id]: e.target.value }))}
                        >
                          <option value="">Band...</option>
                          {SPEAKING_OPTIONS.map((b) => (
                            <option key={b} value={b}>{b.toFixed(1)}</option>
                          ))}
                        </select>
                        <button
                          className="retry-btn"
                          onClick={() => handleSaveSpeaking(a.attempt_id)}
                          disabled={savingSpeakingId === a.attempt_id || !speakingDrafts[a.attempt_id]}
                        >
                          {savingSpeakingId === a.attempt_id ? '...' : 'Save'}
                        </button>
                      </div>
                    )}
                  </td>
                  <td>{a.overall_band != null ? <span className="band-pill band-pill-strong">{Number(a.overall_band).toFixed(1)}</span> : '—'}</td>
                  <td>
                    <span className={`status-pill ${a.status}`}>
                      {a.status === 'completed' ? 'Completed' : 'In progress'}
                    </span>
                  </td>
                  <td>
                    <span className="score-stack">
                      <span className="score-main">{new Date(a.started_at).toLocaleDateString('en-GB')}</span>
                      <span className="score-sub">{new Date(a.started_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
                    </span>
                  </td>
                  <td>
                    <div className="table-actions">
                      <button className="retry-btn" onClick={() => navigate(`/admin/attempt/${a.attempt_id}`)}>
                        View
                      </button>
                      {a.status === 'completed' && (
                        <button
                          className="retry-btn"
                          onClick={() => handleDownloadCertificate(a.attempt_id)}
                          disabled={a.speaking_band == null || !a.candidate_id || !a.sex}
                          title={a.speaking_band == null
                            ? 'Enter a Speaking band first'
                            : (!a.candidate_id || !a.sex ? 'Open View and save Candidate ID and Sex first' : '')}
                        >
                          Cert.
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminLayout>
  );
}

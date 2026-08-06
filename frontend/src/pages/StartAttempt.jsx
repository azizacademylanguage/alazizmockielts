import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/client';
import BackHomeLink from '../components/BackHomeLink';
import { exitExamFullscreen, requestExamFullscreen } from '../components/ExamLockdown';
import '../styles/home.css';

const today = new Date();
const maxDate = today.toISOString().split('T')[0];
const minDate = '1930-01-01';

export default function StartAttempt() {
  const { testId } = useParams();
  const navigate = useNavigate();

  const [firstName, setFirstName] = useState('');
  const [familyName, setFamilyName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleStart() {
    if (!firstName.trim()) {
      setError('Please enter your first name.');
      return;
    }
    if (!familyName.trim()) {
      setError('Please enter your family name.');
      return;
    }
    if (!birthDate) {
      setError('Please enter your date of birth.');
      return;
    }

    setError('');
    setLoading(true);
    sessionStorage.setItem('exam_lock_active', 'true');
    await requestExamFullscreen();
    try {
      const res = await api.post('/attempts/start', {
        first_name: firstName.trim(),
        family_name: familyName.trim(),
        birth_date: birthDate,
        test_id: Number(testId),
      });
      sessionStorage.setItem(`attempt_resume_code_${res.data.attempt_id}`, res.data.resume_code);
      navigate(`/test/${testId}/attempt/${res.data.attempt_id}`);
    } catch (err) {
      setError(err.response?.data?.error || 'Something went wrong. Please check that the backend is running.');
      sessionStorage.removeItem('exam_lock_active');
      await exitExamFullscreen();
      setLoading(false);
    }
  }

  return (
    <div className="home-screen">
      <BackHomeLink />

      <div className="brand-eyebrow">AL-AZIZ · IELTS MOCK TEST</div>
      <div className="brand-title">Before we begin</div>
      <div className="brand-sub">
        Enter your details so we can generate your Test Report certificate at the end.
      </div>

      <div className="form-box">
        <label className="form-label">First Name(s)</label>
        <input
          className="form-input"
          type="text"
          placeholder="e.g. Aziz"
          value={firstName}
          onChange={(e) => setFirstName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') handleStart(); }}
          autoComplete="given-name"
          autoFocus
        />

        <label className="form-label">Family Name</label>
        <input
          className="form-input"
          type="text"
          placeholder="e.g. Karimov"
          value={familyName}
          onChange={(e) => setFamilyName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') handleStart(); }}
          autoComplete="family-name"
        />

        <label className="form-label">Date of birth</label>
        <input
          className="form-input"
          type="date"
          value={birthDate}
          onChange={(e) => setBirthDate(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') handleStart(); }}
          min={minDate}
          max={maxDate}
        />
      </div>

      {error && <div className="error-text">{error}</div>}

      <button className="start-btn" onClick={handleStart} disabled={loading}>
        {loading ? 'Starting...' : 'Start Mock Test'}
      </button>

      <div className="warn-note">
        <b>Note:</b> once you press "Start Mock Test", the Listening audio loads automatically and
        begins playing right away — it cannot be paused. You'll have 35 minutes for Listening.
      </div>
    </div>
  );
}

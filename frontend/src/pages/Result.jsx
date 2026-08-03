import { useNavigate, useLocation } from 'react-router-dom';
import '../styles/result.css';

export default function Result() {
  const navigate = useNavigate();
  const location = useLocation();
  const data = location.state;

  if (!data) {
    return (
      <div className="result-screen">
        <div className="brand-title">No result found</div>
        <div className="brand-sub">Please start the mock test again.</div>
        <button className="start-btn" onClick={() => navigate('/')}>Back to home</button>
      </div>
    );
  }

  const feedback = data.writing_feedback;

  return (
    <div className="result-screen">
      <div className="big-check">
        <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </div>
      <div className="brand-title">Mock test completed</div>

      <div className="result-score">
        <div className="score-item">
          <div className="score-value">{data.listening_score != null ? `${data.listening_score}/40` : '—'}</div>
          <div className="score-label">Listening</div>
        </div>
        <div className="score-divider" />
        <div className="score-item">
          <div className="score-value">{data.reading_score != null ? `${data.reading_score}/40` : '—'}</div>
          <div className="score-label">Reading</div>
        </div>
        <div className="score-divider" />
        <div className="score-item">
          <div className="score-value">{data.writing_band != null ? Number(data.writing_band).toFixed(1) : '—'}</div>
          <div className="score-label">Writing</div>
        </div>
      </div>

      {data.writing_grading_error && (
        <div className="error-text" style={{ marginBottom: 8 }}>
          Writing could not be graded automatically. An administrator will review it.
        </div>
      )}

      {feedback && (
        <div className="feedback-box">
          <div className="feedback-title">Writing feedback</div>
          {data.writing_task1_band != null && (
            <div className="feedback-row">
              <span className="feedback-label">Task 1 ({Number(data.writing_task1_band).toFixed(1)}):</span> {feedback.task1_feedback}
            </div>
          )}
          {data.writing_task2_band != null && (
            <div className="feedback-row">
              <span className="feedback-label">Task 2 ({Number(data.writing_task2_band).toFixed(1)}):</span> {feedback.task2_feedback}
            </div>
          )}
          {feedback.strengths && (
            <div className="feedback-row"><span className="feedback-label">Strengths:</span> {feedback.strengths}</div>
          )}
          {feedback.improvements && (
            <div className="feedback-row"><span className="feedback-label">To improve:</span> {feedback.improvements}</div>
          )}
        </div>
      )}

      <div className="pending-box">
        <div className="pending-title">Your Speaking score and certificate are pending</div>
        <div className="pending-text">
          An administrator will assess your Speaking performance and prepare your official Test Report
          certificate. Please contact your test centre to receive it - it is not available for
          download here.
        </div>
      </div>

      <button className="secondary-btn" onClick={() => navigate('/')}>Back to home</button>
    </div>
  );
}

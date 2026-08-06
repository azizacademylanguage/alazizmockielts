import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/client';
import { attemptRoute, loadAttemptProgress, saveAttemptProgress } from '../api/attemptProgress';
import '../styles/test.css';
import '../styles/reading.css';
import '../styles/writing.css';
import TextAnnotator from '../components/TextAnnotator';

const WRITING_SECONDS = 60 * 60;

function countWords(text) {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export default function WritingTest() {
  const { testId, attemptId } = useParams();
  const navigate = useNavigate();

  const [currentTask, setCurrentTask] = useState(1);
  const [task1Text, setTask1Text] = useState('');
  const [task2Text, setTask2Text] = useState('');
  const [timeLeft, setTimeLeft] = useState(WRITING_SECONDS);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [testNumber, setTestNumber] = useState(null);
  const [ready, setReady] = useState(false);

  const timerRef = useRef(null);
  const finishedRef = useRef(false);
  const textsRef = useRef({ task1: '', task2: '' });
  const currentTaskRef = useRef(1);
  const timeLeftRef = useRef(WRITING_SECONDS);

  useEffect(() => {
    textsRef.current = { task1: task1Text, task2: task2Text };
  }, [task1Text, task2Text]);
  useEffect(() => { currentTaskRef.current = currentTask; }, [currentTask]);
  useEffect(() => { timeLeftRef.current = timeLeft; }, [timeLeft]);

  useEffect(() => {
    Promise.all([
      api.get(`/tests/${testId}/questions?section=reading`),
      loadAttemptProgress(attemptId),
    ])
      .then(([testResponse, savedAttempt]) => {
        if (savedAttempt.status === 'completed' || savedAttempt.progress.current_section !== 'writing') {
          navigate(attemptRoute({ ...savedAttempt, attempt_id: Number(attemptId) }), { replace: true });
          return;
        }
        const saved = savedAttempt.progress;
        setTestNumber(Number(testResponse.data.test.test_number));
        setTask1Text(saved.writing_task1_text || '');
        setTask2Text(saved.writing_task2_text || '');
        setCurrentTask(Math.max(1, Math.min(2, Number(saved.current_part) || 1)));
        setTimeLeft(Number.isFinite(saved.writing_time_left) ? saved.writing_time_left : WRITING_SECONDS);
        setReady(true);
      })
      .catch(() => setTestNumber(1));
  }, [attemptId, navigate, testId]);

  const finishWriting = useCallback(async () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    clearInterval(timerRef.current);
    setSubmitting(true);
    setSubmitError('');
    try {
      const res = await api.post(`/attempts/${attemptId}/submit-writing`, {
        task1_text: textsRef.current.task1,
        task2_text: textsRef.current.task2,
      });
      navigate(`/result/${attemptId}`, { state: res.data });
    } catch (err) {
      setSubmitError('Something went wrong while submitting your answers. Please try again.');
      setSubmitting(false);
      finishedRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attemptId, navigate]);

  useEffect(() => {
    if (!ready) return undefined;
    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          finishWriting();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timerRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  useEffect(() => {
    if (!ready) return undefined;
    const persist = () => {
      if (finishedRef.current) return;
      saveAttemptProgress(attemptId, {
        current_section: 'writing',
        current_part: currentTaskRef.current,
        writing_task1_text: textsRef.current.task1,
        writing_task2_text: textsRef.current.task2,
        writing_time_left: timeLeftRef.current,
      }).catch(() => {});
    };
    const interval = window.setInterval(persist, 1500);
    const saveWhenHidden = () => { if (document.visibilityState === 'hidden') persist(); };
    document.addEventListener('visibilitychange', saveWhenHidden);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', saveWhenHidden);
      if (!finishedRef.current) persist();
    };
  }, [attemptId, ready]);

  useEffect(() => {
    if (!ready) return undefined;
    const timeout = window.setTimeout(() => {
      if (finishedRef.current) return;
      saveAttemptProgress(attemptId, {
        current_section: 'writing',
        current_part: currentTask,
        writing_task1_text: task1Text,
        writing_task2_text: task2Text,
        writing_time_left: timeLeftRef.current,
      }).catch(() => {});
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [attemptId, currentTask, ready, task1Text, task2Text]);

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
  }

  const promptPanelRef = useRef(null);
  const answerPanelRef = useRef(null);

  useEffect(() => {
    if (promptPanelRef.current) promptPanelRef.current.scrollTop = 0;
    if (answerPanelRef.current) answerPanelRef.current.scrollTop = 0;
  }, [currentTask]);

  function goNextTask() {
    if (currentTask < 2) setCurrentTask(2);
  }

  function goToTask(n) {
    setCurrentTask(n);
  }

  const task1Words = countWords(task1Text);
  const task2Words = countWords(task2Text);

  if (!ready || !testNumber) {
    return <div className="loading-screen"><div className="brand-title">Preparing Writing...</div></div>;
  }

  return (
    <div className="writing-screen">
      <div className="top-bar">
        <div className="top-bar-left">
          <div className="logo-dot" />
          <div>
            <div className="top-bar-title">WRITING · Cambridge 17 Mock {testNumber || testId}</div>
            <div className="top-bar-sub">Task {currentTask} / 2</div>
          </div>
        </div>
        <div className={`timer-box ${timeLeft <= 300 ? 'low-time' : ''}`}>
          <div>
            <div className="timer-label">Time remaining</div>
            <div className="timer-value">{formatTime(timeLeft)}</div>
          </div>
        </div>
      </div>

      <TextAnnotator
        key={`writing-annotations-${currentTask}`}
        className="writing-body"
        storageKey={`ielts_annotations_${attemptId}_writing_${currentTask}`}
      >
        <div className="prompt-panel" ref={promptPanelRef}>
          {currentTask === 1 ? (testNumber === 4 ? (
            <>
              <div className="passage-tag">WRITING TASK 1</div>
              <div className="passage-instruction">You should spend about 20 minutes on this task.</div>
              <div className="task-prompt-box mock4-writing-prompt">
                <p><b><em>The graph below shows the number of shops that closed and the number of new shops that opened in one country between 2011 and 2018.</em></b></p>
                <p><b><em>Summarise the information by selecting and reporting the main features, and make comparisons where relevant.</em></b></p>
              </div>
              <div className="passage-instruction">Write at least 150 words.</div>
              <div className="task-image-wrap mock4-writing-chart">
                <img src="/writing/test4-shop-closures-openings.png" alt="Number of shop closures and openings from 2011 to 2018 line graph" />
              </div>
            </>
          ) : testNumber === 3 ? (
            <>
              <div className="passage-tag">WRITING TASK 1</div>
              <div className="passage-instruction">You should spend about 20 minutes on this task.</div>
              <div className="task-prompt-box mock3-writing-prompt">
                <p><b><em>The chart below gives information about how families in one country spent their weekly income in 1968 and in 2018.</em></b></p>
                <p><b><em>Summarise the information by selecting and reporting the main features, and make comparisons where relevant.</em></b></p>
              </div>
              <div className="passage-instruction">Write at least 150 words.</div>
              <div className="task-image-wrap mock3-writing-chart">
                <img src="/writing/test3-weekly-spending-chart.png" alt="Average weekly spending by families in 1968 and 2018 bar chart" />
              </div>
            </>
          ) : testNumber === 2 ? (
            <>
              <div className="passage-tag">WRITING TASK 1</div>
              <div className="task-image-wrap mock2-writing-image">
                <img src="/writing/test2-police-budget.png" alt="Police Budget 2017–2018 table and pie charts" />
              </div>
            </>
          ) : (
            <>
              <div className="passage-tag">WRITING TASK 1</div>
              <div className="passage-instruction">You should spend about 20 minutes on this task.</div>
              <div className="task-prompt-box">
                <p>The maps below show an industrial area in the town of Norbiton, and planned future development of the site.</p>
                <p>Summarise the information by selecting and reporting the main features, and make comparisons where relevant.</p>
              </div>
              <div className="task-image-wrap">
                <img src="/writing/task1-maps.png" alt="Norbiton industrial area now and planned future development maps" />
              </div>
              <div className="passage-instruction" style={{ marginTop: 4 }}>Write at least 150 words.</div>
            </>
          )) : (testNumber === 4 ? (
            <>
              <div className="passage-tag">WRITING TASK 2</div>
              <div className="passage-instruction">You should spend about 40 minutes on this task.</div>
              <div className="passage-instruction mock4-writing-topic">Write about the following topic:</div>
              <div className="task-prompt-box mock4-writing-prompt">
                <p><b><em>Nowadays, a growing number of people with health problems are trying alternative medicines and treatments instead of visiting their usual doctor.</em></b></p>
                <p><b><em>Do you think this is a positive or a negative development?</em></b></p>
              </div>
              <div className="passage-instruction mock4-writing-reason">Give reasons for your answer and include any relevant examples from your own knowledge or experience.</div>
              <div className="passage-instruction">Write at least 250 words.</div>
            </>
          ) : testNumber === 3 ? (
            <>
              <div className="passage-tag">WRITING TASK 2</div>
              <div className="passage-instruction">You should spend about 40 minutes on this task.</div>
              <div className="passage-instruction mock3-writing-topic">Write about the following topic:</div>
              <div className="task-prompt-box mock3-writing-prompt">
                <p><b><em>Some people believe that professionals, such as doctors and engineers, should be required to work in the country where they did their training. Others believe they should be free to work in another country if they wish.</em></b></p>
                <p><b><em>Discuss both these views and give your own opinion.</em></b></p>
              </div>
              <div className="passage-instruction mock3-writing-reason">Give reasons for your answer and include any relevant examples from your own knowledge or experience.</div>
              <div className="passage-instruction">Write at least 250 words.</div>
            </>
          ) : testNumber === 2 ? (
            <>
              <div className="passage-tag">WRITING TASK 2</div>
              <div className="passage-instruction">You should spend about 40 minutes on this task.</div>
              <div className="task-prompt-box">
                <p>Write about the following topic:</p>
                <p><b><em>Some children spend hours every day on their smartphones.</em></b></p>
                <p><b><em>Why is this the case? Do you think this is a positive or a negative development?</em></b></p>
                <p style={{ fontWeight: 400 }}>Give reasons for your answer and include any relevant examples from your own knowledge or experience.</p>
              </div>
              <div className="passage-instruction" style={{ marginTop: 4 }}>Write at least 250 words.</div>
            </>
          ) : (
            <>
              <div className="passage-tag">WRITING TASK 2</div>
              <div className="passage-instruction">You should spend about 40 minutes on this task.</div>
              <div className="task-prompt-box">
                <p>Write about the following topic:</p>
                <p>It is important for people to take risks, both in their professional lives and their personal lives.</p>
                <p>Do you think the advantages of taking risks outweigh the disadvantages?</p>
                <p style={{ fontWeight: 400, fontStyle: 'italic' }}>Give reasons for your answer and include any relevant examples from your own knowledge or experience.</p>
              </div>
              <div className="passage-instruction" style={{ marginTop: 4 }}>Write at least 250 words.</div>
            </>
          ))}
        </div>

        <div className="answer-panel" ref={answerPanelRef}>
          {currentTask === 1 ? (
            <>
              <textarea
                className="task-textarea"
                placeholder="Write your response here..."
                value={task1Text}
                onChange={(e) => setTask1Text(e.target.value)}
                autoFocus
              />
              <div className="word-count-row">
                <span className={`word-count ${task1Words >= 150 ? 'enough' : task1Words > 0 ? 'low' : ''}`}>
                  {task1Words} words {task1Words < 150 ? '(150 minimum)' : '✓'}
                </span>
                <span className="task-time-hint">Suggested time: 20 minutes</span>
              </div>
            </>
          ) : (
            <>
              <textarea
                className="task-textarea"
                placeholder="Write your response here..."
                value={task2Text}
                onChange={(e) => setTask2Text(e.target.value)}
                autoFocus
              />
              <div className="word-count-row">
                <span className={`word-count ${task2Words >= 250 ? 'enough' : task2Words > 0 ? 'low' : ''}`}>
                  {task2Words} words {task2Words < 250 ? '(250 minimum)' : '✓'}
                </span>
                <span className="task-time-hint">Suggested time: 40 minutes</span>
              </div>
            </>
          )}
        </div>
      </TextAnnotator>

      {submitError && (
        <div style={{ position: 'fixed', bottom: 80, left: 0, right: 0, textAlign: 'center', color: 'var(--danger)', fontSize: 13, fontWeight: 600 }}>
          {submitError}
        </div>
      )}

      <div className="bottom-nav">
        {[1, 2].map((n) => (
          <button
            key={n}
            className={`part-nav-btn ${currentTask === n ? 'current' : ''} ${(n === 1 ? task1Words > 0 : task2Words > 0) ? 'complete' : ''}`}
            onClick={() => goToTask(n)}
          >
            <span>{n}</span>
            <span className="pnb-label">Task {n}</span>
          </button>
        ))}

        {currentTask === 1 ? (
          <button className="next-btn" onClick={goNextTask}>
            Next →
          </button>
        ) : (
          <button className="next-btn finish-btn" onClick={finishWriting} disabled={submitting}>
            {submitting ? 'Submitting...' : 'Finish Writing →'}
          </button>
        )}
      </div>
    </div>
  );
}

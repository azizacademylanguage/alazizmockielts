import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/client';
import ReadingPassage1 from '../components/reading/ReadingPassage1';
import ReadingPassage2 from '../components/reading/ReadingPassage2';
import ReadingPassage3 from '../components/reading/ReadingPassage3';
import ReadingPart1 from '../components/reading/ReadingPart1Questions';
import ReadingPart2 from '../components/reading/ReadingPart2Questions';
import ReadingPart3 from '../components/reading/ReadingPart3Questions';
import { Mock2ReadingPassage1, Mock2ReadingPassage2, Mock2ReadingPassage3 } from '../components/mock2/Mock2ReadingPassages';
import { Mock2ReadingPart1, Mock2ReadingPart2, Mock2ReadingPart3 } from '../components/mock2/Mock2ReadingQuestions';
import TransitionScreen from '../components/TransitionScreen';
import '../styles/test.css';
import '../styles/reading.css';

const READING_SECONDS = 60 * 60;

export default function ReadingTest() {
  const { testId, attemptId } = useParams();
  const navigate = useNavigate();

  const [stage, setStage] = useState('testing'); // testing -> transition
  const [currentPassage, setCurrentPassage] = useState(1);
  const [answers, setAnswers] = useState({});
  const [timeLeft, setTimeLeft] = useState(READING_SECONDS);
  const [submitError, setSubmitError] = useState('');
  const [testNumber, setTestNumber] = useState(null);
  const [loadError, setLoadError] = useState('');

  const timerRef = useRef(null);
  const finishedRef = useRef(false);
  const answersRef = useRef(answers);
  useEffect(() => { answersRef.current = answers; }, [answers]);

  useEffect(() => {
    api.get(`/tests/${testId}/questions?section=reading`)
      .then((res) => setTestNumber(Number(res.data.test.test_number)))
      .catch(() => setLoadError('Could not load the Reading test.'));
  }, [testId]);

  const finishReading = useCallback(async () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    clearInterval(timerRef.current);
    setSubmitError('');
    try {
      await api.post(`/attempts/${attemptId}/submit`, { section: 'reading', answers: answersRef.current });
      setStage('transition');
    } catch (err) {
      setSubmitError('Something went wrong while submitting your answers. Please try again.');
      finishedRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attemptId]);

  useEffect(() => {
    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          finishReading();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timerRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleTransitionToWriting() {
    navigate(`/test/${testId}/attempt/${attemptId}/writing`);
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
  }

  function handleNoteChange(number, value) {
    setAnswers((prev) => ({ ...prev, [number]: value }));
  }
  function handleTfngChange(number, value) {
    setAnswers((prev) => ({ ...prev, [number]: value }));
  }
  function handleMatchChange(number, value) {
    setAnswers((prev) => ({ ...prev, [number]: value }));
  }
  function handleSingleChange(number, letter) {
    setAnswers((prev) => ({ ...prev, [number]: letter }));
  }
  function handleMultiChange(groupKey, arr) {
    setAnswers((prev) => ({ ...prev, [groupKey]: arr }));
    const [n1, n2] = groupKey.split('-').map(Number);
    setAnswers((prev) => ({ ...prev, [n1]: arr[0] || '', [n2]: arr[1] || '' }));
  }

  function isPassageComplete(p) {
    const ranges = { 1: [1, 13], 2: [14, 26], 3: [27, 40] };
    const [start, end] = ranges[p];
    for (let i = start; i <= end; i++) {
      if (answers[i]) return true;
    }
    return false;
  }

  const passagePanelRef = useRef(null);
  const questionsPanelRef = useRef(null);

  useEffect(() => {
    if (passagePanelRef.current) passagePanelRef.current.scrollTop = 0;
    if (questionsPanelRef.current) questionsPanelRef.current.scrollTop = 0;
  }, [currentPassage]);

  function goNextPassage() {
    if (currentPassage < 3) {
      setCurrentPassage(currentPassage + 1);
    }
  }

  function goToPassage(n) {
    setCurrentPassage(n);
  }

  if (stage === 'transition') {
    return (
      <TransitionScreen
        seconds={30}
        onComplete={handleTransitionToWriting}
        submitting={false}
        finishedLabel="Reading"
        nextLabel="Writing"
      />
    );
  }

  if (!testNumber) {
    return <div className="loading-screen"><div className="brand-title">Preparing Reading...</div>{loadError && <div className="error-text">{loadError}</div>}</div>;
  }

  return (
    <div className="reading-screen">
      <div className="top-bar">
        <div className="top-bar-left">
          <div className="logo-dot" />
          <div>
            <div className="top-bar-title">READING · Mock {testNumber}</div>
            <div className="top-bar-sub">Passage {currentPassage} / 3</div>
          </div>
        </div>
        <div className={`timer-box ${timeLeft <= 300 ? 'low-time' : ''}`}>
          <div>
            <div className="timer-label">Time remaining</div>
            <div className="timer-value">{formatTime(timeLeft)}</div>
          </div>
        </div>
      </div>

      <div className="reading-body">
        <div className="passage-panel" ref={passagePanelRef}>
          {testNumber === 2 ? (
            <>{currentPassage === 1 && <Mock2ReadingPassage1 />}{currentPassage === 2 && <Mock2ReadingPassage2 />}{currentPassage === 3 && <Mock2ReadingPassage3 />}</>
          ) : (
            <>{currentPassage === 1 && <ReadingPassage1 />}{currentPassage === 2 && <ReadingPassage2 />}{currentPassage === 3 && <ReadingPassage3 />}</>
          )}
        </div>

        <div className="questions-panel" ref={questionsPanelRef}>
          {currentPassage === 1 && (testNumber === 2 ? (
            <Mock2ReadingPart1 answers={answers} onNoteChange={handleNoteChange} onTfngChange={handleTfngChange} />
          ) : (
            <ReadingPart1
              answers={answers}
              onNoteChange={handleNoteChange}
              onTfngChange={handleTfngChange}
            />
          ))}
          {currentPassage === 2 && (testNumber === 2 ? (
            <Mock2ReadingPart2 answers={answers} onNoteChange={handleNoteChange} onMatchChange={handleMatchChange} />
          ) : (
            <ReadingPart2
              answers={answers}
              onNoteChange={handleNoteChange}
              onMatchChange={handleMatchChange}
              onMultiChange={handleMultiChange}
            />
          ))}
          {currentPassage === 3 && (testNumber === 2 ? (
            <Mock2ReadingPart3 answers={answers} onMatchChange={handleMatchChange} onTfngChange={handleTfngChange} onSingleChange={handleSingleChange} />
          ) : (
            <ReadingPart3
              answers={answers}
              onMatchChange={handleMatchChange}
              onTfngChange={handleTfngChange}
              onSingleChange={handleSingleChange}
            />
          ))}
        </div>
      </div>

      {submitError && (
        <div style={{ position: 'fixed', bottom: 80, left: 0, right: 0, textAlign: 'center', color: 'var(--danger)', fontSize: 13, fontWeight: 600 }}>
          {submitError}
        </div>
      )}

      <div className="bottom-nav">
        {[1, 2, 3].map((n) => (
          <button
            key={n}
            className={`part-nav-btn ${currentPassage === n ? 'current' : ''} ${isPassageComplete(n) ? 'complete' : ''}`}
            onClick={() => goToPassage(n)}
          >
            <span>{n}</span>
            <span className="pnb-label">Passage {n}</span>
          </button>
        ))}

        {currentPassage < 3 ? (
          <button className="next-btn" onClick={goNextPassage}>
            Next →
          </button>
        ) : (
          <button className="next-btn finish-btn" onClick={finishReading}>
            Finish Reading →
          </button>
        )}
      </div>
    </div>
  );
}

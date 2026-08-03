import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api, { mediaUrl } from '../api/client';
import Part1 from '../components/Part1';
import Part2 from '../components/Part2';
import Part3 from '../components/Part3';
import Part4 from '../components/Part4';
import { Mock2Part1, Mock2Part2, Mock2Part3, Mock2Part4 } from '../components/mock2/Mock2Listening';
import TransitionScreen from '../components/TransitionScreen';
import '../styles/test.css';

const LISTENING_SECONDS = 60 * 60;

export default function ListeningTest() {
  const { testId, attemptId } = useParams();
  const navigate = useNavigate();

  const [stage, setStage] = useState('loading'); // loading -> testing -> transition
  const [currentPart, setCurrentPart] = useState(1);
  const [answers, setAnswers] = useState({});
  const [timeLeft, setTimeLeft] = useState(LISTENING_SECONDS);
  const [audioStatus, setAudioStatus] = useState('Loading audio...');
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [testNumber, setTestNumber] = useState(null);

  const audioRef = useRef(null);
  const timerRef = useRef(null);
  const finishedRef = useRef(false);

  const finishListening = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    clearInterval(timerRef.current);
    if (audioRef.current) audioRef.current.pause();
    setStage('transition');
  }, []);

  // Test ma'lumotlarini olib, audioni avtomatik ishga tushirish
  useEffect(() => {
    let cancelled = false;

    api.get(`/tests/${testId}/questions?section=listening`).then((res) => {
      if (cancelled) return;
      const audioPath = res.data.test.audio_path;
      setTestNumber(Number(res.data.test.test_number));
      setStage('testing');

      setTimeout(() => {
        const audioEl = audioRef.current;
        if (audioEl && audioPath) {
          audioEl.src = mediaUrl(audioPath);
          audioEl.play()
            .then(() => setAudioStatus('Audio is playing... Listen carefully.'))
            .catch(() => {
              setAudioStatus("Audio did not start automatically. Please allow audio playback in your browser.");
            });
          audioEl.addEventListener('ended', () => {
            setAudioStatus("Audio has finished. Review your answers.");
          });
        }

        timerRef.current = setInterval(() => {
          setTimeLeft((prev) => {
            if (prev <= 1) {
              clearInterval(timerRef.current);
              finishListening();
              return 0;
            }
            return prev - 1;
          });
        }, 1000);
      }, 50);
    }).catch(() => {
      if (!cancelled) setLoadError('Could not load the test. Please check that the backend is running.');
    });

    return () => {
      cancelled = true;
      clearInterval(timerRef.current);
    };
  }, [testId, finishListening]);

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
  }

  function handleNoteChange(number, value) {
    setAnswers((prev) => ({ ...prev, [number]: value }));
  }

  function handleSingleChange(number, letter) {
    setAnswers((prev) => ({ ...prev, [number]: letter }));
  }

  function handleMultiChange(groupKey, arr) {
    setAnswers((prev) => ({ ...prev, [groupKey]: arr }));

    const [n1, n2] = groupKey.split('-').map(Number);
    setAnswers((prev) => ({
      ...prev,
      [n1]: arr[0] || '',
      [n2]: arr[1] || '',
    }));
  }

  function handleMatchChange(number, value) {
    setAnswers((prev) => ({ ...prev, [number]: value }));
  }

  async function handleTransitionComplete() {
    setSubmitting(true);
    try {
      await api.post(`/attempts/${attemptId}/submit`, { section: 'listening', answers });
      navigate(`/test/${testId}/attempt/${attemptId}/reading`);
    } catch (err) {
      alert('Something went wrong while submitting your answers. Please try again.');
      setSubmitting(false);
    }
  }

  function isPartComplete(partNum) {
    const ranges = {
      1: [1, 10], 2: [11, 20], 3: [21, 30], 4: [31, 40],
    };
    const [start, end] = ranges[partNum];
    for (let i = start; i <= end; i++) {
      if (answers[i]) return true;
    }
    return false;
  }

  function goNextPart() {
    if (currentPart < 4) {
      setCurrentPart(currentPart + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function goToPart(n) {
    setCurrentPart(n);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  if (stage === 'loading') {
    return (
      <div className="loading-screen">
        <div className="brand-eyebrow">AL-AZIZ · IELTS MOCK TEST</div>
        <div className="brand-title">Preparing test...</div>
        {loadError && <div className="error-text">{loadError}</div>}
      </div>
    );
  }

  if (stage === 'transition') {
    return (
      <TransitionScreen
        seconds={30}
        onComplete={handleTransitionComplete}
        submitting={submitting}
      />
    );
  }

  return (
    <div className="test-screen">
      <audio ref={audioRef} style={{ display: 'none' }} />

      <div className="top-bar">
        <div className="top-bar-left">
          <div className="logo-dot" />
          <div>
            <div className="top-bar-title">LISTENING · Mock {testNumber || testId}</div>
            <div className="top-bar-sub">Part {currentPart} / 4</div>
          </div>
        </div>
        <div className={`timer-box ${timeLeft <= 300 ? 'low-time' : ''}`}>
          <div>
            <div className="timer-label">Time remaining</div>
            <div className="timer-value">{formatTime(timeLeft)}</div>
          </div>
        </div>
      </div>

      <div className="test-body">
        <div className="audio-status">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" />
          </svg>
          <div className="audio-status-text"><b>{audioStatus}</b></div>
        </div>

        {testNumber === 2 ? (
          <>
            {currentPart === 1 && <Mock2Part1 answers={answers} onChange={handleNoteChange} />}
            {currentPart === 2 && <Mock2Part2 answers={answers} onChangeSingle={handleSingleChange} onChangeMatch={handleMatchChange} />}
            {currentPart === 3 && <Mock2Part3 answers={answers} onChangeSingle={handleSingleChange} onChangeMulti={handleMultiChange} onChangeMatch={handleMatchChange} />}
            {currentPart === 4 && <Mock2Part4 answers={answers} onChange={handleNoteChange} />}
          </>
        ) : (
          <>
            {currentPart === 1 && <Part1 answers={answers} onChange={handleNoteChange} />}
            {currentPart === 2 && <Part2 answers={answers} onChangeSingle={handleSingleChange} onChangeMulti={handleMultiChange} />}
            {currentPart === 3 && <Part3 answers={answers} onChangeSingle={handleSingleChange} onChangeMatch={handleMatchChange} />}
            {currentPart === 4 && <Part4 answers={answers} onChange={handleNoteChange} />}
          </>
        )}
      </div>

      <div className="bottom-nav">
        {[1, 2, 3, 4].map((n) => (
          <button
            key={n}
            className={`part-nav-btn ${currentPart === n ? 'current' : ''} ${isPartComplete(n) ? 'complete' : ''}`}
            onClick={() => goToPart(n)}
          >
            <span>{n}</span>
            <span className="pnb-label">Part {n}</span>
          </button>
        ))}

        {currentPart < 4 ? (
          <button className="next-btn" onClick={goNextPart}>
            Next →
          </button>
        ) : (
          <button className="next-btn finish-btn" onClick={finishListening}>
            Finish Listening →
          </button>
        )}
      </div>
    </div>
  );
}

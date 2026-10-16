import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getExam, getQuestions, saveResult } from '../../services/firestore';
import type { Exam } from '../../models/exam.model';
import type { Question } from '../../models/question.model';
import './exam.css';

export default function Exam() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [exam, setExam] = useState<Exam | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [timeLeft, setTimeLeft] = useState(0);
  const [done, setDone] = useState(false);
  const [score, setScore] = useState<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!id) return;
    getExam(id).then((ex) => {
      if (!ex) return;
      setExam(ex);
      setTimeLeft(ex.timeMinutes * 60);
      // Load questions in order
      getQuestions().then((all) => {
        const map = Object.fromEntries(all.map((q) => [q.id, q]));
        setQuestions(ex.questionIds.map((qid) => map[qid]).filter(Boolean));
      });
    });
  }, [id]);

  // Countdown timer
  useEffect(() => {
    if (!exam || done) return;
    timerRef.current = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) { handleFinish(); return 0; }
        return t - 1;
      });
    }, 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exam, done]);

  async function handleFinish() {
    if (timerRef.current) clearInterval(timerRef.current);
    setDone(true);
    if (!exam || !user) return;

    // Calculate score
    let correct = 0;
    questions.forEach((q) => {
      if (answers[q.id] === q.correctIndex) correct++;
    });
    const pct = Math.round((correct / questions.length) * 100);
    setScore(pct);

    await saveResult({
      examId: exam.id,
      studentId: user.uid,
      score: pct,
      answers,
      completedAt: new Date(),
    });
  }

  function formatTime(s: number) {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${sec.toString().padStart(2, '0')}`;
  }

  if (!exam) return <div className="exam">Cargando examen...</div>;
  if (done) {
    return (
      <div className="exam done-screen">
        <h1>Examen Finalizado</h1>
        <div className="score-big">{score}%</div>
        <p>{Math.round((score! / 100) * questions.length)} de {questions.length} respuestas correctas</p>
        <button onClick={() => navigate('/')}>Volver al inicio</button>
      </div>
    );
  }

  const q = questions[current];
  return (
    <div className="exam">
      <div className="exam-header">
        <h2>{exam.title}</h2>
        <div className={`timer ${timeLeft < 300 ? 'urgent' : ''}`}>
          {formatTime(timeLeft)}
        </div>
      </div>

      <div className="progress-bar">
        <div className="progress-fill" style={{ width: `${((current + 1) / questions.length) * 100}%` }} />
      </div>
      <p className="progress-text">Pregunta {current + 1} de {questions.length}</p>

      <div className="question-card">
        <p className="question-text">{q.text}</p>
        <div className="options">
          {q.options.map((opt: string, i: number) => (
            <button
              key={i}
              className={`option ${answers[q.id] === i ? 'selected' : ''}`}
              onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: i }))}
            >
              <span className="option-letter">{String.fromCharCode(65 + i)}</span>
              {opt}
            </button>
          ))}
        </div>
      </div>

      <div className="nav-buttons">
        <button disabled={current === 0} onClick={() => setCurrent((c) => c - 1)}>Anterior</button>
        {current < questions.length - 1 ? (
          <button onClick={() => setCurrent((c) => c + 1)}>Siguiente</button>
        ) : (
          <button className="finish" onClick={handleFinish}>Terminar Examen</button>
        )}
      </div>
    </div>
  );
}

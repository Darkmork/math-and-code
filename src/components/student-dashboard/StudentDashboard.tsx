import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getResultsByStudent } from '../../services/firestore';
import { listExams } from '../../services/exam-attempt';
import type { Exam, ExamResult } from '../../models/exam.model';
import './student-dashboard.css';

export default function StudentDashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [exams, setExams] = useState<Exam[]>([]);
  const [results, setResults] = useState<ExamResult[]>([]);

  useEffect(() => {
    if (!user) return;
    listExams().then(setExams);
    getResultsByStudent(user.uid).then(setResults);
  }, [user]);

  const takenExamIds = new Set(results.map((r) => r.examId));

  return (
    <div className="student-dashboard">
      <header className="student-dashboard__header">
        <div><span>Panel del alumno</span><h1>Bienvenido, {user?.name}</h1></div>
        <button type="button" onClick={async () => { await logout(); navigate('/login', { replace: true }); }}>Cerrar sesión</button>
      </header>

      <section className="practice-section">
        <h2>Práctica por Capítulo</h2>
        <p className="practice-desc">Elige un capítulo y practica con preguntas PAES M1 o M2 a tu ritmo.</p>
        <Link to="/exam" className="btn-practice">Comenzar práctica</Link>
      </section>

      <section>
        <h2>Exámenes Disponibles</h2>
        {exams.length === 0 ? <p>No hay exámenes disponibles.</p> : (
          <div className="exam-list">
            {exams.map((exam) => {
              const result = results.find((r) => r.examId === exam.id);
              return (
                <div key={exam.id} className="exam-card">
                  <div>
                    <strong>{exam.title}</strong>
                    <p>{exam.topic} · {exam.timeMinutes} min · {exam.questionCount ?? exam.questionIds?.length ?? 0} preguntas</p>
                    {result && <p className="nota">Nota: {result.score}%</p>}
                  </div>
                  {takenExamIds.has(exam.id) ? (
                    <span className="badge done">Rendido</span>
                  ) : (
                    <Link to={`/exam/${exam.id}`} className="btn-start">Dar Examen</Link>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section>
        <h2>Tu Progreso</h2>
        {results.length === 0 ? <p>Todavía no has rendido ningún examen.</p> : (
          <div className="results-list">
            {results.map((r) => (
              <div key={r.id} className="result-card">
                <strong>Examen: {r.examId}</strong>
                <span className="score">{r.score}%</span>
                <span>{new Date(r.completedAt).toLocaleDateString()}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

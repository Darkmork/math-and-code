import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getExams, getResultsByStudent } from '../../services/firestore';
import type { Exam, ExamResult } from '../../models/exam.model';
import './student-dashboard.css';

export default function StudentDashboard() {
  const { user } = useAuth();
  const [exams, setExams] = useState<Exam[]>([]);
  const [results, setResults] = useState<ExamResult[]>([]);

  useEffect(() => {
    if (!user) return;
    getExams().then(setExams);
    getResultsByStudent(user.uid).then(setResults);
  }, [user]);

  const takenExamIds = new Set(results.map((r) => r.examId));

  return (
    <div className="student-dashboard">
      <h1>Bienvenido, {user?.name}</h1>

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
                    <p>{exam.topic} · {exam.timeMinutes} min · {exam.questionIds.length} preguntas</p>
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

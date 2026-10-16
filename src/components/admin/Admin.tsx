import { useState, useEffect } from 'react';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../../services/firebase';
import { useAuth } from '../../context/AuthContext';
import {
  getStudents,
  addQuestion,
  getQuestions,
  createExam,
  getAllResults,
  createUser,
  getExams,
} from '../../services/firestore';
import type { AppUser } from '../../models/user.model';
import type { Question } from '../../models/question.model';
import type { Exam, ExamResult } from '../../models/exam.model';
import './admin.css';

type Tab = 'students' | 'questions' | 'exams' | 'results';

export default function Admin() {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>('students');

  // Students
  const [students, setStudents] = useState<AppUser[]>([]);
  const [newStudent, setNewStudent] = useState({ name: '', email: '', password: '' });

  // Questions
  const [questions, setQuestions] = useState<Question[]>([]);
  const [newQuestion, setNewQuestion] = useState<Omit<Question, 'id'>>({
    text: '', options: ['', '', '', ''], correctIndex: 0, topic: '', difficulty: 'medium',
  });

  // Exams
  const [exams, setExams] = useState<Exam[]>([]);
  const [newExam, setNewExam] = useState({ title: '', topic: '', timeMinutes: 60, questionIds: [] as string[] });

  // Results
  const [results, setResults] = useState<ExamResult[]>([]);

  useEffect(() => {
    if (tab === 'students') getStudents().then(setStudents);
    if (tab === 'questions') getQuestions().then(setQuestions);
    if (tab === 'exams') { getExams().then(setExams); getQuestions().then(setQuestions); }
    if (tab === 'results') getAllResults().then(setResults);
  }, [tab]);

  // Create student
  async function handleCreateStudent(e: React.FormEvent) {
    e.preventDefault();
    try {
      await createUserWithEmailAndPassword(auth, newStudent.email, newStudent.password);
      await createUser({ email: newStudent.email, name: newStudent.name, role: 'student', createdAt: new Date() });
      setNewStudent({ name: '', email: '', password: '' });
      getStudents().then(setStudents);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error');
    }
  }

  // Add question
  async function handleAddQuestion(e: React.FormEvent) {
    e.preventDefault();
    await addQuestion(newQuestion);
    setNewQuestion({ text: '', options: ['', '', '', ''], correctIndex: 0, topic: '', difficulty: 'medium' });
    getQuestions().then(setQuestions);
  }

  // Create exam
  async function handleCreateExam(e: React.FormEvent) {
    e.preventDefault();
    if (!newExam.questionIds.length) return alert('Selecciona al menos una pregunta');
    await createExam({ ...newExam, createdBy: user!.uid });
    setNewExam({ title: '', topic: '', timeMinutes: 60, questionIds: [] });
    getExams().then(setExams);
  }


  function toggleQuestion(id: string) {
    setNewExam((prev) => ({
      ...prev,
      questionIds: prev.questionIds.includes(id)
        ? prev.questionIds.filter((x) => x !== id)
        : [...prev.questionIds, id],
    }));
  }

  return (
    <div className="admin">
      <h1>Panel del Profesor</h1>

      <div className="tabs">
        {(['students', 'questions', 'exams', 'results'] as Tab[]).map((t) => (
          <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
            {t === 'students' ? 'Alumnos' : t === 'questions' ? 'Preguntas' : t === 'exams' ? 'Exámenes' : 'Resultados'}
          </button>
        ))}
      </div>

      {/* ── STUDENTS ── */}
      {tab === 'students' && (
        <div className="tab-content">
          <form className="card" onSubmit={handleCreateStudent}>
            <h3>Agregar Alumno</h3>
            <input placeholder="Nombre" value={newStudent.name} onChange={(e) => setNewStudent((p) => ({ ...p, name: e.target.value }))} required />
            <input type="email" placeholder="Email" value={newStudent.email} onChange={(e) => setNewStudent((p) => ({ ...p, email: e.target.value }))} required />
            <input type="password" placeholder="Contraseña" value={newStudent.password} onChange={(e) => setNewStudent((p) => ({ ...p, password: e.target.value }))} required />
            <button type="submit">Crear Alumno</button>
          </form>
          <div className="list">
            {students.map((s) => (
              <div key={s.uid} className="list-item">
                <strong>{s.name}</strong> — {s.email}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── QUESTIONS ── */}
      {tab === 'questions' && (
        <div className="tab-content">
          <form className="card" onSubmit={handleAddQuestion}>
            <h3>Agregar Pregunta</h3>
            <input placeholder="Enunciado de la pregunta" value={newQuestion.text} onChange={(e) => setNewQuestion((p) => ({ ...p, text: e.target.value }))} required />
            <div className="options-group">
              {newQuestion.options.map((opt, i) => (
                <div key={i} className="option-row">
                  <input
                    placeholder={`Opción ${i + 1}`}
                    value={opt}
                    onChange={(e) => setNewQuestion((p) => {
                      const opts = [...p.options]; opts[i] = e.target.value;
                      return { ...p, options: opts };
                    })}
                    required
                  />
                  <label>
                    <input type="radio" name="correct" checked={newQuestion.correctIndex === i} onChange={() => setNewQuestion((p) => ({ ...p, correctIndex: i }))} />
                    Correcta
                  </label>
                </div>
              ))}
            </div>
            <div className="row">
              <input placeholder="Tema (ej: álgebra)" value={newQuestion.topic} onChange={(e) => setNewQuestion((p) => ({ ...p, topic: e.target.value }))} required />
              <select value={newQuestion.difficulty} onChange={(e) => setNewQuestion((p) => ({ ...p, difficulty: e.target.value as Question['difficulty'] }))}>
                <option value="easy">Fácil</option>
                <option value="medium">Medio</option>
                <option value="hard">Difícil</option>
              </select>
            </div>
            <button type="submit">Agregar</button>
          </form>
          <div className="list">
            {questions.map((q) => (
              <div key={q.id} className="list-item">
                <strong>[{q.topic}] [{q.difficulty}]</strong> {q.text}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── EXAMS ── */}
      {tab === 'exams' && (
        <div className="tab-content">
          <form className="card" onSubmit={handleCreateExam}>
            <h3>Crear Examen</h3>
            <input placeholder="Título del examen" value={newExam.title} onChange={(e) => setNewExam((p) => ({ ...p, title: e.target.value }))} required />
            <input placeholder="Tema" value={newExam.topic} onChange={(e) => setNewExam((p) => ({ ...p, topic: e.target.value }))} required />
            <input type="number" min={5} max={180} value={newExam.timeMinutes} onChange={(e) => setNewExam((p) => ({ ...p, timeMinutes: +e.target.value }))} />
            <p>Selecciona preguntas ({newExam.questionIds.length} seleccionadas):</p>
            <div className="question-picker">
              {questions.map((q) => (
                <label key={q.id} className={newExam.questionIds.includes(q.id) ? 'selected' : ''}>
                  <input type="checkbox" checked={newExam.questionIds.includes(q.id)} onChange={() => toggleQuestion(q.id)} />
                  [{q.topic}] {q.text.substring(0, 60)}...
                </label>
              ))}
            </div>
            <button type="submit">Crear Examen</button>
          </form>
          <div className="list">
            {exams.map((e) => (
              <div key={e.id} className="list-item">
                <strong>{e.title}</strong> — {e.topic}, {e.timeMinutes} min, {e.questionIds.length} preg
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── RESULTS ── */}
      {tab === 'results' && (
        <div className="tab-content">
          <div className="list">
            {results.map((r) => (
              <div key={r.id} className="list-item">
                Alumno: <strong>{r.studentId}</strong> — Examen: <strong>{r.examId}</strong> — Nota: <strong>{r.score}%</strong>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

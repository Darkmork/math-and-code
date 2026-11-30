import { Fragment, useState, useEffect } from 'react';
import { createUserWithEmailAndPassword, deleteUser as deleteAuthUser, signInWithEmailAndPassword, signOut, updateProfile, type User } from 'firebase/auth';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getStudents, getStudent, addQuestion, getChapters, getQuestionsByChapter, createUserProfile, deleteUserProfile, getStats, getAllResults, updateStudentGuideAccess, getSiteMetrics, type SiteMetricDay } from '../../services/firestore';
import { studentProvisioningAuth } from '../../services/firebase';
import { getAuthErrorCode, getAuthErrorMessage } from '../../services/auth-errors';
import { renderLatex } from '../../utils/latex';
import { OptionImage, QuestionImage } from '../question-image/QuestionImage';
import ExamBuilder from './ExamBuilder';
import type { AppUser, GuidePlan } from '../../models/user.model';
import type { Question, Chapter } from '../../models/question.model';
import type { DifficultyLevel } from '../../models/question.model';
import './admin.css';

type Tab = 'analytics' | 'students' | 'questions' | 'bank' | 'exams' | 'results';

const DIFFICULTIES: DifficultyLevel[] = ['básica', 'intermedia', 'alta'];
const LETTERS = ['A', 'B', 'C', 'D', 'E'];
const DIFF_LABEL: Record<string, string> = { básica: 'F', media: 'M', intermedia: 'M', alta: 'A', avanzada: 'A', easy: 'F', medium: 'M', hard: 'A' };
const SKILLS = ['Resolver problemas', 'Modelar', 'Representar', 'Argumentar'];

/** Convert 1-based number to Unicode circled number: ① ② ③ ... ⑳ */
function toCircleNum(n: number): string {
  if (n >= 1 && n <= 20) return String.fromCodePoint(0x245F + n);
  return String(n);
}

/** Normalize question options to {A,B,C,D} object regardless of stored format */
function normalizeOptions(options: unknown): Record<string, string> {
  if (Array.isArray(options)) {
    // Old format: [optA, optB, optC, optD]
    return { A: String(options[0] ?? ''), B: String(options[1] ?? ''), C: String(options[2] ?? ''), D: String(options[3] ?? ''), E: String(options[4] ?? '') };
  }
  if (options && typeof options === 'object') {
    // New format: {A, B, C, D} — filter out numeric keys from hybrid data
    const obj = options as Record<string, unknown>;
    return {
      A: String(obj.A ?? ''),
      B: String(obj.B ?? ''),
      C: String(obj.C ?? ''),
      D: String(obj.D ?? ''), E: String(obj.E ?? ''),
    };
  }
  return { A: '', B: '', C: '', D: '' };
}

export default function Admin() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('students');
  const [students, setStudents] = useState<AppUser[]>([]);
  const [_questions, setQuestions] = useState<Question[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [selectedChapter, setSelectedChapter] = useState<string>('');
  const [bankQuestions, setBankQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [stats, setStats] = useState<Awaited<ReturnType<typeof getStats>> | null>(null);
  const [recentResults, setRecentResults] = useState<Awaited<ReturnType<typeof getAllResults>>>([]);
  const [siteMetrics, setSiteMetrics] = useState<SiteMetricDay[]>([]);
  const [metricsLoading, setMetricsLoading] = useState(true);

  // Student form state
  const [studentForm, setStudentForm] = useState({ name: '', email: '', password: '', guidePlan: 'M1' as GuidePlan });
  const [studentError, setStudentError] = useState('');
  const [studentInfo, setStudentInfo] = useState('');
  const [studentSuccess, setStudentSuccess] = useState(false);
  const [studentSubmitting, setStudentSubmitting] = useState(false);
  const [deletingStudentId, setDeletingStudentId] = useState<string | null>(null);
  const [guideAccessStudentId, setGuideAccessStudentId] = useState<string | null>(null);

  // Manual question form state
  const [form, setForm] = useState({
    text: '', optionA: '', optionB: '', optionC: '', optionD: '',
    correctIndex: 0, difficulty: 'intermedia' as DifficultyLevel, topic: '',
    chapterId: '', skill: 'Resolver problemas', type: 'Situaciones rutinarias',
  });

  useEffect(() => { loadStudents(); loadChapters(); loadStats(); loadResults(); loadSiteMetrics(); }, []);

  async function loadSiteMetrics() {
    setMetricsLoading(true);
    try { setSiteMetrics(await getSiteMetrics()); }
    catch (error) { console.error('No fue posible cargar las métricas del sitio.', error); }
    finally { setMetricsLoading(false); }
  }

  async function loadStats() {
    const s = await getStats();
    setStats(s);
  }

  async function loadResults() {
    const r = await getAllResults();
    setRecentResults((r ?? []).slice(0, 20));
  }

  async function loadStudents() {
    const s = await getStudents();
    setStudents(s);
  }

  async function loadChapters() {
    const c = await getChapters();
    setChapters(c);
  }
  async function loadBank(chapterId: string) {
    setLoading(true);
    setSelectedChapter(chapterId);
    const qs = await getQuestionsByChapter(chapterId);
    setBankQuestions(qs);
    setLoading(false);
  }

  function handleAddQuestion() {
    const optionKeys = ['A', 'B', 'C', 'D'] as const;
    const opts = { A: form.optionA, B: form.optionB, C: form.optionC, D: form.optionD };
    if (!form.text || Object.values(opts).some(o => !o) || !form.topic || !form.chapterId) return;
    const chapter = chapters.find(c => c.id === form.chapterId);
    const correctKey = optionKeys[form.correctIndex];
    addQuestion({
      chapterId: form.chapterId,
      chapterTitle: chapter?.title ?? form.chapterId,
      number: 0,
      level: chapter?.level ?? 'M1',
      topic: form.topic,
      skill: form.skill as Question['skill'],
      type: form.type,
      text: form.text,
      options: opts,
      correctKey,
      difficulty: form.difficulty,
      hasSuficienciaDatos: false,
    }).then(() => {
      setQuestions(prev => [...prev]);
      setForm({ ...form, text: '', optionA: '', optionB: '', optionC: '', optionD: '', topic: '' });
    });
  }

  async function handleDeleteStudent(uid: string) {
    setStudentError('');
    setStudentInfo('');
    setStudentSuccess(false);
    setDeletingStudentId(uid);
    try {
      await deleteUserProfile(uid);
      setStudents(prev => prev.filter(s => s.uid !== uid));
      setStudentInfo('Perfil eliminado. La cuenta de acceso debe eliminarse también desde Firebase Authentication.');
    } catch (err: unknown) {
      setStudentError(getAuthErrorMessage(err));
    } finally {
      setDeletingStudentId(null);
    }
  }

  async function handleAddStudent(e: React.FormEvent) {
    e.preventDefault();
    setStudentError('');
    setStudentInfo('');
    setStudentSuccess(false);
    const { name, email, password, guidePlan } = studentForm;
    if (!name || !email || !password) { setStudentError('Todos los campos son obligatorios.'); return; }
    setStudentSubmitting(true);
    let createdAuthUser: User | null = null;
    let isNewAuthUser = false;
    try {
      const normalizedEmail = email.trim();
      const normalizedName = name.trim();
      try {
        const cred = await createUserWithEmailAndPassword(studentProvisioningAuth, normalizedEmail, password);
        createdAuthUser = cred.user;
        isNewAuthUser = true;
      } catch (creationError) {
        if (getAuthErrorCode(creationError) !== 'auth/email-already-in-use') throw creationError;

        const existingCredential = await signInWithEmailAndPassword(studentProvisioningAuth, normalizedEmail, password);
        createdAuthUser = existingCredential.user;
        const existingProfile = await getStudent(createdAuthUser.uid);
        if (existingProfile) {
          throw Object.assign(new Error('User already exists'), { code: 'auth/email-already-in-use' });
        }
      }

      await updateProfile(createdAuthUser, { displayName: normalizedName });
      try {
        await createUserProfile(createdAuthUser.uid, {
          name: normalizedName,
          email: normalizedEmail,
          role: 'student',
          createdAt: new Date(),
          guidePlan,
          enabledGuideIds: [],
        });
      } catch (profileError) {
        if (isNewAuthUser) await deleteAuthUser(createdAuthUser).catch(() => undefined);
        throw profileError;
      }
      setStudentForm({ name: '', email: '', password: '', guidePlan: 'M1' });
      setStudentSuccess(true);
      await loadStudents();
      await loadStats();
    } catch (err: unknown) {
      setStudentError(getAuthErrorMessage(err));
    } finally {
      await signOut(studentProvisioningAuth).catch(() => undefined);
      setStudentSubmitting(false);
    }
  }

  const m1Chapters = chapters.filter(c => c.level === 'M1');
  const m2Chapters = chapters.filter(c => c.level === 'M2');

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  function getStudentPlan(student: AppUser): GuidePlan {
    return student.guidePlan ?? 'M1M2';
  }

  function getEligibleChapters(plan: GuidePlan): Chapter[] {
    return chapters.filter(chapter => plan === 'M1M2' || chapter.level === plan);
  }

  function getEnabledGuideIds(student: AppUser): string[] {
    const plan = getStudentPlan(student);
    const eligibleIds = new Set(getEligibleChapters(plan).map(chapter => chapter.id));
    if (student.enabledGuideIds === undefined) return [...eligibleIds];
    return student.enabledGuideIds.filter(id => eligibleIds.has(id));
  }

  const lastSevenDays = siteMetrics.slice(0, 7);
  const metricTotals = lastSevenDays.reduce((totals, day) => ({
    visitors: totals.visitors + day.uniqueVisitors,
    views: totals.views + day.pageViews,
    started: totals.started + Number(day.events.reto_iniciado ?? 0),
    completed: totals.completed + Number(day.events.reto_completado ?? 0),
    contacts: totals.contacts + Number(day.events.whatsapp_abierto ?? 0) + Number(day.events.formulario_enviado ?? 0),
  }), { visitors: 0, views: 0, started: 0, completed: 0, contacts: 0 });

  async function saveStudentGuideAccess(student: AppUser, plan: GuidePlan, enabledGuideIds: string[]) {
    const allowed = new Set(getEligibleChapters(plan).map(chapter => chapter.id));
    const nextIds = enabledGuideIds.filter(id => allowed.has(id));
    await updateStudentGuideAccess(student.uid, plan, nextIds);
    setStudents(current => current.map(item => item.uid === student.uid
      ? { ...item, guidePlan: plan, enabledGuideIds: nextIds }
      : item));
  }

  return (
    <div className="admin">
      <header className="admin-header">
        <div>
          <p className="admin-eyebrow">Math &amp; Code</p>
          <h1>Panel de Administración</h1>
        </div>
        <div className="admin-header__actions">
          <Link to="/" className="admin-nav-button">← Volver al inicio</Link>
          <button type="button" className="admin-nav-button admin-nav-button--logout" onClick={handleLogout}>Cerrar sesión</button>
        </div>
      </header>

      {stats && (
        <div className="stats-bar">
          <div className="stat-card">
            <span className="stat-num">{stats.totalStudents}</span>
            <span className="stat-label">Alumnos</span>
          </div>
          <div className="stat-card">
            <span className="stat-num">{stats.totalQuestions}</span>
            <span className="stat-label">Preguntas</span>
          </div>
          <div className="stat-card">
            <span className="stat-num">{stats.totalResults}</span>
            <span className="stat-label">Intentos</span>
          </div>
          {stats.avgScore !== null && (
            <div className="stat-card">
              <span className="stat-num">{stats.avgScore}%</span>
              <span className="stat-label">Promedio</span>
            </div>
          )}
          <div className="stat-card">
            <span className="stat-num">{Object.keys(stats.byDifficulty).reduce((s, k) => s + (stats.byDifficulty[k] || 0), 0)}</span>
            <span className="stat-label">Básica</span>
          </div>
        </div>
      )}

      <div className="admin-tabs">
        {(['analytics', 'students', 'questions', 'bank', 'exams', 'results'] as Tab[]).map(t => (
          <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
            {t === 'analytics' ? 'Visitas' : t === 'students' ? 'Alumnos' :
             t === 'questions' ? 'Agregar Pregunta' :
             t === 'bank' ? 'Banco de Preguntas' :
             t === 'exams' ? 'Simulacros' : 'Resultados'}
          </button>
        ))}
      </div>

      {tab === 'analytics' && (
        <section className="admin-section metrics-section">
          <div className="metrics-heading"><div><h2>Actividad del sitio</h2><p>Resumen privado de los últimos siete días. Solo considera visitantes que aceptaron estadísticas.</p></div><button type="button" className="btn-preview-back" onClick={() => void loadSiteMetrics()}>Actualizar</button></div>
          {metricsLoading ? <p className="empty">Cargando métricas…</p> : <>
            <div className="metrics-summary">
              <article><strong>{metricTotals.visitors}</strong><span>Visitantes</span></article>
              <article><strong>{metricTotals.views}</strong><span>Páginas vistas</span></article>
              <article><strong>{metricTotals.started}</strong><span>Retos iniciados</span></article>
              <article><strong>{metricTotals.completed}</strong><span>Retos terminados</span></article>
              <article><strong>{metricTotals.contacts}</strong><span>Contactos</span></article>
            </div>
            <div className="metrics-table-wrap"><table className="metrics-table"><thead><tr><th>Fecha</th><th>Visitantes</th><th>Vistas</th><th>Iniciados</th><th>Terminados</th><th>Contactos</th></tr></thead><tbody>
              {lastSevenDays.map(day => <tr key={day.dateKey}><td>{new Date(`${day.dateKey}T12:00:00`).toLocaleDateString('es-CL', { day: '2-digit', month: 'short' })}</td><td>{day.uniqueVisitors}</td><td>{day.pageViews}</td><td>{day.events.reto_iniciado ?? 0}</td><td>{day.events.reto_completado ?? 0}</td><td>{Number(day.events.whatsapp_abierto ?? 0) + Number(day.events.formulario_enviado ?? 0)}</td></tr>)}
              {!lastSevenDays.length && <tr><td colSpan={6}>Las métricas comenzarán a aparecer desde hoy.</td></tr>}
            </tbody></table></div>
            <p className="metrics-note">Para análisis detallado de fuentes, dispositivos y navegación puedes seguir utilizando Google Analytics.</p>
          </>}
        </section>
      )}

      {/* ── Students ── */}
      {tab === 'students' && (
        <div className="admin-section">
          <h2>Alumnos ({students.length})</h2>

          <form className="form-grid student-form" onSubmit={handleAddStudent}>
            <div className="form-field">
              <label htmlFor="student-name">Nombre completo</label>
              <input id="student-name" value={studentForm.name} onChange={e => setStudentForm(f => ({ ...f, name: e.target.value }))} placeholder="Juan Pérez" disabled={studentSubmitting} required />
            </div>
            <div className="form-field">
              <label htmlFor="student-email">Correo electrónico</label>
              <input id="student-email" type="email" value={studentForm.email} onChange={e => setStudentForm(f => ({ ...f, email: e.target.value }))} placeholder="juan@ejemplo.com" disabled={studentSubmitting} required />
            </div>
            <div className="form-field">
              <label htmlFor="student-password">Contraseña provisional</label>
              <input id="student-password" type="password" minLength={6} value={studentForm.password} onChange={e => setStudentForm(f => ({ ...f, password: e.target.value }))} placeholder="Mínimo 6 caracteres" autoComplete="new-password" disabled={studentSubmitting} required />
            </div>
            <div className="form-field">
              <label htmlFor="student-guide-plan">Plan de contenidos</label>
              <select id="student-guide-plan" value={studentForm.guidePlan} onChange={e => setStudentForm(f => ({ ...f, guidePlan: e.target.value as GuidePlan }))} disabled={studentSubmitting}>
                <option value="M1">Solo M1</option>
                <option value="M2">Solo M2</option>
                <option value="M1M2">M1 + M2</option>
              </select>
              <small>La cuenta comenzará sin guías; podrás asignarlas después.</small>
            </div>
            <div className="form-field student-form__action">
              <button type="submit" className="btn-primary" disabled={studentSubmitting}>{studentSubmitting ? 'Creando alumno…' : 'Agregar alumno'}</button>
            </div>
            {studentError && <p className="student-notice student-notice--error" role="alert">{studentError}</p>}
            {studentInfo && <p className="student-notice student-notice--info" role="status">{studentInfo}</p>}
            {studentSuccess && <p className="student-notice student-notice--success" role="status">Alumno creado exitosamente.</p>}
          </form>

          {students.length === 0 ? (
            <p className="empty">Sin alumnos registrados.</p>
          ) : (
            <table className="admin-table">
              <thead>
                <tr><th>Nombre</th><th>Email</th><th>Acciones</th></tr>
              </thead>
              <tbody>
                {students.map(s => (
                  <Fragment key={s.uid}>
                  <tr>
                    <td>{s.name}</td>
                    <td>{s.email}</td>
                    <td>
                      <button className="btn-secondary" onClick={() => setGuideAccessStudentId(current => current === s.uid ? null : s.uid)}>
                        Gestionar guías
                      </button>{' '}
                      <button className="btn-danger" onClick={() => handleDeleteStudent(s.uid)} disabled={deletingStudentId === s.uid}>
                        {deletingStudentId === s.uid ? 'Eliminando…' : 'Eliminar perfil'}
                      </button>
                    </td>
                  </tr>
                  {guideAccessStudentId === s.uid && (() => {
                    const plan = getStudentPlan(s);
                    const eligible = getEligibleChapters(plan);
                    const enabledIds = getEnabledGuideIds(s);
                    const enabled = new Set(enabledIds);
                    return (
                      <tr className="student-unlock-row">
                        <td colSpan={3}>
                          <div className="student-unlock-panel">
                            <div className="guide-access-heading">
                              <div>
                                <strong>Material visible para {s.name}</strong>
                                <p>{enabledIds.length} de {eligible.length} guías habilitadas.</p>
                              </div>
                              <label>
                                Plan
                                <select value={plan} onChange={event => void saveStudentGuideAccess(s, event.target.value as GuidePlan, getEnabledGuideIds(s))}>
                                  <option value="M1">Solo M1</option>
                                  <option value="M2">Solo M2</option>
                                  <option value="M1M2">M1 + M2</option>
                                </select>
                              </label>
                            </div>
                            <div className="guide-access-actions">
                              <button type="button" className="btn-secondary" onClick={() => void saveStudentGuideAccess(s, plan, eligible.map(chapter => chapter.id))}>Habilitar todas</button>
                              <button type="button" className="btn-secondary" onClick={() => void saveStudentGuideAccess(s, plan, [])}>Ocultar todas</button>
                            </div>
                            <div className="guide-access-grid">
                              {eligible.map(chapter => (
                                <label key={chapter.id} className="guide-access-option">
                                  <input
                                    type="checkbox"
                                    checked={enabled.has(chapter.id)}
                                    onChange={() => void saveStudentGuideAccess(
                                      s,
                                      plan,
                                      enabled.has(chapter.id)
                                        ? enabledIds.filter(id => id !== chapter.id)
                                        : [...enabledIds, chapter.id],
                                    )}
                                  />
                                  <span><b>{chapter.id}</b>{chapter.title}</span>
                                </label>
                              ))}
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })()}
                  </Fragment>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* ── Add Question ── */}
      {tab === 'questions' && (
        <div className="admin-section">
          <h2>Agregar Pregunta</h2>
          <div className="form-grid">
            <label className="form-field full">
              Texto de la pregunta
              <textarea value={form.text} onChange={e => setForm({ ...form, text: e.target.value })} rows={3} placeholder="Enunciado de la pregunta..." />
            </label>

            <label className="form-field">
              Opción A (correcta si índice = 0)
              <input value={form.optionA} onChange={e => setForm({ ...form, optionA: e.target.value })} />
            </label>
            <label className="form-field">
              Opción B
              <input value={form.optionB} onChange={e => setForm({ ...form, optionB: e.target.value })} />
            </label>
            <label className="form-field">
              Opción C
              <input value={form.optionC} onChange={e => setForm({ ...form, optionC: e.target.value })} />
            </label>
            <label className="form-field">
              Opción D
              <input value={form.optionD} onChange={e => setForm({ ...form, optionD: e.target.value })} />
            </label>

            <label className="form-field">
              Índice respuesta correcta
              <select value={form.correctIndex} onChange={e => setForm({ ...form, correctIndex: Number(e.target.value) })}>
                <option value={0}>A</option><option value={1}>B</option><option value={2}>C</option><option value={3}>D</option>
              </select>
            </label>

            <label className="form-field">
              Capítulo
              <select value={form.chapterId} onChange={e => setForm({ ...form, chapterId: e.target.value })}>
                <option value="">Seleccionar capítulo</option>
                <optgroup label="M1 — Números">
                  {m1Chapters.filter(c => c.axis === 'numeros').map(c => <option key={c.id} value={c.id}>{c.id} — {c.title}</option>)}
                </optgroup>
                <optgroup label="M1 — Álgebra">
                  {m1Chapters.filter(c => c.axis === 'algebra').map(c => <option key={c.id} value={c.id}>{c.id} — {c.title}</option>)}
                </optgroup>
                <optgroup label="M1 — Geometría">
                  {m1Chapters.filter(c => c.axis === 'geometria').map(c => <option key={c.id} value={c.id}>{c.id} — {c.title}</option>)}
                </optgroup>
                <optgroup label="M1 — Probabilidad">
                  {m1Chapters.filter(c => c.axis === 'probabilidad').map(c => <option key={c.id} value={c.id}>{c.id} — {c.title}</option>)}
                </optgroup>
                <optgroup label="M2">
                  {m2Chapters.map(c => <option key={c.id} value={c.id}>{c.id} — {c.title}</option>)}
                </optgroup>
              </select>
            </label>

            <label className="form-field">
              Tema
              <input value={form.topic} onChange={e => setForm({ ...form, topic: e.target.value })} placeholder="Ej: Números enteros" />
            </label>

            <label className="form-field">
              Habilidad
              <select value={form.skill} onChange={e => setForm({ ...form, skill: e.target.value })}>
                {SKILLS.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>

            <label className="form-field">
              Tipo
              <input value={form.type} onChange={e => setForm({ ...form, type: e.target.value })} placeholder="Ej: Situaciones rutinarias" />
            </label>

            <label className="form-field">
              Dificultad
              <select value={form.difficulty} onChange={e => setForm({ ...form, difficulty: e.target.value as DifficultyLevel })}>
                {DIFFICULTIES.map(d => <option key={d} value={d}>{DIFF_LABEL[d]}</option>)}
              </select>
            </label>
          </div>

          <button className="btn-primary" onClick={handleAddQuestion}>Agregar Pregunta</button>
        </div>
      )}

      {/* ── Question Bank ── */}
      {tab === 'bank' && !previewMode && (
        <div className="admin-section">
          <div className="bank-header-row">
            <h2>Banco de Preguntas</h2>
            {selectedChapter && bankQuestions.length > 0 && (
              <button className="btn-preview" onClick={() => setPreviewMode(true)}>
                Vista previa alumno
              </button>
            )}
          </div>

          <div className="chapter-selector">
            <select value={selectedChapter} onChange={e => loadBank(e.target.value)}>
              <option value="">— Elegir capítulo —</option>
              <optgroup label="M1 — Números">
                {m1Chapters.filter(c => c.axis === 'numeros').map(c => <option key={c.id} value={c.id}>{c.id} — {c.title}</option>)}
              </optgroup>
              <optgroup label="M1 — Álgebra">
                {m1Chapters.filter(c => c.axis === 'algebra').map(c => <option key={c.id} value={c.id}>{c.id} — {c.title}</option>)}
              </optgroup>
              <optgroup label="M1 — Geometría">
                {m1Chapters.filter(c => c.axis === 'geometria').map(c => <option key={c.id} value={c.id}>{c.id} — {c.title}</option>)}
              </optgroup>
              <optgroup label="M1 — Probabilidad">
                {m1Chapters.filter(c => c.axis === 'probabilidad').map(c => <option key={c.id} value={c.id}>{c.id} — {c.title}</option>)}
              </optgroup>
              <optgroup label="M2">
                {m2Chapters.map(c => <option key={c.id} value={c.id}>{c.id} — {c.title}</option>)}
              </optgroup>
            </select>
          </div>

          {loading && <p>Cargando...</p>}

          {!loading && selectedChapter && bankQuestions.length > 0 && (
            <GuideView questions={bankQuestions} />
          )}

          {!loading && selectedChapter && bankQuestions.length === 0 && (
            <p className="empty">No hay preguntas en este capítulo.</p>
          )}
        </div>
      )}

      {/* ── Question Bank — Preview mode ── */}
      {tab === 'bank' && previewMode && selectedChapter && (
        <div className="admin-section">
          <div className="bank-header-row">
            <h2>Vista previa — {bankQuestions[0]?.chapterTitle}</h2>
            <button className="btn-preview-back" onClick={() => setPreviewMode(false)}>
              Volver al banco
            </button>
          </div>
          <StudentPreview questions={bankQuestions} />
        </div>
      )}

      {/* ── Exams ── */}
      {tab === 'exams' && (
        <ExamBuilder chapters={chapters} />
      )}

      {/* ── Results ── */}
      {tab === 'results' && (
        <div className="admin-section">
          <h2>Resultados ({recentResults.length})</h2>
          {recentResults.length === 0 ? (
            <p className="empty">Sin resultados aún.</p>
          ) : (
            <table className="admin-table">
              <thead>
                <tr><th>Alumno ID</th><th>Examen</th><th>Nota</th><th>Fecha</th></tr>
              </thead>
              <tbody>
                {recentResults.map(r => (
                  <tr key={r.id}>
                    <td>{r.studentId.slice(0, 8)}…</td>
                    <td>{r.examId.slice(0, 8)}…</td>
                    <td>
                      <span style={{
                        color: r.score >= 70 ? '#2e7d32' : r.score >= 50 ? '#e65100' : '#c62828',
                        fontWeight: 600
                      }}>{r.score}%</span>
                    </td>
                    <td>{r.completedAt ? new Date(r.completedAt).toLocaleDateString('es-CL') : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}

function StudentPreview({ questions }: { questions: Question[] }) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);

  function handleSelect(id: string, key: string) {
    if (submitted) return;
    setAnswers(prev => ({ ...prev, [id]: key }));
  }

  function handleSubmit() {
    setSubmitted(true);
  }

  const optionKeys = ['A', 'B', 'C', 'D'] as const;

  return (
    <div className="practice-guide">
      <div className="practice-guide-header">
        <div className="practice-guide-meta">
          <span className="practice-level">{questions[0].level}</span>
          <span className="practice-chapter-id">{questions[0].chapterId}</span>
        </div>
        <h1 className="practice-guide-title">{questions[0].chapterTitle}</h1>
        <p className="practice-guide-sub">
          {questions.length} preguntas · <span className="answered-count">{Object.keys(answers).length} respondidas</span>
        </p>
      </div>

      <div className="practice-questions">
        {questions.map((q, idx) => {
          const opts = normalizeOptions(q.options);
          return (
          <div key={q.id} className="practice-q">
            <div className="practice-q-row">
              <span className="practice-q-num">{idx + 1}.</span>
              <p className="practice-q-text" dangerouslySetInnerHTML={{ __html: renderLatex(q.text) }} />
              <QuestionImage question={q} />
            </div>
            <div className="practice-options">
              {optionKeys.map(key => {
                const isSelected = answers[q.id] === key;
                const isCorrect = key === q.correctKey;
                const isWrong = isSelected && !isCorrect;
                let cls = 'practice-opt';
                if (submitted && isCorrect) cls += ' opt-correct';
                if (submitted && isWrong) cls += ' opt-wrong';
                if (isSelected && !submitted) cls += ' opt-selected';
                return (
                  <button key={key} className={cls} onClick={() => handleSelect(q.id, key)} disabled={submitted}>
                    <span className="opt-letter">{key}</span>
                    <span className="opt-text" dangerouslySetInnerHTML={{ __html: renderLatex(opts[key]) }} />
                    <OptionImage question={q} optionKey={key} />
                    {submitted && isCorrect && <span className="opt-icon">✓</span>}
                    {submitted && isWrong && <span className="opt-icon">✗</span>}
                  </button>
                );
              })}
            </div>
            {submitted && q.resolution && (
              <div className="q-resolution">
                <strong>Resolución:</strong>
                <span dangerouslySetInnerHTML={{ __html: renderLatex(q.resolution) }} />
              </div>
            )}
            </div>
          );
        })}
      </div>

      <div className="practice-footer">
        {!submitted ? (
          <>
            <p className="footer-hint">{Object.keys(answers).length} de {questions.length} respondidas</p>
            <button className="btn-submit" onClick={handleSubmit} disabled={Object.keys(answers).length === 0}>
              Revisar respuestas
            </button>
          </>
        ) : (
          <div className="footer-results">
            <div className="footer-score">
              <span className="footer-pct">
                {Math.round((questions.filter(q => answers[q.id] === q.correctKey).length / questions.length) * 100)}%
              </span>
              <span>correctas</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function GuideView({ questions }: { questions: Question[] }) {
  const chapter = questions[0];
  const stats = {
    easy: questions.filter(q => q.difficulty === 'básica').length,
    medium: questions.filter(q => q.difficulty === 'media').length,
    hard: questions.filter(q => q.difficulty === 'avanzada').length,
  };

  return (
    <div className="guide-view">
      {/* ── Guide header ── */}
      <div className="guide-header">
        <div className="guide-meta">
          <span className="guide-level">{chapter.level}</span>
          <span className="guide-chapter-id">{chapter.chapterId}</span>
        </div>
        <h1 className="guide-title">{chapter.chapterTitle}</h1>
        <p className="guide-subtitle">Guía de ejercicios — {questions.length} preguntas</p>
        <div className="guide-stats">
          <span className="stat easy">● {stats.easy} Fácil</span>
          <span className="stat medium">● {stats.medium} Medio</span>
          <span className="stat hard">● {stats.hard} Avanzada</span>
        </div>
      </div>

      {/* ── Questions ── */}
      <div className="guide-questions">
        {questions.map((q) => (
          <div key={q.id} className="guide-q">
            <div className="guide-q-header">
              <span className="guide-q-num">{toCircleNum(q.number)}</span>
              <div className="guide-q-badges">
                <span className={`badge badge-${q.difficulty}`}>{DIFF_LABEL[q.difficulty] ?? q.difficulty}</span>
                <span className="badge badge-skill">{q.skill}</span>
              </div>
            </div>
            <p className="guide-q-text" dangerouslySetInnerHTML={{ __html: renderLatex(q.text) }} />
            <QuestionImage question={q} />
            <div className="guide-options">
              {(() => {
                const opts = normalizeOptions(q.options);
                return LETTERS.map(key => (
                  opts[key] || q.optionImages?.[key] ? (
                    <span key={key} className={`guide-opt ${key === q.correctKey ? 'correct' : ''}`}>
                      <span className="guide-opt-letter">({key})</span>
                      <span dangerouslySetInnerHTML={{ __html: renderLatex(opts[key]) }} />
                      <OptionImage question={q} optionKey={key} />
                    </span>
                  ) : null
                ));
              })()}
            </div>
            {q.resolution && (
              <details className="guide-resolution">
                <summary>Resolución</summary>
                <p dangerouslySetInnerHTML={{ __html: renderLatex(q.resolution) }} />
                {q.distractors && <p className="guide-distractors" dangerouslySetInnerHTML={{ __html: renderLatex(q.distractors) }} />}
              </details>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getChapters, getGuideProgress, getStudent } from '../../services/firestore';
import { answerGuideQuestion, startGuidePractice, type GuideAnswerResult } from '../../services/guide-practice';
import { saveExamResponse, startExam, submitExam, type ExamSubmission } from '../../services/exam-attempt';
import { renderLatex } from '../../utils/latex';
import { OptionImage, QuestionImage } from '../question-image/QuestionImage';
import type { Question, Chapter } from '../../models/question.model';
import type { Exam as ExamModel } from '../../models/exam.model';
import { getDefaultPracticeQuestionCount, getQuestionBlockSize, paginateQuestions } from './exam-logic';
import { getGuideAccess, type GuideAccessProfile } from './guide-access';
import { downloadGuidePdf } from '../../services/guide-pdf';
import './exam.css';

type Mode = 'selector' | 'practice' | 'results';

/** Convert 1-based number to Unicode circled number: ① ② ③ ... ⑳ */
function toCircleNum(n: number): string {
  if (n >= 1 && n <= 20) return String.fromCodePoint(0x245F + n);
  return String(n);
}

function normalizeOptions(options: unknown): Record<string, string> {
  if (Array.isArray(options)) {
    return { A: String(options[0] ?? ''), B: String(options[1] ?? ''), C: String(options[2] ?? ''), D: String(options[3] ?? ''), E: String(options[4] ?? '') };
  }
  if (options && typeof options === 'object') {
    const obj = options as Record<string, unknown>;
    return {
      A: String(obj.A ?? ''), B: String(obj.B ?? ''), C: String(obj.C ?? ''), D: String(obj.D ?? ''), E: String(obj.E ?? ''),
    };
  }
  return { A: '', B: '', C: '', D: '' };
}

export default function Exam() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { id: examId } = useParams();

  const [mode, setMode] = useState<Mode>('selector');
  const [activeExam, setActiveExam] = useState<ExamModel | null>(null);
  const [loadingExam, setLoadingExam] = useState(Boolean(examId));
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [corrected, setCorrected] = useState<Record<string, boolean>>({});
  const [correctionResults, setCorrectionResults] = useState<Record<string, GuideAnswerResult>>({});
  const [correctionErrors, setCorrectionErrors] = useState<Record<string, string>>({});
  const [practiceAttemptId, setPracticeAttemptId] = useState<string | null>(null);
  const [examAttemptId, setExamAttemptId] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [examSubmission, setExamSubmission] = useState<ExamSubmission | null>(null);
  const [examSubmitting, setExamSubmitting] = useState(false);
  const [score, setScore] = useState<number | null>(null);
  const [currentPage, setCurrentPage] = useState(0);
  const [activeChapterId, setActiveChapterId] = useState<string | null>(null);
  const [answeredCounts, setAnsweredCounts] = useState<Record<string, number>>({});
  const [, setAnsweredIds] = useState<Record<string, string[]>>({});
  const [guideAccessProfile, setGuideAccessProfile] = useState<GuideAccessProfile>({});
  const submitExamRef = useRef<() => Promise<void>>(async () => undefined);
  const answerRevisionRef = useRef(0);

  const handleSubmitExam = useCallback(async () => {
    if (!examAttemptId || examSubmitting) return;
    setExamSubmitting(true);
    try {
      const submission = await submitExam(examAttemptId, answers);
      setExamSubmission(submission);
      setScore(submission.score);
      setCorrectionResults(Object.fromEntries(submission.outcomes.map(outcome => [outcome.questionId, {
        correct: outcome.correct, resolution: outcome.resolution,
      }])));
      setCorrected(Object.fromEntries(questions.map(question => [question.id, true])));
      setMode('results');
    } catch (error) {
      setCorrectionErrors(previous => ({ ...previous, __exam: error instanceof Error ? error.message : 'No fue posible entregar el ensayo.' }));
    } finally {
      setExamSubmitting(false);
    }
  }, [answers, examAttemptId, examSubmitting, questions]);

  useEffect(() => {
    submitExamRef.current = handleSubmitExam;
  }, [handleSubmitExam]);

  useEffect(() => {
    if (!user) return;
    Promise.all([getChapters(), getGuideProgress(user.uid), getStudent(user.uid)]).then(([nextChapters, progress, profile]) => {
      setChapters(nextChapters);
      setAnsweredCounts(Object.fromEntries(progress.map(item => [item.chapterId, item.answeredQuestionIds.length])));
      setAnsweredIds(Object.fromEntries(progress.map(item => [item.chapterId, item.answeredQuestionIds])));
      setGuideAccessProfile({
        guidePlan: profile?.guidePlan,
        enabledGuideIds: profile?.enabledGuideIds,
      });
    });
  }, [user]);

  useEffect(() => {
    if (!examId) return;
    let active = true;
    startExam(examId).then(attempt => {
      if (!active) return;
      setActiveExam({
        id: attempt.exam.id,
        title: attempt.exam.title,
        questionIds: attempt.exam.questions.map(question => question.id),
        timeMinutes: attempt.exam.durationMinutes,
        durationMinutes: attempt.exam.durationMinutes,
        topic: attempt.exam.examType,
        level: attempt.exam.level,
        examType: attempt.exam.examType,
        createdBy: '',
      });
      setExamAttemptId(attempt.attemptId);
      setQuestions(attempt.exam.questions);
      setAnswers(attempt.answers ?? {});
      answerRevisionRef.current = Math.max(0, ...Object.values(attempt.answerRevisions ?? {}));
      const expiry = attempt.expiresAt ? new Date(attempt.expiresAt).getTime() : Date.now() + attempt.exam.durationMinutes * 60_000;
      setRemainingSeconds(Math.max(0, Math.ceil((expiry - Date.now()) / 1000)));
      setMode('practice');
      setLoadingExam(false);
    }).catch(() => { if (active) setLoadingExam(false); });
    return () => { active = false; };
  }, [examId]);

  useEffect(() => {
    if (!activeExam || mode !== 'practice') return;
    const timer = window.setInterval(() => {
      setRemainingSeconds(value => {
        if (value === null) return null;
        if (value <= 1) {
          window.queueMicrotask(() => void submitExamRef.current());
          return 0;
        }
        return value - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeExam, mode]);

  async function handleStart(chapterId: string, count: number) {
    setCorrectionErrors(previous => ({ ...previous, __start: '' }));
    let practice;
    try {
      practice = await startGuidePractice(chapterId, count);
    } catch (error) {
      setCorrectionErrors(previous => ({ ...previous, __start: error instanceof Error ? error.message : 'No fue posible iniciar la práctica.' }));
      return;
    }
    if (!practice.questions.length) return;
    setQuestions(practice.questions);
    setPracticeAttemptId(practice.attemptId);
    setAnswers({});
    setCorrected({});
    setCorrectionResults({});
    setCorrectionErrors({});
    setScore(null);
    setCurrentPage(0);
    setActiveExam(null);
    setActiveChapterId(chapterId);
    setMode('practice');
  }

  function handleSelect(questionId: string, key: string) {
    if (corrected[questionId]) return;
    setAnswers(prev => ({ ...prev, [questionId]: key }));
    if (activeExam && examAttemptId) {
      answerRevisionRef.current += 1;
      void saveExamResponse(examAttemptId, questionId, key, answerRevisionRef.current).catch(error => {
        setCorrectionErrors(previous => ({ ...previous, [questionId]: error instanceof Error ? error.message : 'No se guardó la respuesta.' }));
      });
    }
  }

  async function handleCorrect(questionId: string) {
    const question = questions.find(item => item.id === questionId);
    const chapterId = activeChapterId ?? question?.chapterId;
    if (!user || !practiceAttemptId || !chapterId || !answers[questionId] || corrected[questionId]) return;
    setCorrectionErrors(previous => ({ ...previous, [questionId]: '' }));
    let answerResult: GuideAnswerResult;
    try {
      answerResult = await answerGuideQuestion(practiceAttemptId, chapterId, questionId, answers[questionId]);
    } catch (error) {
      setCorrectionErrors(previous => ({
        ...previous,
        [questionId]: error instanceof Error ? error.message : 'No fue posible corregir esta pregunta.',
      }));
      return;
    }
    const nextCorrected = { ...corrected, [questionId]: true };
    const nextResults = { ...correctionResults, [questionId]: answerResult };
    setCorrected(nextCorrected);
    setCorrectionResults(nextResults);
    if (chapterId) {
      setAnsweredIds(previous => {
        const current = previous[chapterId] ?? [];
        if (current.includes(questionId)) return previous;
        const next = [...current, questionId];
        setAnsweredCounts(counts => ({ ...counts, [chapterId]: next.length }));
        return { ...previous, [chapterId]: next };
      });
    }

    if (Object.keys(nextCorrected).length !== questions.length) return;
    const correct = Object.values(nextResults).filter(result => result.correct).length;
    const pct = Math.round((correct / questions.length) * 100);
    setScore(pct);
  }

  function getResult(q: Question): 'correct' | 'wrong' | 'unanswered' {
    if (!corrected[q.id]) return 'unanswered';
    return correctionResults[q.id]?.correct ? 'correct' : 'wrong';
  }

  if (loadingExam) return <div className="practice-loading">Cargando ensayo…</div>;

  if (examId && !loadingExam && questions.length === 0) {
    return <div className="practice-loading">No encontramos preguntas para este ensayo.</div>;
  }

  // ── Chapter selector ──────────────────────────────────────────────────────
  if (mode === 'selector') {
    const access = getGuideAccess(chapters, guideAccessProfile);
    const visibleChapters = chapters.filter(chapter => access[chapter.id]?.visible);
    const m1 = visibleChapters.filter(c => c.level === 'M1' && c.kind !== 'integrative');
    const m2 = visibleChapters.filter(c => c.level === 'M2' && c.kind !== 'integrative');
    const m1Integrative = visibleChapters.filter(c => c.level === 'M1' && c.kind === 'integrative');
    const m2Integrative = visibleChapters.filter(c => c.level === 'M2' && c.kind === 'integrative');
    return (
      <div className="practice-selector">
        <StudentExerciseNav onLogout={async () => { await logout(); navigate('/login', { replace: true }); }} />
        <div className="practice-hero">
          <h1>Math &amp; Code</h1>
          <p className="practice-tagline">Practica por capítulo · PAES M1 &amp; M2</p>
        </div>
        <div className="chapter-list">
          {m1.length > 0 && (
            <div className="chapter-list-group">
              <h2>M1 — Competencia Matemática 1</h2>
              {m1.map(ch => <ChapterRow key={ch.id} chapter={ch} answered={answeredCounts[ch.id] ?? 0} locked={false} onStart={count => void handleStart(ch.id, count)} />)}
            </div>
          )}
          {m2.length > 0 && (
            <div className="chapter-list-group">
              <h2>M2 — Competencia Matemática 2</h2>
              {m2.map(ch => <ChapterRow key={ch.id} chapter={ch} answered={answeredCounts[ch.id] ?? 0} locked={false} onStart={count => void handleStart(ch.id, count)} />)}
            </div>
          )}
          {(m1Integrative.length > 0 || m2Integrative.length > 0) && (
            <div className="chapter-list-group chapter-list-group--integrative">
              <div className="integrative-heading">
                <span className="integrative-kicker">Repaso por eje</span>
                <h2>Guías integradoras</h2>
                <p>Combina contenidos de varias guías y descubre qué unidad conviene reforzar.</p>
              </div>
              {m1Integrative.length > 0 && <>
                <h3>M1 — Integradoras</h3>
                {m1Integrative.map(ch => <ChapterRow key={ch.id} chapter={ch} answered={answeredCounts[ch.id] ?? 0} locked={false} onStart={count => void handleStart(ch.id, count)} />)}
              </>}
              {m2Integrative.length > 0 && <>
                <h3>M2 — Integradoras</h3>
                {m2Integrative.map(ch => <ChapterRow key={ch.id} chapter={ch} answered={answeredCounts[ch.id] ?? 0} locked={false} onStart={count => void handleStart(ch.id, count)} />)}
              </>}
            </div>
          )}
          {visibleChapters.length === 0 && <p className="empty-state">Tu profesor todavía no ha habilitado guías para tu cuenta.</p>}
          {correctionErrors.__start && <p className="chapter-download-error" role="alert">{correctionErrors.__start}</p>}
        </div>
      </div>
    );
  }

  // ── Results ──────────────────────────────────────────────────────────────
  if (mode === 'results') {
    return (
      <div className="practice-results">
        <StudentExerciseNav onLogout={async () => { await logout(); navigate('/login', { replace: true }); }} />
        <div className="results-header">
          <h1>Resultados</h1>
          <div className="results-score">
            <span className="score-number">{score}%</span>
            <span className="score-label">
              {Math.round((score! / 100) * questions.length)} de {questions.length} correctas
            </span>
          </div>
          {examSubmission && <p className="practice-guide-sub">
            {examSubmission.correctCount} correctas · {examSubmission.wrongCount} incorrectas · {examSubmission.omittedCount} omitidas
          </p>}
        </div>
        <div className="results-actions">
          <button className="btn-back" onClick={() => setMode('selector')}>Volver a capítulos</button>
        </div>
        <div className="results-review">
          {questions.map((q, i) => (
            <div key={q.id} className={`review-item ${getResult(q)}`}>
              <div className="review-num">{i + 1}</div>
              <div className="review-body">
                <p className="review-text" dangerouslySetInnerHTML={{ __html: renderLatex(q.text) }} />
                <QuestionImage question={q} />
                <div className="review-options">
                  {(() => {
                    const opts = normalizeOptions(q.options);
                    return (['A','B','C','D','E'] as const).map(key => {
                      if (!opts[key] && !q.optionImages?.[key]) return null;
                      const isSelected = answers[q.id] === key;
                      const isCorrect = isSelected && correctionResults[q.id]?.correct;
                      const isWrong = isSelected && correctionResults[q.id]?.correct === false;
                      return (
                        <div key={key} className={`review-opt ${isCorrect ? 'is-correct' : ''} ${isWrong ? 'is-wrong' : ''}`}>
                          <span className="review-letter">{key}</span>
                          <span dangerouslySetInnerHTML={{ __html: renderLatex(opts[key]) }} />
                          <OptionImage question={q} optionKey={key} />
                          {isCorrect && <span className="review-mark correct-mark">✓</span>}
                          {isWrong && <span className="review-mark wrong-mark">✗</span>}
                        </div>
                      );
                    });
                  })()}
                </div>
                {correctionResults[q.id]?.resolution && (
                  <div className="review-resolution">
                    <strong>Resolución:</strong>
                    <span dangerouslySetInnerHTML={{ __html: renderLatex(correctionResults[q.id].resolution ?? '') }} />
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ── Practice mode ────────────────────────────────────────────────────────
  const chapter = questions[0];
  const pageSize = getQuestionBlockSize(questions.length, chapter.level);
  const pageCount = Math.ceil(questions.length / pageSize);
  const visibleQuestions = paginateQuestions(questions, currentPage, pageSize);
  const correctedCount = Object.keys(corrected).length;
  const allCorrected = correctedCount === questions.length;

  return (
    <div className="practice-guide">
      <StudentExerciseNav onLogout={async () => { await logout(); navigate('/login', { replace: true }); }} />
      <div className="practice-guide-header">
        <div className="practice-guide-meta">
          <span className="practice-level">{chapter.level}</span>
          <span className="practice-chapter-id">{chapter.chapterId}</span>
        </div>
        <h1 className="practice-guide-title">{activeExam?.title ?? chapter.chapterTitle}</h1>
        <p className="practice-guide-sub">
          Bloque {currentPage + 1} de {pageCount} · {questions.length} preguntas · <span className="answered-count">{correctedCount} corregidas</span>
          {activeExam && remainingSeconds !== null && <> · <strong>{Math.floor(remainingSeconds / 60)}:{String(remainingSeconds % 60).padStart(2, '0')}</strong> restantes</>}
        </p>
      </div>

      <div className="practice-questions">
        {visibleQuestions.map((q, idx) => {
          const result = getResult(q);
          const isCorrected = Boolean(corrected[q.id]);
          const questionNumber = currentPage * pageSize + idx + 1;
          return (
            <article key={q.id} className={`practice-q ${isCorrected ? `submitted ${result}` : ''}`}>
              <div className="practice-q-row">
                <span className="practice-q-num">{toCircleNum(questionNumber)}</span>
                <p className="practice-q-text" dangerouslySetInnerHTML={{ __html: renderLatex(q.text) }} />
              </div>
              <QuestionImage question={q} />
              <div className="practice-options">
                {(() => {
                  const opts = normalizeOptions(q.options);
                  return (['A','B','C','D','E'] as const).map(key => {
                    if (!opts[key] && !q.optionImages?.[key]) return null;
                    const isSelected = answers[q.id] === key;
                    const isCorrect = isSelected && correctionResults[q.id]?.correct;
                    const isWrong = isSelected && correctionResults[q.id]?.correct === false;
                    let cls = 'practice-opt';
                    if (isCorrected && isCorrect) cls += ' opt-correct';
                    if (isCorrected && isWrong) cls += ' opt-wrong';
                    if (isSelected && !isCorrected) cls += ' opt-selected';
                    return (
                      <button
                        key={key}
                        className={cls}
                        onClick={() => handleSelect(q.id, key)}
                        disabled={isCorrected}
                      >
                        <span className="opt-letter">({key})</span>
                        <span className="opt-text" dangerouslySetInnerHTML={{ __html: renderLatex(opts[key]) }} />
                        <OptionImage question={q} optionKey={key} />
                        {isCorrected && isCorrect && <span className="opt-icon">✓</span>}
                        {isCorrected && isWrong && <span className="opt-icon">✗</span>}
                      </button>
                    );
                  });
                })()}
              </div>
              <div className="question-actions">
                {activeExam ? (
                  <p className="question-verdict">{answers[q.id] ? 'Respuesta guardada' : 'Selecciona una alternativa'}</p>
                ) : !isCorrected ? (
                  <button className="btn-correct-question" onClick={() => void handleCorrect(q.id)} disabled={!answers[q.id]}>
                    Corregir pregunta
                  </button>
                ) : (
                  <p className={`question-verdict question-verdict--${result}`}>
                    {result === 'correct' ? 'Respuesta correcta' : 'Respuesta incorrecta'}
                  </p>
                )}
                {correctionErrors[q.id] && <p className="chapter-download-error" role="alert">{correctionErrors[q.id]}</p>}
              </div>
              {isCorrected && correctionResults[q.id]?.resolution && (
                <div className="q-resolution">
                  <strong>Resolución:</strong>
                  <span dangerouslySetInnerHTML={{ __html: renderLatex(correctionResults[q.id].resolution ?? '') }} />
                </div>
              )}
            </article>
          );
        })}
      </div>

      <div className="practice-footer">
        {activeExam ? (
          <div className="block-navigation">
            <button className="btn-page" onClick={() => setCurrentPage(page => Math.max(0, page - 1))} disabled={currentPage === 0}>Anterior</button>
            <p className="footer-hint">Bloque {currentPage + 1} de {pageCount} · {Object.keys(answers).length}/{questions.length} respondidas</p>
            {currentPage < pageCount - 1
              ? <button className="btn-page" onClick={() => setCurrentPage(page => Math.min(pageCount - 1, page + 1))}>Siguiente</button>
              : <button className="btn-results" disabled={examSubmitting} onClick={() => void handleSubmitExam()}>{examSubmitting ? 'Entregando…' : 'Entregar ensayo'}</button>}
          </div>
        ) : !allCorrected ? (
          <div className="block-navigation">
            <button className="btn-page" onClick={() => setCurrentPage(page => Math.max(0, page - 1))} disabled={currentPage === 0}>Anterior</button>
            <p className="footer-hint">Bloque {currentPage + 1} de {pageCount} · {correctedCount}/{questions.length} corregidas</p>
            <button className="btn-page" onClick={() => setCurrentPage(page => Math.min(pageCount - 1, page + 1))} disabled={currentPage === pageCount - 1}>Siguiente</button>
          </div>
        ) : (
          <div className="footer-results">
            <div className="footer-score">
              <span className="footer-pct">{score}%</span>
              <span>correctas</span>
            </div>
            <button className="btn-results" onClick={() => setMode('results')}>Revisión detallada</button>
          </div>
        )}
        {correctionErrors.__exam && <p className="chapter-download-error" role="alert">{correctionErrors.__exam}</p>}
        <button className="btn-abandon" onClick={() => examId ? window.history.back() : setMode('selector')}>{activeExam ? 'Salir del ensayo' : 'Abandonar'}</button>
      </div>
    </div>
  );
}

function StudentExerciseNav({ onLogout }: { onLogout: () => Promise<void> }) {
  return <nav className="student-exercise-nav" aria-label="Navegación del alumno">
    <Link to="/student">← Volver al panel</Link>
    <button type="button" onClick={() => void onLogout()}>Cerrar sesión</button>
  </nav>;
}

function ChapterRow({ chapter, answered, locked, onStart }: { chapter: Chapter; answered: number; locked: boolean; onStart: (count: number) => void }) {
  const [count, setCount] = useState(() => getDefaultPracticeQuestionCount(chapter.questionsCount));
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const unavailable = chapter.status === 'pending' || chapter.status === 'next';
  const disabled = locked || unavailable;
  async function handleDownload() {
    setDownloading(true);
    setDownloadError('');
    try {
      await downloadGuidePdf(chapter.id);
    } catch (error) {
      setDownloadError(error instanceof Error ? error.message : 'No fue posible descargar la guía.');
    } finally {
      setDownloading(false);
    }
  }
  return (
    <div className={`chapter-row ${disabled ? 'chapter-row--locked' : ''}`}>
      <div className="chapter-row-info">
        <span className="chapter-row-id">{chapter.id}</span>
        <span className="chapter-row-title">{chapter.title}</span>
        <span className="chapter-row-topics">{chapter.topics.slice(0, 3).join(' · ')}</span>
        <span className="chapter-row-progress">{Math.min(answered, chapter.questionsCount)}/{chapter.questionsCount} resueltas</span>
      </div>
      <div className="chapter-row-actions">
        <label>
          <select value={count} onChange={e => setCount(Number(e.target.value))} disabled={disabled}>
            {[5, 10, 15, 20, 30, 40, 50, 60].filter(n => n <= chapter.questionsCount).map(n => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </label>
        <button className="btn-practice" onClick={() => onStart(count)} disabled={disabled}>{unavailable ? 'Próximamente' : locked ? 'Bloqueada' : 'Practicar'}</button>
        <button className="btn-download-guide" onClick={() => void handleDownload()} disabled={disabled || downloading}>
          {downloading ? 'Preparando…' : 'Descargar PDF'}
        </button>
      </div>
      {downloadError && <p className="chapter-download-error" role="alert">{downloadError}</p>}
    </div>
  );
}

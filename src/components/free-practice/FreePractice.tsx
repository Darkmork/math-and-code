import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { renderLatex } from '../../utils/latex';
import type { DailyFreePractice, FreePracticeKey, FreePracticeState } from '../../models/free-practice.model';
import { checkFreePracticeAnswer, getDailyFreePractice } from '../../services/free-practice';
import { createPracticeState, freePracticeReducer, restorePracticeState } from './free-practice-logic';
import './free-practice.css';

const PROGRESS_KEY = 'paesjg-free-practice-progress';
const optionKeys: FreePracticeKey[] = ['A', 'B', 'C', 'D'];

export default function FreePractice() {
  const [practice, setPractice] = useState<DailyFreePractice | null>(null);
  const [state, setState] = useState<FreePracticeState>(() => createPracticeState(''));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    getDailyFreePractice(controller.signal)
      .then((daily) => {
        setPractice(daily);
        setState(restorePracticeState(localStorage.getItem(PROGRESS_KEY), daily.date));
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'No pudimos cargar la práctica de hoy.');
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (state.date) localStorage.setItem(PROGRESS_KEY, JSON.stringify(state));
  }, [state]);

  function select(questionId: string, selectedKey: FreePracticeKey) {
    setState((current) => freePracticeReducer(current, { type: 'select', questionId, selectedKey }));
  }

  async function correct(questionId: string, attemptToken: string) {
    const answer = state.answers[questionId];
    if (!answer || answer.status === 'submitting' || answer.status === 'correct' || answer.status === 'incorrect') return;
    setState((current) => freePracticeReducer(current, { type: 'submit', questionId }));
    try {
      const result = await checkFreePracticeAnswer(questionId, answer.selectedKey, attemptToken);
      setState((current) => freePracticeReducer(current, { type: 'result', questionId, correct: result.correct }));
    } catch {
      setState((current) => freePracticeReducer(current, { type: 'error', questionId }));
    }
  }

  const completed = Object.values(state.answers).filter((answer) => answer.status === 'correct' || answer.status === 'incorrect').length;

  return (
    <main className="free-practice-page">
      <header className="free-practice-header">
        <Link to="/" className="free-practice-brand" aria-label="Volver al inicio">
          <span className="free-practice-brand-mark">JG</span>
          <span>PAES · Matemática</span>
        </Link>
        <Link to="/login" className="free-practice-login">Ya soy alumno</Link>
      </header>

      <section className="free-practice-intro">
        <div>
          <span className="free-practice-eyebrow">Muestra diaria · Sin cuenta</span>
          <h1>Cinco ejercicios para entrenar hoy</h1>
          <p>Practica con 3 ejercicios M1 y 2 M2. Corrige cada uno y descubre si vas por buen camino, sin revelar la respuesta.</p>
        </div>
        <div className="free-practice-progress" aria-label={`${completed} de 5 ejercicios corregidos`}>
          <strong>{completed}/5</strong>
          <span>corregidos hoy</span>
        </div>
      </section>

      {loading && <div className="free-practice-message" role="status">Preparando los ejercicios de hoy…</div>}
      {!loading && error && (
        <div className="free-practice-message free-practice-message-error" role="alert">
          <strong>No pudimos cargar la muestra.</strong>
          <span>{error}</span>
          <button type="button" onClick={() => window.location.reload()}>Intentar nuevamente</button>
        </div>
      )}

      {practice && (
        <section className="free-question-list" aria-label="Ejercicios gratuitos de hoy">
          {practice.questions.map((question, index) => {
            const answer = state.answers[question.id];
            const locked = answer?.status === 'submitting' || answer?.status === 'correct' || answer?.status === 'incorrect';
            return (
              <article className="free-question-card" key={question.id} onContextMenu={(event) => event.preventDefault()}>
                <div className="free-question-topline">
                  <span className={`free-question-exam free-question-exam-${question.exam.toLowerCase()}`}>{question.exam}</span>
                  <span>{question.axis}</span>
                  <span className="free-question-count">{String(index + 1).padStart(2, '0')} / 05</span>
                </div>
                <div className="free-question-copy" dangerouslySetInnerHTML={{ __html: renderLatex(question.text) }} />
                {question.imageUrl && (
                  <img
                    className="free-question-image"
                    src={question.imageUrl}
                    alt={`Gráfico del ejercicio ${index + 1}`}
                    width={question.imageWidth ?? undefined}
                    draggable={false}
                  />
                )}
                <fieldset className="free-question-options" disabled={Boolean(locked)}>
                  <legend className="sr-only">Selecciona una alternativa para el ejercicio {index + 1}</legend>
                  {optionKeys.map((key) => (
                    <label className={`free-question-option ${answer?.selectedKey === key ? 'is-selected' : ''}`} key={key}>
                      <input
                        type="radio"
                        name={question.id}
                        value={key}
                        checked={answer?.selectedKey === key}
                        onChange={() => select(question.id, key)}
                      />
                      <span className="free-question-key">{key}</span>
                      <span dangerouslySetInnerHTML={{ __html: renderLatex(question.options[key]) }} />
                    </label>
                  ))}
                </fieldset>
                <div className="free-question-actions">
                  <button
                    type="button"
                    className="free-question-check"
                    disabled={!answer || Boolean(locked)}
                    onClick={() => void correct(question.id, question.attemptToken)}
                  >
                    {answer?.status === 'submitting' ? 'Corrigiendo…' : 'Corregir ejercicio'}
                  </button>
                  {answer?.status === 'correct' && <p className="free-question-feedback is-correct" role="status">Correcto</p>}
                  {answer?.status === 'incorrect' && <p className="free-question-feedback is-incorrect" role="status">Incorrecto</p>}
                  {answer?.status === 'error' && <p className="free-question-feedback is-error" role="alert">No pudimos corregir. Intenta otra vez.</p>}
                </div>
                <span className="free-question-watermark" aria-hidden="true">Muestra PAESJG</span>
              </article>
            );
          })}
        </section>
      )}

      {practice && (
        <section className="free-practice-conversion">
          <span className="free-practice-eyebrow">¿Quieres practicar sin límites?</span>
          <h2>Tu preparación completa vive dentro del aula.</h2>
          <p>Accede a las 21 guías M1, 1.260 ejercicios y seguimiento de avance. Las cuentas son habilitadas personalmente por el profesor.</p>
          <div>
            <a className="btn btn-primary" href="https://wa.me/56983620169" target="_blank" rel="noreferrer">Consultar acceso</a>
            <Link className="btn btn-ghost" to="/login">Ingresar al aula</Link>
          </div>
        </section>
      )}
    </main>
  );
}

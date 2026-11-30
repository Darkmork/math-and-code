import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BrandLogo } from '../BrandLogo';
import { renderLatex } from '../../utils/latex';
import type { ChallengeLevel, DailyChallengeData, RankingEntry } from '../../models/daily-challenge.model';
import { answerDailyChallenge, loadDailyChallenge, loadRanking, saveRankingAlias } from '../../services/daily-challenge';
import { trackEvent } from '../../services/analytics';
import './daily-challenge.css';

type Screen = 'intro' | 'loading' | 'game' | 'result';
type LocalStats = { daysPlayed: number; bestScore: number; currentStreak: number; totalCorrect: number; lastDate: string };

const STATS_KEY = 'profesor-gangale-daily-stats';
const emptyStats: LocalStats = { daysPlayed: 0, bestScore: 0, currentStreak: 0, totalCorrect: 0, lastDate: '' };

function readStats(): LocalStats {
  try { return { ...emptyStats, ...JSON.parse(localStorage.getItem(STATS_KEY) ?? '{}') as Partial<LocalStats> }; }
  catch { return emptyStats; }
}

export default function DailyChallenge() {
  const [screen, setScreen] = useState<Screen>('intro');
  const [level, setLevel] = useState<ChallengeLevel>('M1');
  const [challenge, setChallenge] = useState<DailyChallengeData | null>(null);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<boolean[]>([]);
  const [selected, setSelected] = useState('');
  const [feedback, setFeedback] = useState<boolean | null>(null);
  const [seconds, setSeconds] = useState(90);
  const [ranking, setRanking] = useState<RankingEntry[]>([]);
  const [alias, setAlias] = useState(localStorage.getItem('profesor-gangale-alias') ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState<LocalStats>(readStats);

  const score = answers.filter(Boolean).length;
  const question = challenge?.questions[index];
  const optionKeys = useMemo(() => question ? Object.keys(question.options).sort() : [], [question]);

  useEffect(() => {
    if (screen !== 'game' || feedback !== null) return;
    const timer = window.setInterval(() => setSeconds(value => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [screen, feedback, index]);

  useEffect(() => {
    if (screen !== 'result' || !challenge || answers.length !== 5) return;
    const completionKey = `${challenge.date}-${challenge.level}`;
    const recorded = JSON.parse(localStorage.getItem('profesor-gangale-recorded-days') ?? '[]') as string[];
    if (recorded.includes(completionKey)) return;
    const previous = readStats();
    const yesterday = new Date(`${challenge.date}T12:00:00`);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayKey = yesterday.toISOString().slice(0, 10);
    const updated = {
      daysPlayed: previous.daysPlayed + 1,
      bestScore: Math.max(previous.bestScore, score),
      currentStreak: previous.lastDate === yesterdayKey ? previous.currentStreak + 1 : 1,
      totalCorrect: previous.totalCorrect + score,
      lastDate: challenge.date,
    };
    localStorage.setItem(STATS_KEY, JSON.stringify(updated));
    localStorage.setItem('profesor-gangale-recorded-days', JSON.stringify([...recorded, completionKey].slice(-120)));
    setStats(updated);
    void trackEvent('reto_completado', { nivel: challenge.level, aciertos: score });
  }, [screen, challenge, answers, score]);

  async function start(chosenLevel = level) {
    setLevel(chosenLevel); setScreen('loading'); setError('');
    try {
      const data = await loadDailyChallenge(chosenLevel);
      setChallenge(data);
      setAnswers(data.responses.map(item => item.correct));
      setIndex(Math.min(data.currentIndex, 4));
      if (data.completed) {
        setScreen('result');
        setRanking((await loadRanking(chosenLevel)).ranking);
      } else {
        setScreen('game');
        void trackEvent('reto_iniciado', { nivel: chosenLevel });
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No pudimos abrir el reto.');
      setScreen('intro');
    }
  }

  async function submit() {
    if (!challenge || !question || !selected || busy) return;
    setBusy(true); setError('');
    try {
      const result = await answerDailyChallenge(challenge.attemptId, question.id, selected);
      setFeedback(result.correct);
      setAnswers(current => [...current, result.correct]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No pudimos guardar tu respuesta.');
    } finally { setBusy(false); }
  }

  async function next() {
    if (!challenge) return;
    if (index === 4) {
      setScreen('result');
      setRanking((await loadRanking(level)).ranking);
      return;
    }
    setIndex(value => value + 1); setSelected(''); setFeedback(null); setSeconds(90); setError('');
  }

  async function publishAlias(event: React.FormEvent) {
    event.preventDefault();
    if (!challenge || !alias.trim()) return;
    setBusy(true);
    try {
      localStorage.setItem('profesor-gangale-alias', alias.trim());
      setRanking((await saveRankingAlias(level, challenge.attemptId, alias)).ranking);
      void trackEvent('ranking_publicado', { nivel: level });
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'No pudimos guardar tu nombre.'); }
    finally { setBusy(false); }
  }

  return (
    <main className="daily-game">
      <header className="daily-nav">
        <Link to="/" className="daily-logo" aria-label="Profesor Gangale, volver al inicio"><BrandLogo tone="light" /></Link>
        <div><span className="live-dot" /> Reto diario</div>
        <Link to="/login">Ingresar al aula</Link>
      </header>

      {screen === 'intro' && <>
        <section className="daily-intro">
          <div className="chalk-note">Cinco minutos pueden cambiar tu día.</div>
          <span className="daily-kicker">Desafío PAES · cambia cada día</span>
          <h1>El Reto de los <em>5</em></h1>
          <p>Cinco preguntas nuevas, el mismo reto para todos. Juega gratis, mide tu resultado y vuelve mañana por una combinación diferente.</p>
          <div className="level-picker" aria-label="Elige tu prueba">
            <button type="button" className={level === 'M1' ? 'is-active' : ''} onClick={() => setLevel('M1')}><b>M1</b><span>Competencia Matemática 1</span></button>
            <button type="button" className={level === 'M2' ? 'is-active' : ''} onClick={() => setLevel('M2')}><b>M2</b><span>Competencia Matemática 2</span></button>
          </div>
          <button type="button" className="start-challenge" onClick={() => void start()}>Jugar el reto de hoy <span>→</span></button>
          <div className="daily-rules"><span><b>5</b> preguntas</span><span><b>90</b> segundos por pregunta</span><span><b>0</b> cuentas necesarias</span></div>
          {error && <p className="daily-error" role="alert">{error}</p>}
        </section>

        <section className="daily-overview" aria-label="Tu actividad y funcionamiento del reto">
          <div className="daily-stats">
            <article><strong>{stats.currentStreak}</strong><span>racha actual</span></article>
            <article><strong>{stats.bestScore}/5</strong><span>mejor resultado</span></article>
            <article><strong>{stats.daysPlayed}</strong><span>días jugados</span></article>
            <article><strong>{stats.totalCorrect}</strong><span>aciertos totales</span></article>
          </div>
          <div className="daily-information">
            <article className="how-it-works">
              <h2>Cómo funciona</h2>
              <ol>
                <li><b>Elige M1 o M2.</b> Cada prueba tiene su propio reto diario.</li>
                <li><b>Responde cinco preguntas.</b> El cronómetro te ayuda a entrenar ritmo, pero no te elimina.</li>
                <li><b>Recibe corrección inmediata.</b> Sabrás si acertaste sin revelar la clave.</li>
                <li><b>El ranking es opcional.</b> Solo necesitas un alias si quieres participar.</li>
              </ol>
            </article>
            <article className="daily-syllabus">
              <h2>Un recorrido por la PAES</h2>
              <ul>
                <li><b>Números</b><span>Racionales · porcentajes · potencias</span></li>
                <li><b>Álgebra y funciones</b><span>Ecuaciones · sistemas · modelos</span></li>
                <li><b>Geometría</b><span>Áreas · cuerpos · transformaciones</span></li>
                <li><b>Probabilidad y estadística</b><span>Datos · medidas · azar</span></li>
              </ul>
            </article>
          </div>
          <p className="daily-privacy-note"><b>Tu progreso queda en este dispositivo.</b> No pedimos nombre ni correo para jugar.</p>
        </section>
      </>}

      {screen === 'loading' && <section className="daily-loading"><span>Preparando tu desafío…</span></section>}

      {screen === 'game' && challenge && question && <section className="challenge-board">
        <div className="challenge-hud">
          <div className="challenge-progress" aria-label={`Pregunta ${index + 1} de 5`}>
            {Array.from({ length: 5 }, (_, item) => <i key={item} className={item < index ? 'is-done' : item === index ? 'is-current' : ''}>{item + 1}</i>)}
          </div>
          <div className={`challenge-clock ${seconds <= 10 ? 'is-urgent' : ''}`}><span>Tiempo</span><strong>{seconds}</strong><small>seg</small></div>
        </div>
        <article className="challenge-card">
          <div className="question-meta"><span>{level}</span><span>{question.axis}</span><span className={`difficulty-tag difficulty-${question.difficulty}`}>{question.difficulty === 'easy' ? 'Accesible' : question.difficulty === 'medium' ? 'Intermedia' : 'Desafío'}</span><b>{index + 1} / 5</b></div>
          <div className="question-text" dangerouslySetInnerHTML={{ __html: renderLatex(question.text) }} />
          {question.imageUrls.map((url, imageIndex) => <img key={url} src={url} alt={`Figura ${imageIndex + 1} de la pregunta`} draggable={false} />)}
          <div className="challenge-options">
            {optionKeys.map(key => <button key={key} disabled={feedback !== null} className={selected === key ? 'is-selected' : ''} onClick={() => setSelected(key)}>
              <b>{key}</b><span dangerouslySetInnerHTML={{ __html: renderLatex(question.options[key]) }} />
            </button>)}
          </div>
          {feedback === null ? <button className="answer-button" disabled={!selected || busy} onClick={() => void submit()}>{busy ? 'Guardando…' : 'Confirmar respuesta'}</button> :
            <div className={`answer-feedback ${feedback ? 'is-correct' : 'is-wrong'}`} role="status">
              <div><b>{feedback ? '¡Correcto!' : 'Esta vez no.'}</b><span>{feedback ? 'Buen razonamiento. Sigue así.' : 'La respuesta queda protegida. Mañana tendrás otro reto.'}</span></div>
              <button onClick={() => void next()}>{index === 4 ? 'Ver resultado' : 'Siguiente'} →</button>
            </div>}
          {error && <p className="daily-error" role="alert">{error}</p>}
        </article>
      </section>}

      {screen === 'result' && <section className="daily-result">
        <span className="daily-kicker">Reto completado</span>
        <div className="result-score"><strong>{score}</strong><span>/ 5</span></div>
        <h1>{score === 5 ? 'Impecable.' : score >= 3 ? 'Buen entrenamiento.' : 'Cada intento construye.'}</h1>
        <p>Vuelve mañana para una combinación nueva. Si quieres una ruta completa, las guías del aula construyen el aprendizaje paso a paso.</p>
        <div className="result-grid" aria-label="Resultado de las cinco preguntas">{answers.map((correct, item) => <i key={item} className={correct ? 'is-correct' : 'is-wrong'}>{correct ? '✓' : '×'}</i>)}</div>
        <div className="ranking-invitation"><b>¿Quieres aparecer en el ranking?</b><span>Es opcional. Usa un alias; no solicitamos tu nombre real, correo ni una cuenta.</span></div>
        <form className="alias-form" onSubmit={publishAlias}><label>Alias para la tabla<input maxLength={24} value={alias} onChange={event => setAlias(event.target.value)} placeholder="Ej. ValeM1" /></label><button disabled={!alias.trim() || busy}>Entrar al ranking</button></form>
        <div className="ranking-card"><h2>Clasificación de hoy · {level}</h2>{ranking.length ? <ol>{ranking.map(item => <li key={`${item.rank}-${item.alias}`}><b>{item.rank}</b><span>{item.alias}</span><strong>{item.correctCount}/5</strong><small>{Math.round(item.totalTimeMs / 1000)} s</small></li>)}</ol> : <p>Sé el primero en aparecer hoy.</p>}</div>
        <div className="result-actions"><Link to="/">Volver al inicio</Link><Link to="/login">Conocer el plan completo →</Link></div>
        {error && <p className="daily-error" role="alert">{error}</p>}
      </section>}
    </main>
  );
}

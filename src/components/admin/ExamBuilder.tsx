import { useEffect, useState } from 'react';
import {
  createExamDraft,
  getExamInventory,
  publishExamDraft,
  type ExamDraftResult,
  type ExamInventoryResult,
  type ExamReuseMode,
} from '../../services/exam-builder';
import { canGenerateCompleteExam, difficultyCounts, distributeTotal, getExamLevelDefaults, type DifficultyProfile } from './exam-builder-logic';

const AXES = ['numeros', 'algebra', 'geometria', 'probabilidad'];
const AXIS_LABELS: Record<string, string> = {
  numeros: 'Números', algebra: 'Álgebra y funciones', geometria: 'Geometría', probabilidad: 'Probabilidad y estadística',
};

export default function ExamBuilder() {
  const [title, setTitle] = useState('Ensayo M1');
  const [level, setLevel] = useState<'M1' | 'M2'>('M1');
  const [examType, setExamType] = useState<'full' | 'thematic' | 'axis' | 'diagnostic' | 'custom'>('full');
  const [total, setTotal] = useState(65);
  const [duration, setDuration] = useState(98);
  const [profile, setProfile] = useState<DifficultyProfile>('standard');
  const [reuseMode, setReuseMode] = useState<ExamReuseMode>('new_only');
  const [targetNewPercent, setTargetNewPercent] = useState(80);
  const [axisCounts, setAxisCounts] = useState(() => distributeTotal(65, AXES));
  const [draft, setDraft] = useState<ExamDraftResult | null>(null);
  const [publishedExamId, setPublishedExamId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [inventory, setInventory] = useState<ExamInventoryResult | null>(null);

  useEffect(() => {
    let active = true;
    void getExamInventory().then(result => { if (active) setInventory(result); }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  const difficulty = difficultyCounts(total, profile);
  const axisTotal = Object.values(axisCounts).reduce((sum, value) => sum + value, 0);
  const completeExamAvailable = inventory
    ? canGenerateCompleteExam(level, inventory[level].total)
    : false;

  function updateTotal(nextTotal: number) {
    setTotal(nextTotal);
    setAxisCounts(distributeTotal(nextTotal, AXES));
    setDraft(null);
  }

  async function generate() {
    setError('');
    setPublishedExamId('');
    if (examType === 'full' && !completeExamAvailable) {
      const available = inventory?.[level].total ?? 0;
      const required = getExamLevelDefaults(level).total;
      setError(`El banco ${level} tiene ${available} preguntas originales y un ensayo completo requiere ${required}. Crea nuevas preguntas o elige un ensayo personalizado más breve.`);
      return;
    }
    if (axisTotal !== total) {
      setError(`La distribución por eje suma ${axisTotal}; debe sumar ${total}.`);
      return;
    }
    setSubmitting(true);
    try {
      setDraft(await createExamDraft({
        title, level, examType, totalQuestions: total, durationMinutes: duration,
        axisCounts, difficultyCounts: difficulty,
        reuseMode, targetNewPercent: reuseMode === 'mixed' ? targetNewPercent : undefined,
        cooldownDays: 0,
      }));
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : 'No fue posible generar el ensayo.');
    } finally {
      setSubmitting(false);
    }
  }

  async function publish() {
    if (!draft) return;
    setSubmitting(true);
    setError('');
    try {
      const result = await publishExamDraft(draft.draftId);
      setPublishedExamId(result.examId);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : 'No fue posible publicar el ensayo.');
    } finally {
      setSubmitting(false);
    }
  }

  return <div className="exam-builder">
    <header className="exam-builder__heading">
      <div><span>Motor editorial</span><h2>Crear ensayo</h2></div>
      <p>Define cobertura, dificultad y reutilización. Primero se genera un borrador revisable.</p>
    </header>

    {inventory && <section className="exam-builder__inventory" aria-label="Inventario del banco de ensayos">
      <article><strong>{inventory.overall.total}</strong><span>preguntas originales</span></article>
      <article><strong>{inventory.M1.total}</strong><span>disponibles M1</span></article>
      <article className={inventory.M2.total < 55 ? 'exam-builder__inventory-warning' : ''}>
        <strong>{inventory.M2.total}</strong><span>disponibles M2 · meta mínima 55</span>
      </article>
      <article><strong>{inventory.guideQuestionsExcluded}</strong><span>ejercicios de guías excluidos</span></article>
      <p>{inventory.blockedOfficialDemre} preguntas oficiales DEMRE permanecen bloqueadas hasta contar con permiso.</p>
    </section>}

    <section className="exam-builder__grid">
      <label>Nombre<input value={title} onChange={event => { setTitle(event.target.value); setDraft(null); }} /></label>
      <label>Prueba<select value={level} onChange={event => {
        const next = event.target.value as 'M1' | 'M2';
        const defaults = getExamLevelDefaults(next);
        setLevel(next); setTotal(defaults.total); setDuration(defaults.durationMinutes);
        setAxisCounts(distributeTotal(defaults.total, AXES)); setDraft(null);
      }}><option>M1</option><option>M2</option></select></label>
      <label>Tipo<select value={examType} onChange={event => { setExamType(event.target.value as typeof examType); setDraft(null); }}>
        <option value="full">Completo</option><option value="thematic">Temático</option>
        <option value="axis">Por eje</option><option value="diagnostic">Diagnóstico</option><option value="custom">Personalizado</option>
      </select></label>
      <label>Cantidad<input type="number" min="5" max="100" value={total} onChange={event => updateTotal(Number(event.target.value))} /></label>
      <label>Duración (min)<input type="number" min="5" max="300" value={duration} onChange={event => { setDuration(Number(event.target.value)); setDraft(null); }} /></label>
      <label>Perfil de dificultad<select value={profile} onChange={event => { setProfile(event.target.value as DifficultyProfile); setDraft(null); }}>
        <option value="leveling">Nivelación · 50/40/10</option>
        <option value="standard">Estándar · 30/50/20</option>
        <option value="advanced">Avanzado · 10/40/50</option>
      </select></label>
    </section>

    <section className="exam-builder__section">
      <div className="exam-builder__section-title"><h3>Distribución por eje</h3><span>{axisTotal}/{total}</span></div>
      <div className="exam-builder__axis-grid">{AXES.map(axis => <label key={axis}>{AXIS_LABELS[axis]}
        <input type="number" min="0" max={total} value={axisCounts[axis] ?? 0} onChange={event => {
          setAxisCounts(previous => ({ ...previous, [axis]: Number(event.target.value) })); setDraft(null);
        }} />
      </label>)}</div>
    </section>

    <section className="exam-builder__section">
      <div className="exam-builder__section-title"><h3>Dificultad</h3><span>{difficulty.easy + difficulty.intermediate + difficulty.hard}/{total}</span></div>
      <div className="exam-builder__difficulty">
        <article><strong>{difficulty.easy}</strong><span>Fáciles</span></article>
        <article><strong>{difficulty.intermediate}</strong><span>Intermedias</span></article>
        <article><strong>{difficulty.hard}</strong><span>Difíciles</span></article>
      </div>
    </section>

    <section className="exam-builder__section">
      <h3>Preguntas nuevas y repetidas</h3>
      <div className="exam-builder__reuse">
        <label><input type="radio" checked={reuseMode === 'new_only'} onChange={() => { setReuseMode('new_only'); setDraft(null); }} /> Solo nuevas</label>
        <label><input type="radio" checked={reuseMode === 'mixed'} onChange={() => { setReuseMode('mixed'); setDraft(null); }} /> Mezcla controlada</label>
        <label><input type="radio" checked={reuseMode === 'allow_repeat'} onChange={() => { setReuseMode('allow_repeat'); setDraft(null); }} /> Permitir repetidas</label>
      </div>
      {reuseMode === 'mixed' && <label className="exam-builder__range">Porcentaje nuevo: <strong>{targetNewPercent}%</strong>
        <input type="range" min="0" max="100" step="5" value={targetNewPercent} onChange={event => { setTargetNewPercent(Number(event.target.value)); setDraft(null); }} />
      </label>}
    </section>

    <p className="exam-builder__bank-note">
      Este generador utiliza exclusivamente el banco independiente de ensayos. Las preguntas de las guías de clases no participan en la selección.
    </p>

    {examType === 'full' && inventory && !completeExamAvailable && <p className="exam-builder__message exam-builder__message--error" role="alert">
      Ensayo completo {level} bloqueado: hay {inventory[level].total} preguntas originales y se necesitan al menos {getExamLevelDefaults(level).total}.
      Puedes crear un ensayo personalizado más breve mientras ampliamos el banco.
    </p>}

    {error && <p className="exam-builder__message exam-builder__message--error" role="alert">{error}</p>}
    <button className="exam-builder__primary" type="button" disabled={submitting || (examType === 'full' && !completeExamAvailable)} onClick={() => void generate()}>
      {submitting ? 'Procesando…' : 'Generar borrador'}
    </button>

    {draft && <section className="exam-builder__draft">
      <div><span>Borrador listo</span><h3>{draft.title}</h3><p>{draft.composition.questionIds.length} preguntas · {draft.composition.newQuestionCount} nuevas · {draft.composition.repeatedQuestionCount} repetidas</p></div>
      <div className="exam-builder__difficulty">
        <article><strong>{draft.composition.newPercent}%</strong><span>Novedad</span></article>
        <article><strong>{draft.composition.byDifficulty.easy}</strong><span>Fáciles</span></article>
        <article><strong>{draft.composition.byDifficulty.intermediate}</strong><span>Intermedias</span></article>
        <article><strong>{draft.composition.byDifficulty.hard}</strong><span>Difíciles</span></article>
      </div>
      <details><summary>Revisar preguntas seleccionadas</summary><ol>{draft.questions.map(question => <li key={question.id}><b>{question.id}</b> · {question.topic} · {question.difficulty}</li>)}</ol></details>
      <button className="exam-builder__publish" type="button" disabled={submitting || Boolean(publishedExamId)} onClick={() => void publish()}>
        {publishedExamId ? 'Ensayo publicado' : 'Aprobar y publicar'}
      </button>
      {publishedExamId && <p className="exam-builder__message">Publicado correctamente · ID {publishedExamId}</p>}
    </section>}
  </div>;
}

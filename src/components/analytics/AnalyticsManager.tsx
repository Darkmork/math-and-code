import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { getAnalyticsConsent, saveAnalyticsConsent, trackPageView, type AnalyticsConsent } from '../../services/analytics';
import './analytics-manager.css';

export default function AnalyticsManager() {
  const location = useLocation();
  const [consent, setConsent] = useState<AnalyticsConsent>(getAnalyticsConsent);

  useEffect(() => {
    if (consent === 'accepted') void trackPageView(`${location.pathname}${location.search}`, document.title);
  }, [consent, location.pathname, location.search]);

  function decide(value: Exclude<AnalyticsConsent, null>) {
    saveAnalyticsConsent(value);
    setConsent(value);
  }

  if (consent !== null) return null;
  return <aside className="analytics-consent" aria-label="Preferencias de estadísticas">
    <div><strong>Estadísticas para mejorar la experiencia</strong><p>Podemos medir visitas y uso de forma agregada. No pedimos nombre ni correo y no utilizamos estas métricas para publicidad.</p></div>
    <div className="analytics-consent__actions"><button type="button" onClick={() => decide('declined')}>Ahora no</button><button type="button" onClick={() => decide('accepted')}>Permitir estadísticas</button></div>
  </aside>;
}

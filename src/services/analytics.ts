import { initializeAnalytics, isSupported, logEvent, type Analytics } from 'firebase/analytics';
import { app } from './firebase';

export type AnalyticsConsent = 'accepted' | 'declined' | null;
export const ANALYTICS_CONSENT_KEY = 'profesor-gangale-analytics-consent';
let analyticsPromise: Promise<Analytics | null> | null = null;
const METRICS_SESSION_KEY = 'profesor-gangale-metrics-session';

function metricsSession() {
  const saved = localStorage.getItem(METRICS_SESSION_KEY);
  if (saved) return saved;
  const value = crypto.randomUUID().replaceAll('-', '');
  localStorage.setItem(METRICS_SESSION_KEY, value);
  return value;
}

export function getAnalyticsConsent(): AnalyticsConsent {
  const value = localStorage.getItem(ANALYTICS_CONSENT_KEY);
  return value === 'accepted' || value === 'declined' ? value : null;
}

export function saveAnalyticsConsent(value: Exclude<AnalyticsConsent, null>) {
  localStorage.setItem(ANALYTICS_CONSENT_KEY, value);
}

async function analyticsInstance(): Promise<Analytics | null> {
  if (getAnalyticsConsent() !== 'accepted') return null;
  analyticsPromise ??= isSupported().then(supported => supported
    ? initializeAnalytics(app, { config: { send_page_view: false, allow_google_signals: false } })
    : null).catch(() => null);
  return analyticsPromise;
}

export async function trackEvent(name: string, parameters: Record<string, string | number | boolean> = {}) {
  if (getAnalyticsConsent() !== 'accepted') return;
  const analytics = await analyticsInstance();
  if (analytics) logEvent(analytics, name, parameters);
  void fetch('/api/metrics', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Site-Metrics-Session': metricsSession() },
    body: JSON.stringify({ event: name }),
    keepalive: true,
  }).catch(() => undefined);
}

export function trackPageView(path: string, title: string) {
  return trackEvent('page_view', { page_path: path, page_title: title, page_location: window.location.href });
}

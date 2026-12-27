interface ClientErrorPayload {
  source: string;
  level?: 'error' | 'warning';
  message: string;
  stack?: string;
  route?: string;
}

const MAX_REPORTS_PER_MINUTE = 5;
const DEDUP_WINDOW_MS = 30_000;

let recentReportTimestamps: number[] = [];
const recentKeys = new Map<string, number>();
let installed = false;

export function reportClientError(payload: ClientErrorPayload): void {
  if (typeof window === 'undefined') return;

  const message = (payload.message || '').trim().slice(0, 500);
  if (!message) return;

  const now = Date.now();
  recentReportTimestamps = recentReportTimestamps.filter((ts) => now - ts < 60_000);
  if (recentReportTimestamps.length >= MAX_REPORTS_PER_MINUTE) {
    return;
  }

  const route = payload.route || `${window.location.pathname}${window.location.search}`;
  const dedupKey = `${payload.source}::${route}::${message}`;
  const lastSeen = recentKeys.get(dedupKey);
  if (lastSeen && now - lastSeen < DEDUP_WINDOW_MS) {
    return;
  }

  recentKeys.set(dedupKey, now);
  recentReportTimestamps.push(now);

  const body = JSON.stringify({
    source: payload.source,
    level: payload.level || 'error',
    message,
    stack: payload.stack ? payload.stack.slice(0, 3000) : undefined,
    route: route.slice(0, 300),
    userAgent: navigator.userAgent.slice(0, 300),
  });

  try {
    void fetch('/api/ops?action=error-report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Telemetry must never crash the storefront
  }
}

export function installGlobalErrorMonitor(): void {
  if (typeof window === 'undefined' || installed) return;
  installed = true;

  window.addEventListener('error', (event) => {
    const err = event.error instanceof Error ? event.error : null;
    const message = err?.message || event.message || 'Unhandled window error';
    // Ignore benign browser resize observer warnings
    if (/ResizeObserver loop/i.test(message)) return;
    reportClientError({
      source: 'window.error',
      level: 'error',
      message,
      stack: err?.stack,
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const message =
      reason instanceof Error
        ? reason.message
        : typeof reason === 'string'
          ? reason
          : 'Unhandled promise rejection';
    if (!message || /AbortError/i.test(message)) return;
    reportClientError({
      source: 'window.unhandledrejection',
      level: 'error',
      message,
      stack: reason instanceof Error ? reason.stack : undefined,
    });
  });
}

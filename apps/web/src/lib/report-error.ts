'use client';
import { api } from './api/client';

/**
 * FR-189 web error capture: batch and flush to POST /v1/client-errors (the earlier app
 * `logServerAction` rule — never throws). Signed-out users are skipped by the BFF.
 */
const queue: Parameters<typeof api.monitoring.reportClientErrors>[0] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

export function reportClientError(e: unknown, context: Record<string, unknown> = {}) {
  try {
    const err = e instanceof Error ? e : new Error(String(e));
    queue.push({
      message: err.message.slice(0, 500),
      stack: err.stack?.slice(0, 4000),
      platform: 'web',
      appVersion: 'web',
      at: new Date().toISOString(),
      context: {
        ...context,
        path: typeof window !== 'undefined' ? window.location.pathname : undefined,
      },
    });
    if (queue.length > 20) queue.splice(0, queue.length - 20);
    if (!timer)
      timer = setTimeout(() => {
        timer = null;
        const batch = queue.splice(0, 20);
        api.monitoring.reportClientErrors(batch).catch(() => undefined);
      }, 2000);
  } catch {
    /* never throw from the reporter */
  }
}

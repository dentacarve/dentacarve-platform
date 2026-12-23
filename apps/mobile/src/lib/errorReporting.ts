import { Platform } from 'react-native';
import { api } from './api';
import { appVersionHeader } from './appInfo';
import { devSettings } from './devSettings';

/**
 * Client error reporting into the in-house monitoring (no Sentry). Follows the earlier app's
 * `logServerAction` rule — reporting must NEVER throw or block the UI — and
 * batches so a crash loop can't flood the API.
 *
 * Endpoint: POST /v1/client-errors via api().monitoring.reportClientErrors.
 */
interface ClientErrorEvent {
  message: string;
  stack?: string;
  fatal: boolean;
  at: string;
  platform: string;
  appVersion: string;
  context?: Record<string, unknown>;
}

const queue: ClientErrorEvent[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
const MAX_QUEUE = 20;

function flushSoon() {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    void flush();
  }, 2_000);
}

async function flush(): Promise<void> {
  if (queue.length === 0 || devSettings.isMock()) {
    queue.length = 0;
    return;
  }
  const batch = queue.splice(0, queue.length);
  try {
    await api().monitoring.reportClientErrors(batch);
  } catch {
    /* never throw from the reporter */
  }
}

export function reportError(
  err: unknown,
  opts: { fatal?: boolean; context?: Record<string, unknown> } = {},
) {
  try {
    const e = err instanceof Error ? err : new Error(String(err));
    if (queue.length >= MAX_QUEUE) queue.shift();
    queue.push({
      message: e.message.slice(0, 500),
      stack: e.stack?.slice(0, 4000),
      fatal: !!opts.fatal,
      at: new Date().toISOString(),
      platform: Platform.OS,
      appVersion: appVersionHeader(),
      context: opts.context,
    });
    if (__DEV__) console.warn('[error]', e.message);
    flushSoon();
  } catch {
    /* ignore */
  }
}

/** Hook RN's global JS error handler once (keeps the default red box / crash). */
export function installGlobalErrorHandler(): void {
  const g = globalThis as unknown as {
    ErrorUtils?: {
      getGlobalHandler: () => (e: unknown, fatal?: boolean) => void;
      setGlobalHandler: (h: (e: unknown, fatal?: boolean) => void) => void;
    };
  };
  const eu = g.ErrorUtils;
  if (!eu) return;
  const previous = eu.getGlobalHandler();
  eu.setGlobalHandler((e, fatal) => {
    reportError(e, { fatal });
    if (fatal) void flush();
    previous(e, fatal);
  });
}

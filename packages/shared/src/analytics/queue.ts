/**
 * First-party event queue shared by the web tracker and the app.
 *
 * Ported from the earlier app (lib/analytics-session.ts on web, the MMKV queue
 * in apps/mobile/src/lib/analytics.ts) and kept platform-free: the caller
 * passes a synchronous key/value store (localStorage, MMKV, memory) and a
 * transport (fetch / sendBeacon / api-client).
 *
 * Kept from the earlier app:
 *  - events are stamped when they happen, flushed later in batches (size or timer);
 *  - snapshot + clear BEFORE sending, so events fired mid-flight join the next batch;
 *  - single-flight flush (no double-posting);
 *  - the server issues the session id; the session meta block is sent once per session;
 *  - hard cap on the persisted queue (drop oldest) so a long offline stretch can't grow forever;
 *  - session rotation on sign-out so the next person on a shared device starts clean.
 * Changed from the earlier app:
 *  - the earlier app web dropped a failed batch and the earlier app mobile retried everything. Here
 *    network errors, 5xx and 429 are retried (offline queue), any other 4xx is
 *    dropped (a malformed batch would otherwise loop forever);
 *  - client event ids make retries idempotent server-side (dedupe);
 *  - 30-minute idle timeout starts a new session (GA4 session definition);
 *  - nothing is queued — and anything queued is discarded — without analytics consent;
 *  - properties are whitelisted against the catalogue before they are stored.
 */
import {
  type AnalyticsEventName,
  type AnalyticsEventProps,
  type ClientEvent,
  type ConsentFlags,
  eventDefinition,
  type IngestEventsRequest,
  isAnalyticsEventName,
  MAX_EVENTS_PER_BATCH,
  sanitizeEventProperties,
  type SessionMeta,
} from './events';

export interface KeyValueStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

export interface TransportResult {
  /** HTTP status; 0 for a network failure. */
  status: number;
  sessionId?: string | null;
}

export interface QueueOptions {
  store: KeyValueStore;
  platform: IngestEventsRequest['platform'];
  send: (body: IngestEventsRequest) => Promise<TransportResult>;
  /** Fire-and-forget transport for page-hide (sendBeacon). Returns false if it couldn't queue. */
  beacon?: (body: IngestEventsRequest) => boolean;
  consent: () => ConsentFlags | null;
  /** Built when a new session starts (landing touch, UA buckets, app version). */
  sessionMeta?: () => SessionMeta | undefined;
  /** Storage key prefix (web: "df_a_", app: "analytics."). */
  prefix?: string;
  maxQueue?: number;
  batchSize?: number;
  idleMs?: number;
  now?: () => number;
  newId?: () => string;
  /** Called for every accepted event (vendor tags, dev logging). */
  onTrack?: (name: AnalyticsEventName, props: Record<string, string | number | boolean>) => void;
}

const DEFAULT_IDLE_MS = 30 * 60_000;

export function randomId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID().replace(/-/g, '');
  let s = '';
  for (let i = 0; i < 32; i++) s += Math.floor(Math.random() * 16).toString(16);
  return s;
}

export class EventQueue {
  private readonly o: Required<Omit<QueueOptions, 'beacon' | 'sessionMeta' | 'onTrack'>> &
    Pick<QueueOptions, 'beacon' | 'sessionMeta' | 'onTrack'>;
  private inFlight: Promise<void> | null = null;
  private readonly k: {
    queue: string;
    session: string;
    anon: string;
    seen: string;
    meta: string;
  };

  constructor(opts: QueueOptions) {
    this.o = {
      prefix: 'df_a_',
      maxQueue: 500,
      batchSize: 20,
      idleMs: DEFAULT_IDLE_MS,
      now: () => Date.now(),
      newId: randomId,
      // Explicit `undefined` must not override a default (e.g. `now: undefined`).
      ...(Object.fromEntries(
        Object.entries(opts).filter(([, v]) => v !== undefined),
      ) as QueueOptions),
    };
    const p = this.o.prefix;
    this.k = {
      queue: `${p}queue`,
      session: `${p}session`,
      anon: `${p}anon`,
      seen: `${p}seen`,
      meta: `${p}meta_sent`,
    };
  }

  // ── identity ──

  /** Device-stable random visitor id (created lazily, rotated on sign-out). */
  anonymousId(): string {
    let id = this.safeGet(this.k.anon);
    if (!id || !/^[A-Za-z0-9_-]{8,64}$/.test(id)) {
      id = this.o.newId();
      this.safeSet(this.k.anon, id);
    }
    return id;
  }

  /** Current server session id, or null when none / idle for longer than idleMs. */
  sessionId(): string | null {
    const id = this.safeGet(this.k.session);
    const seen = Number(this.safeGet(this.k.seen) ?? 0);
    if (!id) return null;
    if (!seen || this.o.now() - seen > this.o.idleMs) {
      this.endSession();
      return null;
    }
    return id;
  }

  /** Start a new session on the next flush (new campaign landing, idle timeout). */
  endSession(): void {
    this.safeRemove(this.k.session);
    this.safeRemove(this.k.meta);
  }

  /** Sign-out: forget session AND visitor id so the next person starts clean. */
  rotate(): void {
    this.endSession();
    this.safeRemove(this.k.anon);
    this.safeRemove(this.k.seen);
  }

  // ── queue ──

  /** Validate, whitelist and enqueue. Returns false when dropped (no consent / unknown / server-only). */
  track<N extends AnalyticsEventName>(
    name: N,
    props?: AnalyticsEventProps<N> | Record<string, unknown>,
    path?: string,
  ): boolean {
    const consent = this.o.consent();
    if (!consent?.analytics) {
      this.clear();
      return false;
    }
    if (!isAnalyticsEventName(name) || eventDefinition(name).serverOnly) return false;
    const { properties } = sanitizeEventProperties(name, props as Record<string, unknown>);
    const ev: ClientEvent = {
      id: this.o.newId(),
      name,
      properties,
      occurredAt: new Date(this.o.now()).toISOString(),
      ...(path ? { path: path.slice(0, 300) } : {}),
    };
    const q = this.read();
    q.push(ev);
    if (q.length > this.o.maxQueue) q.splice(0, q.length - this.o.maxQueue);
    this.write(q);
    this.sessionId(); // ends an idle session before the activity stamp moves on
    this.safeSet(this.k.seen, String(this.o.now()));
    this.o.onTrack?.(name, properties);
    if (q.length >= this.o.batchSize) void this.flush();
    return true;
  }

  size(): number {
    return this.read().length;
  }

  pending(): ClientEvent[] {
    return this.read();
  }

  clear(): void {
    this.safeRemove(this.k.queue);
  }

  private body(events: ClientEvent[], consent: ConsentFlags): IngestEventsRequest {
    const sessionId = this.sessionId();
    const metaSent = this.safeGet(this.k.meta) === '1' && sessionId;
    return {
      ...(sessionId ? { sessionId } : {}),
      anonymousId: this.anonymousId(),
      platform: this.o.platform,
      consent,
      events,
      ...(metaSent ? {} : { meta: this.o.sessionMeta?.() }),
    };
  }

  /** Send everything queued, batch by batch. Single-flight; never throws. */
  flush(): Promise<void> {
    if (this.inFlight) return this.inFlight;
    this.inFlight = (async () => {
      try {
        for (let guard = 0; guard < 20; guard++) {
          const consent = this.o.consent();
          if (!consent?.analytics) {
            this.clear();
            return;
          }
          const all = this.read();
          if (all.length === 0) return;
          const batch = all.slice(0, MAX_EVENTS_PER_BATCH);
          // Snapshot + clear BEFORE sending (events tracked meanwhile land after it).
          this.write(all.slice(batch.length));
          let res: TransportResult;
          try {
            res = await this.o.send(this.body(batch, consent));
          } catch {
            res = { status: 0 };
          }
          if (res.status >= 200 && res.status < 300) {
            if (res.sessionId) {
              if (res.sessionId !== this.safeGet(this.k.session))
                this.safeSet(this.k.session, res.sessionId);
              this.safeSet(this.k.meta, '1');
              this.safeSet(this.k.seen, String(this.o.now()));
            }
            continue;
          }
          if (res.status === 0 || res.status === 429 || res.status >= 500) {
            // Offline / server trouble: put the batch back in front, keep the cap, stop for now.
            const merged = [...batch, ...this.read()];
            this.write(merged.slice(-this.o.maxQueue));
            return;
          }
          // Other 4xx: the batch itself is bad — drop it rather than loop forever.
        }
      } finally {
        this.inFlight = null;
      }
    })();
    return this.inFlight;
  }

  /** Page-hide / app-background: hand the queue to the beacon transport if there is one. */
  flushBeacon(): void {
    const consent = this.o.consent();
    if (!consent?.analytics) return this.clear();
    // A beacon can't read the response, so it can't learn a new session id: only use it
    // once the server has issued one; otherwise a keepalive fetch flush does the job.
    if (!this.o.beacon || this.inFlight || !this.sessionId()) {
      void this.flush();
      return;
    }
    const all = this.read();
    if (!all.length) return;
    const batch = all.slice(0, MAX_EVENTS_PER_BATCH);
    if (this.o.beacon(this.body(batch, consent))) this.write(all.slice(batch.length));
  }

  // ── storage (never throws: Safari private mode, full storage) ──

  private read(): ClientEvent[] {
    const raw = this.safeGet(this.k.queue);
    if (!raw) return [];
    try {
      const v = JSON.parse(raw) as unknown;
      return Array.isArray(v) ? (v as ClientEvent[]) : [];
    } catch {
      return [];
    }
  }

  private write(q: ClientEvent[]): void {
    if (q.length === 0) this.safeRemove(this.k.queue);
    else this.safeSet(this.k.queue, JSON.stringify(q));
  }

  private safeGet(k: string): string | null {
    try {
      return this.o.store.get(k);
    } catch {
      return null;
    }
  }
  private safeSet(k: string, v: string): void {
    try {
      this.o.store.set(k, v);
    } catch {
      /* storage unavailable: operate best-effort */
    }
  }
  private safeRemove(k: string): void {
    try {
      this.o.store.remove(k);
    } catch {
      /* ignore */
    }
  }
}

/** In-memory store (tests, storage-denied browsers). */
export function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    get: (k) => data.get(k) ?? null,
    set: (k, v) => void data.set(k, v),
    remove: (k) => void data.delete(k),
  };
}

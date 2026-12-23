/**
 * HTTP client for the Python worker (workers/python). Contract:
 *   POST {WORKER_URL}/api/preview | /api/dicom/deidentify
 *   header x-worker-secret: WORKER_SHARED_SECRET
 *   body  {jobId, caseRef, versionLabel?, input:{url, filename}, output:{uploadUrl, key}, options}
 *   reply {ok, output:{key, bytes, sha256, triangles?, format}, stats}
 * The worker never holds storage credentials: it reads a signed GET URL and
 * writes to a signed PUT URL. Retries happen in the JobQueue (backoff);
 * 4xx answers are permanent (bad input), 5xx/timeouts retry.
 */
import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { PermanentJobError } from '../jobs/job-queue';

export const WorkerResultSchema = z.object({
  ok: z.boolean(),
  output: z
    .object({
      key: z.string(),
      bytes: z.number().int().nonnegative(),
      sha256: z.string().regex(/^[a-f0-9]{64}$/),
      triangles: z.number().int().nonnegative().optional(),
      format: z.string().optional(),
      contentType: z.string().optional(),
    })
    .passthrough()
    .optional(),
  stats: z.record(z.unknown()).optional(),
  /** Worker error envelope: {ok:false, error:{code, message, retryable}}. */
  error: z
    .union([
      z.string(),
      z
        .object({ code: z.string(), message: z.string(), retryable: z.boolean().optional() })
        .passthrough(),
    ])
    .optional(),
});

const ErrorEnvelopeSchema = z.object({
  ok: z.literal(false),
  error: z.object({ code: z.string(), message: z.string(), retryable: z.boolean().optional() }),
});
export type WorkerResult = z.infer<typeof WorkerResultSchema>;

/** Phase 4: POST /api/analyze reply. */
export const AnalyzeResultSchema = z.object({
  ok: z.literal(true),
  report: z.record(z.unknown()),
  output: WorkerResultSchema.shape.output,
});

export interface WorkerJobBody {
  jobId: string;
  caseRef: string;
  versionLabel?: string;
  input: { url: string; filename: string };
  output: { uploadUrl: string; key: string };
  options: Record<string, unknown>;
}

@Injectable()
export class WorkerClient {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  isConfigured(): boolean {
    return Boolean(this.config.WORKER_URL);
  }

  /** GET /api/health on the worker (no DB involved). null when no worker is configured. */
  async ping(timeoutMs = 5000): Promise<{ ok: boolean; latencyMs: number; error?: string } | null> {
    const base = this.config.WORKER_URL;
    if (!base) return null;
    const t0 = Date.now();
    try {
      const res = await fetch(`${base.replace(/\/+$/, '')}/api/health`, {
        signal: AbortSignal.timeout(timeoutMs),
      });
      return {
        ok: res.ok,
        latencyMs: Date.now() - t0,
        ...(res.ok ? {} : { error: `HTTP ${res.status}` }),
      };
    } catch (e) {
      return { ok: false, latencyMs: Date.now() - t0, error: (e as Error).name };
    }
  }

  /**
   * Phase 4: scan pre-check (POST /api/analyze). `output` is optional: when given
   * the worker PUTs the oriented + cleaned prep copy (binary STL) there.
   * Same error semantics as call(): 4xx permanent, 5xx/timeouts retryable.
   */
  async analyze(
    body: Omit<WorkerJobBody, 'output' | 'options'> & {
      output?: WorkerJobBody['output'];
      options?: Record<string, unknown>;
    },
    timeoutMs = 280_000,
  ): Promise<{ report: Record<string, unknown>; output?: NonNullable<WorkerResult['output']> }> {
    const base = this.config.WORKER_URL;
    if (!base) throw new PermanentJobError('WORKER_URL is not set');
    let res: Response;
    try {
      res = await fetch(`${base.replace(/\/+$/, '')}/api/analyze`, {
        method: 'POST',
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          'content-type': 'application/json',
          'x-worker-secret': this.config.WORKER_SHARED_SECRET ?? '',
        },
        body: JSON.stringify(body),
      });
    } catch (e) {
      throw new Error(`worker unreachable: ${(e as Error).message}`);
    }
    const text = await res.text();
    let json: unknown = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    const env = ErrorEnvelopeSchema.safeParse(json);
    if (!res.ok) {
      const msg = env.success
        ? `worker ${res.status} ${env.data.error.code}: ${env.data.error.message.slice(0, 300)}`
        : `worker error ${res.status}: ${text.slice(0, 300)}`;
      if (
        env.success
          ? env.data.error.retryable
          : res.status >= 500 || res.status === 408 || res.status === 429
      )
        throw new Error(msg);
      throw new PermanentJobError(msg);
    }
    const parsed = AnalyzeResultSchema.safeParse(json);
    if (!parsed.success)
      throw new PermanentJobError(`worker returned an invalid body: ${text.slice(0, 200)}`);
    if (body.output && parsed.data.output?.key !== body.output.key)
      throw new PermanentJobError('worker wrote to an unexpected key');
    return { report: parsed.data.report, output: parsed.data.output };
  }

  async call(
    path: '/api/preview' | '/api/dicom/deidentify',
    body: WorkerJobBody,
    timeoutMs = 280_000,
  ): Promise<WorkerResult> {
    const base = this.config.WORKER_URL;
    if (!base) throw new PermanentJobError('WORKER_URL is not set');
    let res: Response;
    try {
      res = await fetch(`${base.replace(/\/+$/, '')}${path}`, {
        method: 'POST',
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          'content-type': 'application/json',
          'x-worker-secret': this.config.WORKER_SHARED_SECRET ?? '',
        },
        body: JSON.stringify(body),
      });
    } catch (e) {
      throw new Error(`worker unreachable: ${(e as Error).message}`); // retryable
    }
    const text = await res.text();
    if (!res.ok) {
      // Honour the worker's own retryable flag when it sent its envelope.
      let env: z.infer<typeof ErrorEnvelopeSchema> | null = null;
      try {
        env = ErrorEnvelopeSchema.parse(JSON.parse(text));
      } catch {
        env = null;
      }
      if (env) {
        const msg = `worker ${res.status} ${env.error.code}: ${env.error.message.slice(0, 300)}`;
        if (env.error.retryable) throw new Error(msg);
        throw new PermanentJobError(msg);
      }
    }
    if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429)
      throw new PermanentJobError(`worker rejected the job (${res.status}): ${text.slice(0, 300)}`);
    if (!res.ok) throw new Error(`worker error ${res.status}: ${text.slice(0, 300)}`);
    let parsed: WorkerResult;
    try {
      parsed = WorkerResultSchema.parse(JSON.parse(text));
    } catch {
      throw new PermanentJobError(`worker returned an invalid body: ${text.slice(0, 200)}`);
    }
    if (!parsed.ok || !parsed.output) {
      const err = parsed.error;
      const msg = typeof err === 'string' ? err : err ? `${err.code}: ${err.message}` : 'no output';
      if (err && typeof err !== 'string' && err.retryable === false)
        throw new PermanentJobError(`worker failed: ${msg}`);
      throw new Error(`worker failed: ${msg}`);
    }
    if (parsed.output.key !== body.output.key)
      throw new PermanentJobError('worker wrote to an unexpected key');
    return parsed;
  }
}

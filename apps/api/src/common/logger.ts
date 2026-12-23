/**
 * Structured JSON logger (one line per event) used by Nest and app code.
 * Adds the current request id automatically. Never pass secrets/PII here —
 * mask phones/emails with @dd/shared maskPhone/maskEmail.
 */
import { type LoggerService } from '@nestjs/common';
import { redact } from './redact';
import { requestContext } from './request-context';

type Level = 'debug' | 'info' | 'warn' | 'error';
const ORDER: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };

export class JsonLogger implements LoggerService {
  constructor(
    private readonly minLevel: Level = 'info',
    private readonly base: Record<string, unknown> = {},
  ) {}

  private write(
    level: Level,
    message: unknown,
    context?: string,
    extra?: Record<string, unknown>,
  ): void {
    if (ORDER[level] < ORDER[this.minLevel]) return;
    const store = requestContext.getStore();
    const entry: Record<string, unknown> = {
      level,
      time: new Date().toISOString(),
      ...this.base,
      ...(context ? { context } : {}),
      ...(store ? { requestId: store.requestId } : {}),
      msg: redact(message instanceof Error ? message.message : message),
      ...(extra ? (redact(extra) as Record<string, unknown>) : {}),
    };
    const line = JSON.stringify(entry, (_k, v) => (typeof v === 'bigint' ? v.toString() : v));
    (level === 'error' || level === 'warn' ? process.stderr : process.stdout).write(line + '\n');
  }

  log(message: unknown, context?: string): void {
    this.write('info', message, typeof context === 'string' ? context : undefined);
  }
  info(message: unknown, extra?: Record<string, unknown>, context?: string): void {
    this.write('info', message, context, extra);
  }
  error(message: unknown, stackOrContext?: string, context?: string): void {
    const isStack = typeof stackOrContext === 'string' && stackOrContext.includes('\n');
    this.write(
      'error',
      message,
      isStack ? context : (stackOrContext ?? context),
      isStack ? { stack: stackOrContext } : undefined,
    );
  }
  warn(message: unknown, context?: string): void {
    this.write('warn', message, typeof context === 'string' ? context : undefined);
  }
  debug(message: unknown, context?: string): void {
    this.write('debug', message, typeof context === 'string' ? context : undefined);
  }
  verbose(message: unknown, context?: string): void {
    this.write('debug', message, typeof context === 'string' ? context : undefined);
  }
  event(level: Level, msg: string, extra: Record<string, unknown>, context?: string): void {
    this.write(level, msg, context, extra);
  }
}

let rootLogger = new JsonLogger((process.env.LOG_LEVEL as Level) || 'info');
export function setRootLogger(l: JsonLogger): void {
  rootLogger = l;
}
export function logger(): JsonLogger {
  return rootLogger;
}

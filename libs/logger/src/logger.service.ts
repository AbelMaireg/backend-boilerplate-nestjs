import { ConsoleLogger, Inject, Injectable } from '@nestjs/common';
import { PINO_LOGGER } from './logger.tokens.js';
import { LoggerContextStore } from './logger-context.store.js';
import type { WideEventLogger } from './wide-event-logger.interface.js';

type LogLevel = 'log' | 'warn' | 'debug' | 'verbose' | 'error';

function stringifyMessage(message: unknown): string {
  if (typeof message === 'string') return message;
  try {
    return JSON.stringify(message);
  } catch {
    return String(message);
  }
}

@Injectable()
export class LoggerService extends ConsoleLogger {
  constructor(
    @Inject(PINO_LOGGER) private readonly pino: WideEventLogger,
    private readonly contextStore: LoggerContextStore,
  ) {
    super();
  }

  /** Enriches the current request's wide event with structured business/context fields. No-op outside a request. */
  addContext(fields: Record<string, unknown>): void {
    this.contextStore.set(fields);
  }

  getRequestId(): string | undefined {
    return this.contextStore.getRequestId();
  }

  override log(message: unknown, context?: string): void {
    this.write('log', message, undefined, context);
  }

  override warn(message: unknown, context?: string): void {
    this.write('warn', message, undefined, context);
  }

  override debug(message: unknown, context?: string): void {
    this.write('debug', message, undefined, context);
  }

  override verbose(message: unknown, context?: string): void {
    this.write('verbose', message, undefined, context);
  }

  override error(message: unknown, stack?: string, context?: string): void {
    this.write('error', message, stack, context);
  }

  /**
   * Inside an active request (ALS store present), enriches the current wide event instead of
   * emitting - LoggingInterceptor performs the single actual pino call in its `finalize()`.
   * Outside a request (bootstrap, background jobs), there's nothing to attach to, so it emits
   * immediately via pino.
   */
  private write(
    level: LogLevel,
    message: unknown,
    stack?: string,
    context?: string,
  ): void {
    const isError = level === 'error';
    // Named logLevel, not level: pino reserves `level` for its own numeric severity field,
    // and a colliding string value there confuses level-aware consumers (e.g. pino-pretty
    // falls back to a generic "USERLVL" label instead of the real level name).
    const entry: Record<string, unknown> = {
      logLevel: level,
      message: stringifyMessage(message),
      ...(context ? { context } : {}),
    };

    const store = this.contextStore.getStore();
    if (!store) {
      if (isError) this.pino.error({ ...entry, ...(stack ? { stack } : {}) });
      else this.pino.info(entry);
      return;
    }

    const logs = Array.isArray(store.logs) ? (store.logs as unknown[]) : [];
    logs.push(entry);
    this.contextStore.set({
      logs,
      ...(isError
        ? {
            outcome: 'error',
            error: {
              message: entry.message,
              ...(stack ? { stack } : {}),
              ...(context ? { context } : {}),
            },
          }
        : {}),
    });
  }
}

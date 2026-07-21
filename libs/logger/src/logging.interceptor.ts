import { randomUUID } from 'node:crypto';
import {
  Inject,
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { Observable, throwError, type Subscription } from 'rxjs';
import { catchError, finalize, tap } from 'rxjs/operators';
// Deep import, not the `common/common` barrel: that barrel pulls in CommonModule, which pulls in
// AllExceptionsFilter, which imports this library - a module cycle. map-error.ts has no imports
// beyond @nestjs/common, so reaching straight for it keeps the graph acyclic.
import { mapError } from 'common/common/errors/map-error.js';
import { PINO_LOGGER } from './logger.tokens.js';
import {
  LoggerContextStore,
  type WideEventContext,
} from './logger-context.store.js';
import { normalizeError } from './normalize-error.util.js';
import type { WideEventLogger } from './wide-event-logger.interface.js';
import {
  WIDE_EVENT_REQUEST_CONTEXT,
  type WideEventRequestCarrier,
} from './wide-event-request.util.js';

interface MinimalRequest extends WideEventRequestCarrier {
  method: string;
  url: string;
  originalUrl?: string;
  headers?: Record<string, string | string[] | undefined>;
}

interface MinimalResponse {
  statusCode: number;
}

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  constructor(
    @Inject(PINO_LOGGER) private readonly logger: WideEventLogger,
    private readonly contextStore: LoggerContextStore,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const http = context.switchToHttp();
    const request = http.getRequest<MinimalRequest>();
    const initialContext: WideEventContext = {
      request_id: randomUUID(),
      start_time: performance.now(),
      method: request.method,
      url: request.originalUrl ?? request.url,
      user_agent: request.headers?.['user-agent'],
    };

    // Stashed on the request itself - not just the ALS store below - so AllExceptionsFilter can
    // find this request's id and know we're handling it, even where the ALS scope doesn't reach.
    // See wide-event-request.util.ts.
    request[WIDE_EVENT_REQUEST_CONTEXT] = initialContext;

    // The ALS context only propagates through async work actually kicked off while `run()`'s
    // callback is executing - piping operators is just object composition, not execution. So the
    // `.subscribe()` call itself (which is what actually triggers the handler and its async
    // continuations) must happen inside `run()`, not just outside it later when Nest subscribes
    // to the observable this method returns.
    return new Observable((subscriber) => {
      let subscription: Subscription | undefined;

      this.contextStore.run(initialContext, () => {
        subscription = next
          .handle()
          .pipe(
            tap(() => {
              const response = http.getResponse<MinimalResponse>();
              const current = this.contextStore.getStore();
              this.contextStore.set({
                status_code: response.statusCode,
                outcome: current?.outcome === 'error' ? 'error' : 'success',
              });
            }),
            catchError((err: unknown) => {
              // Same mapper AllExceptionsFilter uses, so the logged status and error code always
              // match what the client actually received.
              const mapped = mapError(err);
              this.contextStore.set({
                status_code: mapped.status,
                error_code: mapped.code,
                outcome: 'error',
                error: normalizeError(err),
              });
              return throwError(() => err);
            }),
            finalize(() => this.emit()),
          )
          .subscribe(subscriber);
      });

      return () => subscription?.unsubscribe();
    });
  }

  private emit(): void {
    const store = this.contextStore.getStore();
    if (!store) return;

    const { start_time, ...rest } = store;
    const event: Record<string, unknown> = {
      ...rest,
      duration_ms: performance.now() - start_time,
      timestamp: new Date().toISOString(),
    };

    if (store.outcome === 'error') {
      this.logger.error(event);
    } else {
      this.logger.info(event);
    }
  }
}

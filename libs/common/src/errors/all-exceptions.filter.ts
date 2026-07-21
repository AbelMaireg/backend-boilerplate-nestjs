import { randomUUID } from 'node:crypto';
import {
  Catch,
  Inject,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import {
  normalizeError,
  PINO_LOGGER,
  WIDE_EVENT_REQUEST_CONTEXT,
  type WideEventLogger,
  type WideEventRequestCarrier,
} from 'logger/logger';
import { mapError } from './map-error.js';

interface FilterRequest extends WideEventRequestCarrier {
  method?: string;
  url?: string;
  originalUrl?: string;
}

/**
 * Turns every escaped error into the one response envelope, and is the last line of defence
 * against internal detail leaking to a client.
 *
 * On logging: `LoggingInterceptor` owns the one-event-per-request contract and, once it has
 * started handling a request, always eventually emits for it (its `finalize` runs whenever the
 * request's Observable terminates, success or error). So this filter must not log a second time
 * for a request the interceptor is already handling. It tells the two cases apart via
 * `WIDE_EVENT_REQUEST_CONTEXT` stashed on the request object - NOT via `LoggerContextStore`
 * (AsyncLocalStorage), which does not reliably survive the hop from the interceptor's Observable
 * erroring out to this filter running. Relying on the ALS store previously meant every thrown
 * error was logged twice, under two different request ids: once correctly by the interceptor,
 * and again here, believing the request had never been instrumented. The one case with no
 * request-object context really is a request the interceptor never saw - a guard or middleware
 * rejection, both of which run before it - and that's the case this filter logs itself.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(
    private readonly httpAdapterHost: HttpAdapterHost,
    @Inject(PINO_LOGGER) private readonly logger: WideEventLogger,
  ) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    // Nothing to reply to on a non-HTTP transport; let it propagate to that transport's handler.
    if (host.getType() !== 'http') throw exception;

    const mapped = mapError(exception);
    const request = host.switchToHttp().getRequest<FilterRequest>();
    const activeContext = request[WIDE_EVENT_REQUEST_CONTEXT];
    const requestId = activeContext?.request_id ?? randomUUID();

    if (!activeContext) {
      this.logUninstrumented(
        exception,
        mapped.status,
        mapped.code,
        requestId,
        request,
      );
    }

    const { httpAdapter } = this.httpAdapterHost;
    const response = host.switchToHttp().getResponse();

    // A failure part-way through a streamed response (StreamableFile) has already committed a
    // status and headers - the connection can only be dropped, not rewritten.
    if (httpAdapter.isHeadersSent(response)) return;

    httpAdapter.reply(
      response,
      {
        error: {
          code: mapped.code,
          message: mapped.message,
          ...(mapped.details !== undefined ? { details: mapped.details } : {}),
          requestId,
        },
      },
      mapped.status,
    );
  }

  /** Emits the wide event for a request that failed before LoggingInterceptor could start one. */
  private logUninstrumented(
    exception: unknown,
    status: number,
    code: string,
    requestId: string,
    request: FilterRequest,
  ): void {
    this.logger.error({
      request_id: requestId,
      method: request.method,
      url: request.originalUrl ?? request.url,
      status_code: status,
      outcome: 'error',
      error_code: code,
      error: normalizeError(exception),
      timestamp: new Date().toISOString(),
    });
  }
}

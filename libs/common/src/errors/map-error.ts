import { HttpException } from '@nestjs/common';
import { AppException } from './app.exception.js';

/** The client-facing shape every failure is reduced to, whatever threw it. */
export interface MappedError {
  status: number;
  code: string;
  message: string;
  details?: unknown;
}

const GENERIC_MESSAGE = 'An unexpected error occurred.';

const STATUS_CODES: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  405: 'METHOD_NOT_ALLOWED',
  409: 'CONFLICT',
  410: 'GONE',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
  422: 'UNPROCESSABLE_ENTITY',
  429: 'TOO_MANY_REQUESTS',
  500: 'INTERNAL_ERROR',
  502: 'BAD_GATEWAY',
  503: 'SERVICE_UNAVAILABLE',
  504: 'GATEWAY_TIMEOUT',
};

/**
 * Prisma error codes worth a dedicated response. Anything else collapses to a 500 - a query that
 * fails for a reason we have not classified is a bug, not something a client can act on.
 * Messages here are deliberately vague: `meta` leaks column and constraint names.
 */
const PRISMA_ERRORS: Record<string, MappedError> = {
  P2000: {
    status: 400,
    code: 'VALUE_TOO_LONG',
    message: 'A provided value is too long for its field.',
  },
  P2002: {
    status: 409,
    code: 'RESOURCE_CONFLICT',
    message: 'A record with these values already exists.',
  },
  P2003: {
    status: 409,
    code: 'RELATED_RESOURCE_CONFLICT',
    message: 'A related record is missing or still referenced.',
  },
  P2025: {
    status: 404,
    code: 'RESOURCE_NOT_FOUND',
    message: 'The requested record was not found.',
  },
};

interface PrismaKnownRequestError {
  code: string;
  clientVersion: string;
}

/**
 * Structural check rather than `instanceof PrismaClientKnownRequestError`, so `libs/common` stays
 * free of a dependency on the generated Prisma client (and immune to the duplicate-class problem
 * `instanceof` has when more than one copy of the client is resolved).
 */
function isPrismaKnownRequestError(
  err: object,
): err is PrismaKnownRequestError {
  const candidate = err as Partial<PrismaKnownRequestError>;
  return (
    typeof candidate.code === 'string' &&
    /^P\d{4}$/.test(candidate.code) &&
    typeof candidate.clientVersion === 'string'
  );
}

/** Nest's HttpException body is a string, or `{ message, error, statusCode }` with a string or array message. */
function fromHttpException(
  err: HttpException,
): Pick<MappedError, 'message' | 'details'> {
  const body = err.getResponse();
  if (typeof body === 'string') return { message: body };

  const { message } = body as { message?: unknown };
  if (typeof message === 'string') return { message };
  if (Array.isArray(message)) {
    return { message: 'Request validation failed.', details: message };
  }
  return { message: err.message };
}

export function statusToCode(status: number): string {
  return (
    STATUS_CODES[status] ??
    (status >= 500 ? 'INTERNAL_ERROR' : `HTTP_${status}`)
  );
}

/**
 * Reduces anything throwable to a status/code/message triple.
 *
 * Pure on purpose: both `LoggingInterceptor` (to record `status_code` on the wide event) and
 * `AllExceptionsFilter` (to write the response) call it, and they run at different points in the
 * request lifecycle. Sharing the function - rather than having one of them read the other's work -
 * is what keeps the logged status and the status on the wire from drifting apart.
 *
 * An explicitly thrown `HttpException` keeps its message even at 5xx: a developer chose that
 * wording for a client to read. Everything unrecognised gets a generic message, because its
 * `message` is an internal detail (a driver error, a stack-adjacent string) that must not escape.
 */
export function mapError(err: unknown): MappedError {
  if (err instanceof AppException) {
    return {
      status: err.getStatus(),
      code: err.code,
      message: err.message,
      details: err.details,
    };
  }

  if (err instanceof HttpException) {
    const status = err.getStatus();
    return { status, code: statusToCode(status), ...fromHttpException(err) };
  }

  if (typeof err === 'object' && err !== null) {
    if (isPrismaKnownRequestError(err)) {
      return (
        PRISMA_ERRORS[err.code] ?? {
          status: 500,
          code: 'DATABASE_ERROR',
          message: GENERIC_MESSAGE,
        }
      );
    }

    // Matched by name rather than by class, so `libs/common` need not depend on `libs/cache`.
    if ((err as Error).name === 'LockTimeoutException') {
      return {
        status: 503,
        code: 'LOCK_TIMEOUT',
        message: 'The resource is busy. Please retry.',
      };
    }
  }

  return { status: 500, code: 'INTERNAL_ERROR', message: GENERIC_MESSAGE };
}

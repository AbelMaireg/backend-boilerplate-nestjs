import {
  BadRequestException,
  HttpStatus,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AppException } from './app.exception.js';
import { mapError, statusToCode } from './map-error.js';

/** Shaped like Prisma's PrismaClientKnownRequestError, which mapError matches structurally. */
function prismaError(code: string, meta?: Record<string, unknown>): Error {
  return Object.assign(new Error(`Invalid invocation: ${code}`), {
    code,
    clientVersion: '7.8.0',
    meta,
  });
}

describe('mapError', () => {
  it('takes status, code and details straight from an AppException', () => {
    const err = new AppException(
      'ORDER_ALREADY_PAID',
      'This order has already been paid.',
      HttpStatus.CONFLICT,
      { orderId: 'abc' },
    );

    expect(mapError(err)).toEqual({
      status: 409,
      code: 'ORDER_ALREADY_PAID',
      message: 'This order has already been paid.',
      details: { orderId: 'abc' },
    });
  });

  it('derives a code from the status of a built-in Nest exception', () => {
    expect(mapError(new NotFoundException('no such file'))).toEqual({
      status: 404,
      code: 'NOT_FOUND',
      message: 'no such file',
    });
  });

  it('keeps the message of an explicitly thrown 5xx exception', () => {
    expect(
      mapError(new ServiceUnavailableException('down for maintenance')),
    ).toEqual({
      status: 503,
      code: 'SERVICE_UNAVAILABLE',
      message: 'down for maintenance',
    });
  });

  it('moves a string-array HttpException message into details', () => {
    const mapped = mapError(
      new BadRequestException([
        'name must be a string',
        'age must be positive',
      ]),
    );

    expect(mapped.status).toBe(400);
    expect(mapped.message).toBe('Request validation failed.');
    expect(mapped.details).toEqual([
      'name must be a string',
      'age must be positive',
    ]);
  });

  it('maps known Prisma error codes to their HTTP equivalent', () => {
    expect(mapError(prismaError('P2002'))).toMatchObject({
      status: 409,
      code: 'RESOURCE_CONFLICT',
    });
    expect(mapError(prismaError('P2025'))).toMatchObject({
      status: 404,
      code: 'RESOURCE_NOT_FOUND',
    });
  });

  it('does not leak Prisma meta (column and constraint names) into the message', () => {
    const mapped = mapError(
      prismaError('P2002', { target: ['users_email_key'] }),
    );

    expect(JSON.stringify(mapped)).not.toContain('users_email_key');
  });

  it('collapses unclassified Prisma errors to a generic 500', () => {
    expect(mapError(prismaError('P2019'))).toEqual({
      status: 500,
      code: 'DATABASE_ERROR',
      message: 'An unexpected error occurred.',
    });
  });

  it('maps a cache lock timeout to 503 without importing libs/cache', () => {
    const err = new Error('redis');
    err.name = 'LockTimeoutException';

    expect(mapError(err)).toMatchObject({ status: 503, code: 'LOCK_TIMEOUT' });
  });

  it('hides the message of an unrecognised error', () => {
    expect(mapError(new Error('connect ECONNREFUSED 10.0.0.4:5432'))).toEqual({
      status: 500,
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred.',
    });
  });

  it('handles non-Error throwables', () => {
    expect(mapError('boom').status).toBe(500);
    expect(mapError(null).status).toBe(500);
    expect(mapError(undefined).code).toBe('INTERNAL_ERROR');
  });
});

describe('statusToCode', () => {
  it('names any status HttpStatus knows, via its reverse enum mapping', () => {
    expect(statusToCode(429)).toBe('TOO_MANY_REQUESTS');
    // Not in the old hand-rolled table, but HttpStatus has always known it.
    expect(statusToCode(418)).toBe('I_AM_A_TEAPOT');
  });

  it('normalizes 500 to INTERNAL_ERROR, not HttpStatus.INTERNAL_SERVER_ERROR', () => {
    expect(statusToCode(500)).toBe('INTERNAL_ERROR');
  });

  it('falls back to a generated name for a 4xx HttpStatus has no entry for', () => {
    expect(statusToCode(451)).toBe('HTTP_451'); // Unavailable For Legal Reasons
  });

  it('falls back to INTERNAL_ERROR for a 5xx HttpStatus has no entry for', () => {
    expect(statusToCode(506)).toBe('INTERNAL_ERROR'); // Variant Also Negotiates
  });
});

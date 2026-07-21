import {
  CanActivate,
  Controller,
  Get,
  Query,
  UnauthorizedException,
  UseGuards,
  ValidationPipe,
  type INestApplication,
} from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import {
  LoggerContextStore,
  LoggingInterceptor,
  PINO_LOGGER,
} from 'logger/logger';
import request from 'supertest';
import { PageOptionsDto } from '../dto/page-options.dto.js';
import { AllExceptionsFilter } from './all-exceptions.filter.js';
import { AppException } from './app.exception.js';
import { validationExceptionFactory } from './validation-exception.factory.js';

class DenyGuard implements CanActivate {
  canActivate(): boolean {
    throw new UnauthorizedException('no session');
  }
}

@Controller()
class ProbeController {
  @Get('list')
  list(@Query() options: PageOptionsDto) {
    return { limit: options.limit, skip: options.skip };
  }

  @Get('boom')
  boom(): never {
    throw new Error('connect ECONNREFUSED 10.0.0.4:5432');
  }

  @Get('conflict')
  conflict(): never {
    throw Object.assign(new Error('Unique constraint failed'), {
      code: 'P2002',
      clientVersion: '7.8.0',
      meta: { target: ['users_email_key'] },
    });
  }

  @Get('domain')
  domain(): never {
    throw new AppException('ORDER_ALREADY_PAID', 'Already paid.', 409, {
      orderId: 'abc',
    });
  }

  @Get('guarded')
  @UseGuards(DenyGuard)
  guarded() {
    return 'never reached';
  }
}

describe('error handling (integration)', () => {
  let app: INestApplication;
  const pino = { info: vi.fn(), error: vi.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ProbeController],
      providers: [
        { provide: LoggerContextStore, useValue: new LoggerContextStore() },
        { provide: PINO_LOGGER, useValue: pino },
        { provide: APP_INTERCEPTOR, useClass: LoggingInterceptor },
        { provide: APP_FILTER, useClass: AllExceptionsFilter },
        {
          provide: APP_PIPE,
          useValue: new ValidationPipe({
            transform: true,
            whitelist: true,
            exceptionFactory: validationExceptionFactory,
          }),
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('coerces and defaults query params through the global pipe', async () => {
    const { body } = await request(app.getHttpServer())
      .get('/list?page=3')
      .expect(200);

    // page arrived as the string "3" and limit was absent: both prove transform is running.
    expect(body).toEqual({ limit: 10, skip: 20 });
  });

  it('rejects an out-of-range param with the standard envelope', async () => {
    const { body } = await request(app.getHttpServer())
      .get('/list?limit=999')
      .expect(400);

    expect(body.error).toMatchObject({
      code: 'VALIDATION_FAILED',
      message: 'Request validation failed.',
      details: [
        {
          path: 'limit',
          constraints: ['limit must not be greater than 100'],
        },
      ],
    });
    expect(body.error.requestId).toEqual(expect.any(String));
  });

  it('strips unknown query params instead of failing the request', async () => {
    await request(app.getHttpServer())
      .get('/list?page=1&somethingElse=x')
      .expect(200);
  });

  it('does not leak the message or stack of an unexpected error', async () => {
    const { body } = await request(app.getHttpServer())
      .get('/boom')
      .expect(500);

    expect(body.error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(body)).not.toContain('ECONNREFUSED');
    expect(body.error).not.toHaveProperty('stack');
  });

  it('logs a handler failure exactly once, under the id returned to the client', async () => {
    pino.error.mockClear();

    const { body } = await request(app.getHttpServer())
      .get('/boom')
      .expect(500);

    // Regression check: AllExceptionsFilter used to decide whether to log by checking
    // LoggerContextStore (AsyncLocalStorage), which doesn't survive the hop from the
    // interceptor's Observable erroring out to the filter running - so it always believed the
    // request was uninstrumented and logged its own second event, under a freshly generated id
    // that didn't match the one LoggingInterceptor had already logged and returned to the client.
    expect(pino.error).toHaveBeenCalledTimes(1);
    expect(pino.error.mock.calls[0][0]).toMatchObject({
      status_code: 500,
      outcome: 'error',
      request_id: body.error.requestId,
    });
  });

  it('maps a Prisma unique-constraint violation to 409 without leaking meta', async () => {
    const { body } = await request(app.getHttpServer())
      .get('/conflict')
      .expect(409);

    expect(body.error.code).toBe('RESOURCE_CONFLICT');
    expect(JSON.stringify(body)).not.toContain('users_email_key');
  });

  it('passes an AppException through with its code and details', async () => {
    const { body } = await request(app.getHttpServer())
      .get('/domain')
      .expect(409);

    expect(body.error).toMatchObject({
      code: 'ORDER_ALREADY_PAID',
      message: 'Already paid.',
      details: { orderId: 'abc' },
    });
  });

  it('still answers and logs when a guard rejects before the interceptor runs', async () => {
    pino.error.mockClear();

    const { body } = await request(app.getHttpServer())
      .get('/guarded')
      .expect(401);

    expect(body.error.code).toBe('UNAUTHORIZED');
    expect(pino.error).toHaveBeenCalledTimes(1);
    expect(pino.error.mock.calls[0][0]).toMatchObject({
      url: '/guarded',
      status_code: 401,
      outcome: 'error',
      error_code: 'UNAUTHORIZED',
      request_id: body.error.requestId,
    });
  });
});

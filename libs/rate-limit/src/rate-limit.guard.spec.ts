import type { ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { RateLimitExceededException } from './errors/rate-limit-exceeded.exception.js';
import type { RateLimitModuleOptions } from './rate-limit-module-options.interface.js';
import { RateLimitGuard } from './rate-limit.guard.js';
import type { RateLimiterService } from './rate-limit.service.js';

function makeContext(ip = '127.0.0.1') {
  const setHeader = vi.fn();
  const request = { ip };
  const response = { setHeader };
  const handler = () => undefined;
  class Controller {}

  const context = {
    getType: () => 'http',
    getHandler: () => handler,
    getClass: () => Controller,
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => response,
    }),
  } as unknown as ExecutionContext;

  return { context, setHeader };
}

describe('RateLimitGuard', () => {
  const options: RateLimitModuleOptions = {
    driver: 'memory',
    prefix: 'rl:',
    points: 10,
    duration: 60,
  };

  it('allows an under-limit request and sets rate-limit headers', async () => {
    const rateLimiter = {
      consume: vi.fn().mockResolvedValue({
        allowed: true,
        limit: 10,
        remaining: 9,
        msBeforeNext: 60_000,
      }),
    } as unknown as RateLimiterService;
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(undefined),
    } as unknown as Reflector;

    const guard = new RateLimitGuard(rateLimiter, reflector, options);
    const { context, setHeader } = makeContext();

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(rateLimiter.consume).toHaveBeenCalledWith('ip:127.0.0.1', 10, 60);
    expect(setHeader).toHaveBeenCalledWith('X-RateLimit-Limit', 10);
    expect(setHeader).toHaveBeenCalledWith('X-RateLimit-Remaining', 9);
    expect(setHeader).toHaveBeenCalledWith('X-RateLimit-Reset', 60);
  });

  it('throws once the limit is exceeded and sets Retry-After', async () => {
    const rateLimiter = {
      consume: vi.fn().mockResolvedValue({
        allowed: false,
        limit: 10,
        remaining: 0,
        msBeforeNext: 5_000,
      }),
    } as unknown as RateLimiterService;
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(undefined),
    } as unknown as Reflector;

    const guard = new RateLimitGuard(rateLimiter, reflector, options);
    const { context, setHeader } = makeContext();

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      RateLimitExceededException,
    );
    expect(setHeader).toHaveBeenCalledWith('Retry-After', 5);
  });

  it('skips entirely when @SkipRateLimit() metadata is present', async () => {
    const rateLimiter = {
      consume: vi.fn(),
    } as unknown as RateLimiterService;
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(true),
    } as unknown as Reflector;

    const guard = new RateLimitGuard(rateLimiter, reflector, options);
    const { context } = makeContext();

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(rateLimiter.consume).not.toHaveBeenCalled();
  });

  it('overrides points/duration from @RateLimit() metadata', async () => {
    const rateLimiter = {
      consume: vi.fn().mockResolvedValue({
        allowed: true,
        limit: 5,
        remaining: 4,
        msBeforeNext: 30_000,
      }),
    } as unknown as RateLimiterService;
    const reflector = {
      getAllAndOverride: vi
        .fn()
        .mockReturnValueOnce(undefined) // SkipRateLimit
        .mockReturnValueOnce({ points: 5, duration: 30 }), // RateLimit override
    } as unknown as Reflector;

    const guard = new RateLimitGuard(rateLimiter, reflector, options);
    const { context } = makeContext();

    await guard.canActivate(context);
    expect(rateLimiter.consume).toHaveBeenCalledWith('ip:127.0.0.1', 5, 30);
  });
});

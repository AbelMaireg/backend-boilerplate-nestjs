import {
  Inject,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { RateLimitExceededException } from './errors/rate-limit-exceeded.exception.js';
import type { RateLimitOptions } from './rate-limit.decorator.js';
import { RATE_LIMIT_KEY, SKIP_RATE_LIMIT_KEY } from './rate-limit.decorator.js';
import type { RateLimitModuleOptions } from './rate-limit-module-options.interface.js';
import { RateLimiterService } from './rate-limit.service.js';
import { RATE_LIMIT_MODULE_OPTIONS } from './rate-limit.tokens.js';

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly rateLimiter: RateLimiterService,
    private readonly reflector: Reflector,
    @Inject(RATE_LIMIT_MODULE_OPTIONS)
    private readonly options: RateLimitModuleOptions,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;

    const skip = this.reflector.getAllAndOverride<boolean>(
      SKIP_RATE_LIMIT_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (skip) return true;

    const override = this.reflector.getAllAndOverride<
      RateLimitOptions | undefined
    >(RATE_LIMIT_KEY, [context.getHandler(), context.getClass()]);
    const limit = override?.points ?? this.options.points;
    const duration = override?.duration ?? this.options.duration;

    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();
    const key = `ip:${request.ip}`;

    const result = await this.rateLimiter.consume(key, limit, duration);
    const resetSeconds = Math.ceil(result.msBeforeNext / 1000);

    response.setHeader('X-RateLimit-Limit', result.limit);
    response.setHeader('X-RateLimit-Remaining', result.remaining);
    response.setHeader('X-RateLimit-Reset', resetSeconds);

    if (!result.allowed) {
      response.setHeader('Retry-After', resetSeconds);
      throw new RateLimitExceededException(resetSeconds);
    }

    return true;
  }
}

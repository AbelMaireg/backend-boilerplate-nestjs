import { SetMetadata } from '@nestjs/common';

export const RATE_LIMIT_KEY = Symbol('RATE_LIMIT_KEY');
export const SKIP_RATE_LIMIT_KEY = Symbol('SKIP_RATE_LIMIT_KEY');

export interface RateLimitOptions {
  /** Requests allowed per window. Falls back to the module default when omitted. */
  points?: number;
  /** Window length, in seconds. Falls back to the module default when omitted. */
  duration?: number;
}

/** Overrides the default limit/window for this route or controller. */
export const RateLimit = (options: RateLimitOptions) =>
  SetMetadata(RATE_LIMIT_KEY, options);

/** Exempts this route or controller from rate limiting entirely. */
export const SkipRateLimit = () => SetMetadata(SKIP_RATE_LIMIT_KEY, true);

import { HttpStatus } from '@nestjs/common';
import { AppException } from 'common/common';

export class RateLimitExceededException extends AppException {
  constructor(retryAfterSeconds: number) {
    super(
      'RATE_LIMIT_EXCEEDED',
      'Too many requests. Please try again later.',
      HttpStatus.TOO_MANY_REQUESTS,
      { retryAfter: retryAfterSeconds },
    );
  }
}

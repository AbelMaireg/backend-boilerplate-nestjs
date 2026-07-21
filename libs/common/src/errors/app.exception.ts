import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Base class for errors feature code raises on purpose.
 *
 * The `code` is the contract clients program against - it is stable across refactors, unlike the
 * HTTP status (too coarse) and the message (free text, may be reworded or localised). Subclass it
 * per domain, or construct it inline for one-off cases.
 */
export class AppException extends HttpException {
  constructor(
    readonly code: string,
    message: string,
    status: HttpStatus | number = HttpStatus.BAD_REQUEST,
    readonly details?: unknown,
  ) {
    super(message, status);
    this.name = new.target.name;
  }
}

/**
 * A deployment/wiring mistake discovered while the process is starting - a missing driver config,
 * an unknown default store. It is deliberately NOT an HttpException: nobody is waiting on a
 * response, and the only correct outcome is a loud crash before the app accepts traffic.
 */
export class ConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigurationError';
  }
}

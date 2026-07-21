import { HttpStatus } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import { AppException } from './app.exception.js';

export interface FieldError {
  /** Dot path to the offending property, e.g. `address.postalCode`. */
  path: string;
  constraints: string[];
}

/** class-validator nests errors for object properties; flatten them into dotted paths. */
export function toFieldErrors(
  errors: ValidationError[],
  parentPath = '',
): FieldError[] {
  return errors.flatMap((error) => {
    const path = parentPath
      ? `${parentPath}.${error.property}`
      : error.property;
    const own = error.constraints
      ? [{ path, constraints: Object.values(error.constraints) }]
      : [];
    const nested = error.children?.length
      ? toFieldErrors(error.children, path)
      : [];
    return [...own, ...nested];
  });
}

/**
 * Wired into the global `ValidationPipe` so validation failures arrive at the filter as an
 * `AppException` like any other error, instead of Nest's default string-array body. Field errors
 * land in `details`, keeping the response envelope identical for every kind of failure.
 */
export function validationExceptionFactory(
  errors: ValidationError[],
): AppException {
  return new AppException(
    'VALIDATION_FAILED',
    'Request validation failed.',
    HttpStatus.BAD_REQUEST,
    toFieldErrors(errors),
  );
}

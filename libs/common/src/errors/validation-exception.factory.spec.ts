import type { ValidationError } from 'class-validator';
import {
  toFieldErrors,
  validationExceptionFactory,
} from './validation-exception.factory.js';

describe('toFieldErrors', () => {
  it('flattens nested errors into dotted paths', () => {
    const errors = [
      {
        property: 'address',
        children: [
          {
            property: 'postalCode',
            constraints: { isPostalCode: 'postalCode must be a postal code' },
            children: [],
          },
        ],
      },
    ] as unknown as ValidationError[];

    expect(toFieldErrors(errors)).toEqual([
      {
        path: 'address.postalCode',
        constraints: ['postalCode must be a postal code'],
      },
    ]);
  });

  it('skips container properties that carry no constraints of their own', () => {
    const errors = [
      { property: 'address', children: [] },
    ] as unknown as ValidationError[];

    expect(toFieldErrors(errors)).toEqual([]);
  });
});

describe('validationExceptionFactory', () => {
  it('produces a 400 AppException carrying the field errors', () => {
    const errors = [
      {
        property: 'limit',
        constraints: { max: 'limit must not be greater than 100' },
        children: [],
      },
    ] as unknown as ValidationError[];

    const exception = validationExceptionFactory(errors);

    expect(exception.getStatus()).toBe(400);
    expect(exception.code).toBe('VALIDATION_FAILED');
    expect(exception.details).toEqual([
      { path: 'limit', constraints: ['limit must not be greater than 100'] },
    ]);
  });
});

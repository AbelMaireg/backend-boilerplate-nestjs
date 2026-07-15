import type { ValidationError } from 'class-validator';

export interface ConfigFieldError {
  namespace: string;
  path: string;
  constraints: string[];
}

export function toFieldErrors(
  namespace: string,
  errors: ValidationError[],
): ConfigFieldError[] {
  return errors.map((error) => ({
    namespace,
    path: error.property,
    constraints: Object.values(error.constraints ?? {}),
  }));
}

export class ConfigValidationError extends Error {
  constructor(public readonly fieldErrors: ConfigFieldError[]) {
    super(ConfigValidationError.format(fieldErrors));
    this.name = 'ConfigValidationError';
  }

  private static format(errors: ConfigFieldError[]): string {
    const lines = errors.map(
      (error) =>
        `  - [${error.namespace}] ${error.path}: ${error.constraints.join(', ')}`,
    );
    return `Invalid configuration:\n${lines.join('\n')}`;
  }
}

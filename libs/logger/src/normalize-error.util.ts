export interface NormalizedError {
  message: string;
  type: string;
  stack?: string;
}

export function normalizeError(err: unknown): NormalizedError {
  if (err instanceof Error) {
    return { message: err.message, type: err.name, stack: err.stack };
  }
  return { message: String(err), type: 'UnknownError' };
}

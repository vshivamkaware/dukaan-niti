import { HttpsError, type FunctionsErrorCode } from 'firebase-functions/v2/https';

export class DomainHttpError extends Error {
  constructor(
    public readonly code: FunctionsErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'DomainHttpError';
  }
}

export function toHttpsError(error: unknown): HttpsError {
  if (error instanceof HttpsError) {
    return error;
  }
  if (error instanceof DomainHttpError) {
    return new HttpsError(error.code, error.message);
  }
  if (error instanceof Error && error.name === 'ZodError') {
    return new HttpsError('invalid-argument', error.message);
  }
  return new HttpsError('internal', 'An unexpected server error occurred');
}

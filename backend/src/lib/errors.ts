import type { ZodError } from 'zod';

export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message: string, details?: unknown) => new AppError(400, 'bad_request', message, details);
export const unauthorized = (message = 'Accesso richiesto') => new AppError(401, 'unauthorized', message);
export const forbidden = (message = 'Operazione non consentita') => new AppError(403, 'forbidden', message);
export const notFound = (message = 'Risorsa non trovata') => new AppError(404, 'not_found', message);
export const conflict = (message: string, details?: unknown) => new AppError(409, 'conflict', message, details);
export const tooManyRequests = (message = 'Troppi tentativi. Riprova più tardi.') =>
  new AppError(429, 'too_many_requests', message);

export function zodErrorMessage(error: ZodError): string {
  const first = error.issues[0];
  if (!first) return 'Dati non validi';
  const where = first.path.join('.');
  return where ? `${where}: ${first.message}` : first.message;
}

export function formatValidationError(error: ZodError): AppError {
  return new AppError(400, 'validation_error', zodErrorMessage(error), error.flatten());
}

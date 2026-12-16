import type { z } from 'zod';
import { formatValidationError } from './errors.js';

export function parseOrThrow<T extends z.ZodTypeAny>(schema: T, data: unknown): z.output<T> {
  const result = schema.safeParse(data);
  if (!result.success) throw formatValidationError(result.error);
  return result.data;
}

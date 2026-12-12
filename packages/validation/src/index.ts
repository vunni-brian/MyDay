import { z } from 'zod';

export const uuid = z.string().uuid();
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const isoInstant = z.string().datetime({ offset: true });
export const currency = z.string().length(3).regex(/^[A-Z]{3}$/);

export const amountMinor = z.number().int().positive().max(9_007_199_254_740_991);

export const email = z.string().trim().toLowerCase().email().max(254);
export const password = z.string().min(10).max(128);

export const pagination = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  cursor: z.string().optional(),
});

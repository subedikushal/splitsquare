import 'server-only';
import { z } from 'zod';
import { UUID } from '../data/groups';
import { isCurrency } from '../format';
import { parseAmount, SplitError } from '../splitter';
import type { FormState } from '../form-state';

export const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date.');
export const uuid = z.string().regex(UUID, 'Something went wrong. Reload and try again.');
export const text = (max: number, label: string) => z.string().trim().max(max, `${label} is too long.`);
export const currency = z.string().refine(isCurrency, 'Pick a currency.');
export const amount = z.string().transform((s, ctx) => {
  try {
    const c = parseAmount(s);
    if (c <= 0) throw new SplitError('Enter an amount above 0.');
    return c;
  } catch (e) {
    ctx.addIssue({ code: 'custom', message: e instanceof SplitError ? e.message : 'Enter an amount.' });
    return z.NEVER;
  }
});
export const repeat = z.enum(['none', 'month-day', 'month-weekday', 'month-last', 'year']);

export function fields(form: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (typeof v === 'string' && !(k in out)) out[k] = v;
  return out;
}

export function fail(error: z.ZodError): FormState {
  return { error: error.issues[0]?.message ?? 'Please check the form.' };
}

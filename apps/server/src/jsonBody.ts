import { validator } from 'hono/validator';
import type { z } from 'zod';

/** A request's JSON body as `schema` reads it, answering 400 with what it finds wrong. */
export const jsonBody = <S extends z.ZodType>(schema: S) =>
  validator('json', (body, c) => {
    const { data, error } = schema.safeParse(body);
    return error ? c.json({ issues: error.issues }, 400) : (data as z.output<S>);
  });

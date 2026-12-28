import type { z } from 'zod';

/**
 * A type with everything that assignability forgives made visible: each property says
 * whether it is optional, so one that only one side has is a difference.
 */
type Explicit<T> = T extends readonly (infer Item)[]
  ? Explicit<Item>[]
  : T extends object
    ? {
        -readonly [K in keyof T]-?: Record<never, never> extends Pick<T, K>
          ? { optional: Explicit<Exclude<T[K], undefined>> }
          : { required: Explicit<T[K]> };
      }
    : T;

type Same<A, B> = [Explicit<A>, Explicit<B>] extends [Explicit<B>, Explicit<A>] ? true : false;

/**
 * Returns the schema it is given, which does not compile unless it reads exactly `T`:
 * the same properties, the same ones optional and the same values. The types are
 * core's, so this is what makes a change there fail here until the schema follows.
 */
export const inStepWith =
  <T>() =>
  <S extends z.ZodType>(
    schema: S & (Same<z.infer<S>, T> extends true ? unknown : 'The schema and the type differ'),
  ): S =>
    schema;

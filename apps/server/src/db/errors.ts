/** What Postgres said of a query it refused, which Drizzle wraps in an error of its own. */
export const databaseError = (error: unknown) =>
  (error as { cause?: { code?: string; constraint?: string } }).cause ?? {};

const FOREIGN_KEY_VIOLATION = '23503';

/** Whether something was being added to a tournament, or a division, that has just been removed. */
export function parentRemoved(error: unknown): boolean {
  const { code, constraint = '' } = databaseError(error);
  return code === FOREIGN_KEY_VIOLATION && /_(tournaments|divisions)_id_fk$/.test(constraint);
}

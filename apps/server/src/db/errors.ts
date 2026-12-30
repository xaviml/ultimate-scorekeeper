/** What Postgres said of a query it refused, which Drizzle wraps in an error of its own. */
export const databaseError = (error: unknown) =>
  (error as { cause?: { code?: string; constraint?: string } }).cause ?? {};

const FOREIGN_KEY_VIOLATION = '23503';

/** Whether a query needed a row of one of these tables that has just been removed. */
function referenceRemoved(error: unknown, tables: RegExp): boolean {
  const { code, constraint = '' } = databaseError(error);
  return code === FOREIGN_KEY_VIOLATION && tables.test(constraint);
}

/** Whether something was being added to a tournament, or a division, that has just been removed. */
export const parentRemoved = (error: unknown) =>
  referenceRemoved(error, /_(tournaments|divisions)_id_fk$/);

/** Whether something was being given to an organizer whose account has just been deleted. */
export const accountRemoved = (error: unknown) => referenceRemoved(error, /_users_id_fk$/);

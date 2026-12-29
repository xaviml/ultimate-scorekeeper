/*
 * Apart from the schemas so that the app can use it without carrying Zod.
 */
/** How many events one request can carry. A two-hour game with every pass is about 1,300. */
export const MAX_EVENTS_PER_REQUEST = 200;

/*
 * How long the texts of tournament mode can be, and how early its dates. Apart from the schemas
 * so that the app's form can use them without carrying Zod.
 */
export const TOURNAMENT_NAME_MAX = 100;
export const TOURNAMENT_VENUE_MAX = 200;
export const DIVISION_NAME_MAX = 50;
export const SCOREKEEPER_NAME_MAX = 60;
export const TOURNAMENT_FIRST_DAY = '2000-01-01';
/** The longest address email can carry. */
export const EMAIL_MAX = 254;
/** As long as the setup screen lets a field's name be. */
export const FIELD_NAME_MAX = 20;

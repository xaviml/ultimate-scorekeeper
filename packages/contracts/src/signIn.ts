import { z } from 'zod';

/** What `GET /api/sign-in-methods` answers: the ways this server lets an organizer in. */
export const signInMethodsSchema = z.object({ google: z.boolean(), email: z.boolean() });

export type SignInMethods = z.infer<typeof signInMethodsSchema>;

/** The languages emails are written in, which are the app's. */
export const emailLanguageSchema = z.enum(['en', 'es', 'ca']);

export type EmailLanguage = z.infer<typeof emailLanguageSchema>;

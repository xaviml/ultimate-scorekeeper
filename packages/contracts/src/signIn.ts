import { z } from 'zod';

/** What `GET /api/sign-in-methods` answers: the ways this server lets an organizer in. */
export const signInMethodsSchema = z.object({ google: z.boolean(), email: z.boolean() });

export type SignInMethods = z.infer<typeof signInMethodsSchema>;

/** What the link of a sign-in email carries, sent to `POST /api/sign-in-code` to see its code. */
export const signInLinkSchema = z.object({ token: z.string().max(2000) });

/** The code a link shows, and the address it signs in. */
export const signInCodeSchema = z.object({ email: z.string(), code: z.string() });

export type SignInCode = z.infer<typeof signInCodeSchema>;

/** The languages emails are written in, which are the app's. */
export const emailLanguageSchema = z.enum(['en', 'es', 'ca']);

export type EmailLanguage = z.infer<typeof emailLanguageSchema>;

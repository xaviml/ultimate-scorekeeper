import { z } from 'zod';

/** What `GET /api/sign-in-methods` answers: the ways this server lets an organizer in. */
export const signInMethodsSchema = z.object({ google: z.boolean(), email: z.boolean() });

export type SignInMethods = z.infer<typeof signInMethodsSchema>;

/** What the app sends along when it asks for a sign-in link: the language to write the email in. */
export const signInEmailMetadataSchema = z.object({ language: z.enum(['en', 'es', 'ca']) });

export type SignInEmailMetadata = z.infer<typeof signInEmailMetadataSchema>;

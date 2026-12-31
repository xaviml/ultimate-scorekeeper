import { signInEmailMetadataSchema, type SignInMethods } from '@scorekeeper/contracts';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { magicLink } from 'better-auth/plugins/magic-link';
import type { Database } from './db/connect';
import * as schema from './db/schema';
import { smtpSender } from './email';
import { LINK_MINUTES, signInEmail } from './signInEmail';

/** Whoever a request comes from, once signed in. */
export interface Organizer {
  id: string;
}

export interface SignIn {
  methods: SignInMethods;
  /** Answers everything under `/api/auth`. */
  handler: (request: Request) => Response | Promise<Response>;
  /** The organizer whose session a request carries, or null without a valid one. */
  organizerOf: (request: Request) => Promise<Organizer | null>;
}

/**
 * The app's page that uses a link once its button is pressed. Better Auth's own address uses
 * it as soon as anything fetches it, and mail scanners and link previews do. What that
 * address needs goes after the `#`, which a browser never sends: not even the page's
 * request has the token.
 */
function signInPage(verifyUrl: string): string {
  const { origin, search } = new URL(verifyUrl);
  return `${origin}/sign-in#${search.slice(1)}`;
}

/**
 * How organizers sign in: with Google or with a link sent by email, never with a
 * password. Each way is offered only if `env` has its settings, and neither is
 * without `PUBLIC_URL` and `AUTH_SECRET`: the server runs all the same, because
 * scoring games needs no account.
 */
export function createSignIn(
  db: Database,
  env: NodeJS.ProcessEnv,
  sendEmail = smtpSender(env),
): SignIn {
  const { PUBLIC_URL, AUTH_SECRET, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = env;
  if (!PUBLIC_URL || !AUTH_SECRET) {
    return {
      methods: { google: false, email: false },
      handler: () => new Response(null, { status: 404 }),
      organizerOf: async () => null,
    };
  }

  const google =
    GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET
      ? { clientId: GOOGLE_CLIENT_ID, clientSecret: GOOGLE_CLIENT_SECRET }
      : undefined;

  const auth = betterAuth({
    baseURL: PUBLIC_URL,
    secret: AUTH_SECRET,
    database: drizzleAdapter(db, { provider: 'pg', schema, usePlural: true, transaction: true }),
    advanced: {
      database: { generateId: 'uuid' },
      // The default, except in tests, where it would hide a redirect to another site.
      disableOriginCheck: false,
    },
    // In the database, as the server keeps nothing in memory between requests.
    rateLimit: { enabled: true, storage: 'database' },
    socialProviders: { google },
    plugins: sendEmail
      ? [
          magicLink({
            expiresIn: LINK_MINUTES * 60,
            storeToken: 'hashed',
            sendMagicLink: ({ email, url, metadata }) => {
              const { data } = signInEmailMetadataSchema.safeParse(metadata);
              return sendEmail({
                to: email,
                ...signInEmail(signInPage(url), data?.language ?? 'en'),
              });
            },
          }),
        ]
      : [],
  });

  return {
    methods: { google: google !== undefined, email: sendEmail !== null },
    handler: auth.handler,
    organizerOf: async ({ headers }) => {
      // Extending the session is left to the app's own requests for it: here the new
      // cookie would not reach the browser.
      const session = await auth.api.getSession({ headers, query: { disableRefresh: true } });
      return session && { id: session.user.id };
    },
  };
}

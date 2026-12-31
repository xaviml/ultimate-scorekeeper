import { createHash } from 'node:crypto';
import {
  emailLanguageSchema,
  signInCodeSchema,
  type SignInCode,
  type SignInMethods,
} from '@scorekeeper/contracts';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { symmetricDecrypt, symmetricEncrypt } from 'better-auth/crypto';
import { emailOTP } from 'better-auth/plugins/email-otp';
import type { Database } from './db/connect';
import * as schema from './db/schema';
import { smtpSender } from './email';
import { withinLimit } from './rateLimit';
import { CODE_MINUTES, signInEmail } from './signInEmail';

/** How many codes can be sent to one address in an hour, whoever asks for them. */
export const CODES_PER_HOUR = 10;

/** What the code plugin can do besides signing in. Nothing here has passwords or changes an address. */
const UNUSED_PATHS = [
  '/email-otp/check-verification-otp',
  '/email-otp/verify-email',
  '/email-otp/request-password-reset',
  '/email-otp/reset-password',
  '/email-otp/request-email-change',
  '/email-otp/change-email',
  '/forget-password/email-otp',
];

/** Whoever a request comes from, once signed in. */
export interface Organizer {
  id: string;
}

export interface SignIn {
  methods: SignInMethods;
  /** Answers everything under `/api/auth`. */
  handler: (request: Request) => Response | Promise<Response>;
  /** The code that the link of a sign-in email shows, or null if it no longer works. It is not used up. */
  codeOf: (token: string) => Promise<SignInCode | null>;
  /** The organizer whose session a request carries, or null without a valid one. */
  organizerOf: (request: Request) => Promise<Organizer | null>;
}

/**
 * How organizers sign in: with Google or with a code sent by email, never with a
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
      codeOf: async () => null,
      organizerOf: async () => null,
    };
  }
  const appUrl = PUBLIC_URL.replace(/\/*$/, '');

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
    disabledPaths: UNUSED_PATHS,
    hooks: {
      before: createAuthMiddleware(async ({ path, body }) => {
        if (path !== '/email-otp/send-verification-otp') return;
        if (body?.type !== 'sign-in') throw new APIError('BAD_REQUEST');
        // Each code can be guessed at a few times, so new ones cannot be asked for without
        // end. Better Auth's own limit is by visitor, and one can have many addresses.
        const address = createHash('sha256').update(String(body.email).toLowerCase()).digest('hex');
        if (!(await withinLimit(db, `codes:${address}`, CODES_PER_HOUR, 60 * 60_000)))
          throw new APIError('TOO_MANY_REQUESTS');
      }),
    },
    plugins: sendEmail
      ? [
          emailOTP({
            expiresIn: CODE_MINUTES * 60,
            allowedAttempts: 3,
            rateLimit: { window: 60, max: 5 },
            // Not hashed: with a million codes, a hash is undone by trying them all.
            storeOTP: 'encrypted',
            sendVerificationOTP: async ({ email, otp }, ctx) => {
              const language = ctx?.request?.headers.get('Accept-Language')?.slice(0, 2);
              const { data = 'en' } = emailLanguageSchema.safeParse(language);
              const code: SignInCode = { email, code: otp };
              const token = await symmetricEncrypt({
                key: AUTH_SECRET,
                data: JSON.stringify(code),
              });
              // After the #, which browsers do not send, so it is in no server's log.
              const url = `${appUrl}/sign-in#${token}`;
              await sendEmail({ to: email, ...signInEmail(url, data, appUrl) });
            },
          }),
        ]
      : [],
  });

  return {
    methods: { google: google !== undefined, email: sendEmail !== null },
    handler: auth.handler,
    codeOf: async (token) => {
      const sent = await symmetricDecrypt({ key: AUTH_SECRET, data: token })
        .then((data) => signInCodeSchema.parse(JSON.parse(data)))
        .catch(() => null);
      if (!sent) return null;
      // Another one may have replaced it, and it may have been used or be too old.
      const query = { email: sent.email, type: 'sign-in' as const };
      const { otp } = await auth.api.getVerificationOTP({ query });
      return otp === sent.code ? sent : null;
    },
    organizerOf: async ({ headers }) => {
      // Extending the session is left to the app's own requests for it: here the new
      // cookie would not reach the browser.
      const session = await auth.api.getSession({ headers, query: { disableRefresh: true } });
      return session && { id: session.user.id };
    },
  };
}

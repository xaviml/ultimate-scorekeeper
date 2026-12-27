import type { SignInMethods } from '@scorekeeper/contracts';
import { magicLinkClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';

/** The organizer's session, which the server keeps in a cookie this code cannot read. */
export const authClient = createAuthClient({ plugins: [magicLinkClient()] });

/**
 * The status of the answer to one of the client's requests: 200 if it went well, and 0
 * if none came, which the client throws instead of returning.
 */
export async function statusOf(
  request: Promise<{ error: { status: number } | null }>,
): Promise<number> {
  try {
    return (await request).error?.status ?? 200;
  } catch {
    return 0;
  }
}

/** The ways our server lets an organizer sign in, or null if it does not answer. */
export async function fetchSignInMethods(): Promise<SignInMethods | null> {
  try {
    const res = await fetch('/api/sign-in-methods');
    return res.ok ? ((await res.json()) as SignInMethods) : null;
  } catch {
    return null;
  }
}

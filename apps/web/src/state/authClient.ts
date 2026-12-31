import type { SignInCode, SignInMethods } from '@scorekeeper/contracts';
import { emailOTPClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';

/** The organizer's session, which the server keeps in a cookie this code cannot read. */
export const authClient = createAuthClient({ plugins: [emailOTPClient()] });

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

/** The code a sign-in email's link shows: `gone` if it no longer works, null if no answer came. */
export async function fetchSignInCode(token: string): Promise<SignInCode | 'gone' | null> {
  try {
    const res = await fetch('/api/sign-in-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    if (res.ok) return (await res.json()) as SignInCode;
    // 400 is a link that was cut short.
    return res.status === 404 || res.status === 400 ? 'gone' : null;
  } catch {
    return null;
  }
}

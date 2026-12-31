/**
 * The address a sign-in code has just been sent to. It outlives the page because a phone
 * often drops the tab while its owner is reading the code in the mail app, and coming back
 * to the first step would mean asking for another. The code itself is never stored.
 */
const STORAGE_KEY = 'scorekeeper-sign-in-code';

/** As long as the code works (CODE_MINUTES, in the server's signInEmail.ts). */
const LASTS_MS = 15 * 60_000;

export function rememberCodeSent(email: string): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ email, atMs: Date.now() }));
  } catch {
    // Without storage only a reload loses it.
  }
}

export function codeSentTo(): string | null {
  try {
    const { email, atMs } = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '{}');
    return typeof email === 'string' && Date.now() - atMs < LASTS_MS ? email : null;
  } catch {
    return null;
  }
}

export function forgetCodeSent(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing was stored either.
  }
}

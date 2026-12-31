import type { SignInCode } from '@scorekeeper/contracts';
import type { createApp } from '../app';
import type { Email } from '../email';

/** What the link in an email carries. */
export const tokenIn = (email: Email) => /\/sign-in#(\w+)$/m.exec(email.text)![1]!;

/** Opens the link in an email, as the page it leads to does. */
export const openLink = (server: ReturnType<typeof createApp>, token: string) =>
  server.request('/api/sign-in-code', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });

/** The code that the link in an email shows. */
export async function codeIn(server: ReturnType<typeof createApp>, email: Email) {
  const response = await openLink(server, tokenIn(email));
  return ((await response.json()) as SignInCode).code;
}

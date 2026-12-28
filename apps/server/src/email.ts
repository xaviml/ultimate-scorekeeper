import { createTransport } from 'nodemailer';

export interface Email {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export type SendEmail = (email: Email) => Promise<void>;

/**
 * Sends email over SMTP, which every provider offers, with the `SMTP_*` settings.
 * Null without them: sending email is optional.
 */
export function smtpSender(env: NodeJS.ProcessEnv): SendEmail | null {
  const { SMTP_HOST, SMTP_USER, SMTP_PASSWORD, SMTP_FROM } = env;
  if (!SMTP_HOST || !SMTP_FROM) return null;

  const port = Number(env.SMTP_PORT || 587);
  const transport = createTransport({
    host: SMTP_HOST,
    port,
    // 465 is encrypted from the start. On any other port the connection is
    // upgraded, and the password is never sent if the server cannot do that.
    secure: port === 465,
    requireTLS: Boolean(SMTP_USER),
    auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASSWORD } : undefined,
    // Someone is waiting for the answer. The defaults are of minutes.
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });

  return async (email) => {
    await transport.sendMail({ from: SMTP_FROM, ...email });
  };
}

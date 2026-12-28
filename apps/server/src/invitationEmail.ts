import type { InvitationRequest } from '@scorekeeper/contracts';
import { smtpSender, type Email } from './email';

/** Tells someone they have been invited, and answers whether the email left. */
export type SendInvitation = (invitation: {
  to: string;
  from: string;
  tournament: string;
  language: InvitationRequest['language'];
}) => Promise<boolean>;

const TEXTS = {
  en: {
    subject: 'Invitation to organize a tournament',
    intro: '{from} invites you to organize the tournament “{tournament}” in Ultimate Scorekeeper.',
    button: 'See the invitation',
    note: 'To accept it, sign in with this email address: {to}. If you were not expecting it, ignore this email.',
  },
  es: {
    subject: 'Invitación para organizar un torneo',
    intro: '{from} te invita a organizar el torneo «{tournament}» en Ultimate Scorekeeper.',
    button: 'Ver la invitación',
    note: 'Para aceptarla, inicia sesión con esta dirección de correo: {to}. Si no la esperabas, ignora este correo.',
  },
  ca: {
    subject: 'Invitació per organitzar un torneig',
    intro: '{from} et convida a organitzar el torneig «{tournament}» a Ultimate Scorekeeper.',
    button: 'Veure la invitació',
    note: "Per acceptar-la, inicia la sessió amb aquesta adreça de correu: {to}. Si no l'esperaves, ignora aquest correu.",
  },
} satisfies Record<InvitationRequest['language'], Record<string, string>>;

const escapeHtml = (text: string) =>
  text.replace(/[&<>"]/g, (character) => `&#${character.charCodeAt(0)};`);

/** `url` is the organizers' page, where the invitation is waiting. */
export function invitationEmail(
  url: string,
  { to, from, tournament, language }: Parameters<SendInvitation>[0],
): Email {
  const texts = TEXTS[language];
  const values: Record<string, string> = { to, from, tournament };
  const fill = (text: string) => text.replace(/\{(\w+)\}/g, (_, name: string) => values[name]!);
  const intro = fill(texts.intro);
  const note = fill(texts.note);
  return {
    to,
    subject: texts.subject,
    text: `${intro}\n\n${url}\n\n${note}\n`,
    html: `<p>${escapeHtml(intro)}</p><p><a href="${escapeHtml(url)}">${texts.button}</a></p><p>${escapeHtml(note)}</p>`,
  };
}

/** Sends invitations over SMTP. Where email or the public address is not set up, none leaves. */
export function invitationSender(
  env: NodeJS.ProcessEnv,
  sendEmail = smtpSender(env),
): SendInvitation {
  const { PUBLIC_URL } = env;
  if (!PUBLIC_URL || !sendEmail) return async () => false;
  const url = new URL('organize', PUBLIC_URL.replace(/\/*$/, '/')).href;

  return async (invitation) => {
    try {
      await sendEmail(invitationEmail(url, invitation));
      return true;
    } catch (error) {
      console.error('An invitation could not be emailed', error);
      return false;
    }
  };
}

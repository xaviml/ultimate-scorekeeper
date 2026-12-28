import type { SignInEmailMetadata } from '@scorekeeper/contracts';
import type { Email } from './email';

/** How long a sign-in link works. The emails say it in minutes. */
export const LINK_MINUTES = 15;

const TEXTS = {
  en: {
    subject: 'Sign in to Ultimate Scorekeeper',
    intro: 'Open this link to sign in and organize your tournaments:',
    button: 'Sign in',
    note: `It works once, for ${LINK_MINUTES} minutes. If you did not ask for it, ignore this email.`,
  },
  es: {
    subject: 'Inicia sesión en Ultimate Scorekeeper',
    intro: 'Abre este enlace para iniciar sesión y organizar tus torneos:',
    button: 'Iniciar sesión',
    note: `Funciona una sola vez, durante ${LINK_MINUTES} minutos. Si no lo has pedido, ignora este correo.`,
  },
  ca: {
    subject: 'Inicia la sessió a Ultimate Scorekeeper',
    intro: 'Obre aquest enllaç per iniciar la sessió i organitzar els teus tornejos:',
    button: 'Inicia la sessió',
    note: `Funciona un sol cop, durant ${LINK_MINUTES} minuts. Si no l'has demanat, ignora aquest correu.`,
  },
} satisfies Record<SignInEmailMetadata['language'], Record<string, string>>;

export function signInEmail(
  url: string,
  language: SignInEmailMetadata['language'],
): Omit<Email, 'to'> {
  const { subject, intro, button, note } = TEXTS[language];
  return {
    subject,
    text: `${intro}\n\n${url}\n\n${note}\n`,
    html: `<p>${intro}</p><p><a href="${url.replaceAll('&', '&amp;')}">${button}</a></p><p>${note}</p>`,
  };
}

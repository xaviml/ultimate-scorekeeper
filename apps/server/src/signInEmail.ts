import type { EmailLanguage } from '@scorekeeper/contracts';
import type { Email } from './email';

/** How long a sign-in code works. The emails say it in minutes. */
export const CODE_MINUTES = 15;

const TEXTS = {
  en: {
    title: 'Sign in to Ultimate Scorekeeper',
    intro: `Press the button to see your sign-in code. It works once, for ${CODE_MINUTES} minutes.`,
    button: 'See the code',
    note: 'If you did not ask for this email, ignore it. Do not give the code to anyone.',
  },
  es: {
    title: 'Inicia sesión en Ultimate Scorekeeper',
    intro: `Pulsa el botón para ver tu código. Funciona una sola vez, durante ${CODE_MINUTES} minutos.`,
    button: 'Ver el código',
    note: 'Si no has pedido este correo, ignóralo. No le des el código a nadie.',
  },
  ca: {
    title: 'Inicia la sessió a Ultimate Scorekeeper',
    intro: `Prem el botó per veure el teu codi. Funciona un sol cop, durant ${CODE_MINUTES} minuts.`,
    button: 'Veure el codi',
    note: "Si no has demanat aquest correu, ignora'l. No donis el codi a ningú.",
  },
} satisfies Record<EmailLanguage, Record<string, string>>;

/**
 * `url` is the page that shows the code: the email has a button and not the code itself, so
 * nobody reads it in a notification. `appUrl` is where the app is, for its logo.
 */
export function signInEmail(
  url: string,
  language: EmailLanguage,
  appUrl: string,
): Omit<Email, 'to'> {
  const { title, intro, button, note } = TEXTS[language];
  return {
    subject: title,
    text: `${title}\n\n${intro}\n\n${url}\n\n${note}\n`,
    html: html({ language, title, intro, button, note, url, logo: `${appUrl}/icon-192.png` }),
  };
}

/**
 * Tables and styles on each element, which is what mail programs understand. The colours are
 * the app's (index.css), and the dark ones reach only the programs that read a `<style>`.
 */
const html = (email: Record<string, string>) => `<!doctype html>
<html lang="${email.language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta name="color-scheme" content="light dark">
<title>${email.title}</title>
<style>
@media (prefers-color-scheme: dark) {
  .ground { background: #0a101c !important; }
  .card { background: #141d2e !important; border-color: #2b374f !important; }
  .button { background: #8face0 !important; }
  .label { color: #141d2e !important; }
  .ink { color: #e4e9f2 !important; }
  .quiet { color: #a3adbf !important; }
}
</style>
</head>
<body class="ground" style="margin:0;background:#eceff4">
<table role="presentation" class="ground" width="100%" cellpadding="0" cellspacing="0" style="background:#eceff4;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" class="card" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;background:#ffffff;border:1px solid #d3d9e3;border-radius:12px">
<tr><td align="center" style="padding:40px 24px">
<img src="${email.logo}" width="96" height="96" alt="" style="display:block;border-radius:20px">
<h1 class="ink" style="margin:28px 0 12px;font-size:24px;line-height:30px;color:#101c30">${email.title}</h1>
<p class="ink" style="margin:0 0 28px;font-size:16px;line-height:24px;color:#101c30">${email.intro}</p>
<table role="presentation" cellpadding="0" cellspacing="0">
<tr><td class="button" align="center" style="background:#1f3a6b;border-radius:10px"><a class="label" href="${email.url}" style="display:block;padding:14px 32px;font-size:17px;line-height:22px;font-weight:700;color:#ffffff;text-decoration:none">${email.button}</a></td></tr>
</table>
<p class="quiet" style="margin:32px 0 0;font-size:13px;line-height:20px;color:#5b6678">${email.note}</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;

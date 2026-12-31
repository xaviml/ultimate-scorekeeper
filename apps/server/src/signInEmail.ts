import type { EmailLanguage } from '@scorekeeper/contracts';
import type { Email } from './email';

/** How long a sign-in code works. The emails say it in minutes. */
export const CODE_MINUTES = 15;

const TEXTS = {
  en: {
    subject: '{code} is your code to sign in to Ultimate Scorekeeper',
    title: 'Your sign-in code',
    intro: 'Type it in the app to organize your tournaments:',
    expiry: `It works once, for ${CODE_MINUTES} minutes.`,
    note: 'Do not give it to anyone. If you did not ask for it, ignore this email.',
  },
  es: {
    subject: '{code} es tu código para entrar en Ultimate Scorekeeper',
    title: 'Tu código para iniciar sesión',
    intro: 'Escríbelo en la app para organizar tus torneos:',
    expiry: `Funciona una sola vez, durante ${CODE_MINUTES} minutos.`,
    note: 'No se lo des a nadie. Si no lo has pedido, ignora este correo.',
  },
  ca: {
    subject: '{code} és el teu codi per entrar a Ultimate Scorekeeper',
    title: 'El teu codi per iniciar la sessió',
    intro: "Escriu-lo a l'app per organitzar els teus tornejos:",
    expiry: `Funciona un sol cop, durant ${CODE_MINUTES} minuts.`,
    note: "No el donis a ningú. Si no l'has demanat, ignora aquest correu.",
  },
} satisfies Record<EmailLanguage, Record<string, string>>;

/** `appUrl` is where the app is, for its logo. */
export function signInEmail(
  code: string,
  language: EmailLanguage,
  appUrl: string,
): Omit<Email, 'to'> {
  const { subject, title, intro, expiry, note } = TEXTS[language];
  return {
    subject: subject.replace('{code}', code),
    text: `${title}\n\n${intro}\n\n${code}\n\n${expiry} ${note}\n`,
    html: html({ language, title, intro, code, expiry, note, logo: `${appUrl}/icon-192.png` }),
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
  .code { background: #0a101c !important; border-color: #e6a840 !important; color: #e4e9f2 !important; }
  .ink { color: #e4e9f2 !important; }
  .quiet { color: #a3adbf !important; }
}
</style>
</head>
<body class="ground" style="margin:0;background:#eceff4">
<table role="presentation" class="ground" width="100%" cellpadding="0" cellspacing="0" style="background:#eceff4;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" class="card" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;background:#ffffff;border:1px solid #d3d9e3;border-radius:12px">
<tr><td align="center" style="padding:32px 24px">
<img src="${email.logo}" width="56" height="56" alt="" style="display:block;border-radius:12px">
<p class="quiet" style="margin:12px 0 0;font-size:12px;font-weight:600;letter-spacing:2px;text-transform:uppercase;color:#5b6678">Ultimate Scorekeeper</p>
<h1 class="ink" style="margin:24px 0 8px;font-size:22px;line-height:28px;color:#101c30">${email.title}</h1>
<p class="quiet" style="margin:0 0 24px;font-size:15px;line-height:22px;color:#5b6678">${email.intro}</p>
<table role="presentation" cellpadding="0" cellspacing="0">
<tr><td class="code" align="center" style="padding:16px 14px 16px 24px;background:#eceff4;border-bottom:4px solid #a15c07;border-radius:8px;font-family:Consolas,Menlo,'Courier New',monospace;font-size:38px;line-height:44px;font-weight:700;letter-spacing:10px;color:#1f3a6b">${email.code}</td></tr>
</table>
<p class="ink" style="margin:24px 0 0;font-size:15px;line-height:22px;color:#101c30">${email.expiry}</p>
<p class="quiet" style="margin:8px 0 0;font-size:13px;line-height:19px;color:#5b6678">${email.note}</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;

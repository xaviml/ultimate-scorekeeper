import type { Email } from '../email';

export const linkIn = (email: Email) => /https:\S+/.exec(email.text)![0];

/** Where the button of the page a link opens goes (SignInLinkScreen, in the app). */
export const pressed = (link: string) => link.replace('/sign-in#', '/api/auth/magic-link/verify?');

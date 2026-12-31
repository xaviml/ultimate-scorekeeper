import type { Email } from '../email';

export const codeIn = (email: Email) => /^\d{6}$/m.exec(email.text)![0];

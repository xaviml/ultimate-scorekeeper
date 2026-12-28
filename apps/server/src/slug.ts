import { randomBytes } from 'node:crypto';

const MAX_LENGTH = 60;

/** A name as part of an address: "Torneig d'Estiu 2027" → "torneig-d-estiu-2027". */
export function slugOf(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, MAX_LENGTH)
    .replace(/^-|-$/g, '');
  // A name in another alphabet leaves nothing.
  return slug || 'tournament';
}

/** Tells apart the slugs of two tournaments with the same name. */
export const withRandomEnding = (slug: string) => `${slug}-${randomBytes(3).toString('hex')}`;

import { and, eq } from 'drizzle-orm';
import { UUID } from './access';
import type { Database } from './db/connect';
import { games } from './db/schema';
import type { GameRef } from './gameEvents';
import type { LiveEvents } from './liveEvents';

/** The order to send from: after the last one a viewer got, or the one it asks for. */
function firstWanted(request: Request): number {
  const last = request.headers.get('Last-Event-ID');
  // The header first: on connecting again by itself, the address is still the first one.
  const wanted = last ? Number(last) + 1 : Number(new URL(request.url).searchParams.get('from'));
  return Number.isSafeInteger(wanted) && wanted > 1 ? wanted : 1;
}

/**
 * Answers with a game's events as they happen (see liveEvents.ts), or 404 without such
 * a game in that tournament. It does not check who asks: the route does that first.
 */
export async function streamGame(
  db: Database,
  live: LiveEvents,
  ref: GameRef,
  request: Request,
): Promise<Response> {
  const [game] = UUID.test(ref.gameId)
    ? await db
        .select({ id: games.id })
        .from(games)
        .where(and(eq(games.tournamentId, ref.tournamentId), eq(games.id, ref.gameId)))
    : [];
  if (!game) return new Response(null, { status: 404 });

  // The id as stored, which is what notifications carry.
  return eventStream(live.streamGame({ ...ref, gameId: game.id }, firstWanted(request)));
}

/** Answers with Server-Sent Events. */
export const eventStream = (messages: ReadableStream<Uint8Array>) =>
  new Response(messages, {
    headers: {
      'Content-Type': 'text/event-stream',
      // `no-transform` keeps Caddy and Cloudflare from compressing it, which would
      // hold events back, and the other header keeps nginx from buffering it.
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    },
  });

import { Client } from 'pg';
import type { OpenListener } from '../liveEvents';

/**
 * The connection that listens for new events, apart from the pool's. It needs a direct
 * connection to Postgres, or a pooler in session mode: through one in transaction mode
 * `LISTEN` succeeds and nothing ever arrives.
 */
export const pgListener =
  (connectionString: string): OpenListener =>
  async (onLost) => {
    const client = new Client({
      connectionString,
      keepAlive: true,
      connectionTimeoutMillis: 10_000,
      query_timeout: 10_000,
    });
    const handlers = new Map<string, (payload: string) => void>();
    client.on('notification', ({ channel, payload }) => handlers.get(channel)?.(payload ?? ''));
    client.on('error', onLost);
    client.on('end', () => onLost());
    await client.connect();

    return {
      async listen(channel, onPayload) {
        handlers.set(channel, onPayload);
        await client.query(`LISTEN ${client.escapeIdentifier(channel)}`);
      },
      close: () => client.end(),
    };
  };

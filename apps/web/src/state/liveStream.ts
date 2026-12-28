/** How long the server may be silent, against its heartbeat every 15 s, before giving up. */
const SILENCE_MS = 40_000;
/** The first and the longest wait before asking again after being turned away. */
const RETRY_MS = 2_000;
const MAX_RETRY_MS = 30_000;

export interface LiveStreamHandlers {
  /** What to do with the data of each type of message (`message` for one without a type). */
  messages: Record<string, (data: string) => void>;
  /** What to add to this device's clock to get the server's, each time it is measured. */
  onClock: (offsetMs: number) => void;
  /** The connection was lost, or it is back. It is always tried again. */
  onConnection: (up: boolean) => void;
  /** Our server says it is not there (404) or asks to sign in (401). It is not tried again. */
  onRefused: (status: 401 | 404) => void;
}

/**
 * A stream of our server's (apps/server/src/liveEvents.ts), connecting again for as long
 * as it takes. `address` is asked for on each connection. Returns how to close it.
 */
export function openLiveStream(
  address: () => string,
  { messages, onClock, onConnection, onRefused }: LiveStreamHandlers,
): () => void {
  let source: EventSource;
  let heardAt = 0;
  let retryMs = RETRY_MS;
  const closing = new AbortController();

  const heard = () => {
    heardAt = Date.now();
    retryMs = RETRY_MS;
    onConnection(true);
  };

  const connect = () => {
    heardAt = Date.now();
    // A message held up on the way only makes it smaller, so the largest offset of a
    // connection is the closest.
    let offset = -Infinity;
    const opened = new EventSource(address());
    source = opened;
    opened.addEventListener('clock', (message: MessageEvent<string>) => {
      heard();
      offset = Math.max(offset, Number(message.data) - Date.now());
      onClock(offset);
    });
    for (const [type, read] of Object.entries(messages)) {
      opened.addEventListener(type, (message: MessageEvent<string>) => {
        heard();
        read(message.data);
      });
    }
    opened.addEventListener('error', () => {
      onConnection(false);
      if (opened.readyState === EventSource.CLOSED) void askWhy();
    });
  };

  /** An EventSource does not say what it was answered, so it is asked for once more. */
  const askWhy = async () => {
    try {
      const response = await fetch(address(), { signal: closing.signal });
      response.body?.cancel().catch(() => {});
      const { status } = response;
      if (closing.signal.aborted || (status !== 401 && status !== 404)) return;
      close();
      onRefused(status);
    } catch {
      /* No answer at all: it goes on trying. */
    }
  };

  connect();
  // The browser connects again after a stream ends or the network drops. It gives up
  // when it is answered with an error, as during a deploy, and it does not notice a
  // connection that has died in silence: both are for this to see to.
  const watch = setInterval(() => {
    const closed = source.readyState === EventSource.CLOSED;
    if (Date.now() - heardAt < (closed ? retryMs : SILENCE_MS)) return;
    if (closed) retryMs = Math.min(retryMs * 2, MAX_RETRY_MS);
    source.close();
    connect();
  }, 1000);

  const close = () => {
    closing.abort();
    clearInterval(watch);
    source.close();
  };
  return close;
}

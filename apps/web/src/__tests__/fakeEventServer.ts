import { MAX_EVENTS_PER_REQUEST, type EventBatchAnswer } from '@scorekeeper/contracts';
import type { GameEvent } from '@scorekeeper/core';
import type { DeliverEvents } from '../state/eventOutbox';

/** How a request goes wrong: it never arrives, its answer is lost, it hangs, or a status. */
type Trouble = 'down' | 'answerLost' | 'hangs' | number;

/** One game on a server that follows the rules of `appendEvents` (apps/server/src/gameEvents.ts). */
export class FakeEventServer {
  events: GameEvent[] = [];
  control = 1;
  removed = false;
  /** Orders of an event the server cannot read. */
  unreadable: number | null = null;
  /** With more than these a request is too large, and answered 413. */
  maxEvents = Infinity;
  /** What happens to every request until it is changed. */
  trouble: Trouble | null = null;
  /** The orders of each request, as first–last. */
  requests: string[] = [];
  inFlight = 0;
  mostInFlight = 0;

  /** Takes 100 ms to answer. */
  deliver: DeliverEvents = async (batch) => {
    const { trouble } = this;
    const sent = JSON.parse(JSON.stringify(batch)) as GameEvent[];
    this.requests.push(`${sent[0].order}-${sent[sent.length - 1].order}`);
    this.mostInFlight = Math.max(this.mostInFlight, ++this.inFlight);
    try {
      if (trouble === 'hangs') await new Promise(() => {});
      await new Promise((resolve) => setTimeout(resolve, 100));
      if (trouble === 'down') throw new TypeError('Failed to fetch');
      if (typeof trouble === 'number') return { ok: false, status: trouble };
      if (sent.length > this.maxEvents) return { ok: false, status: 413 };
      const data = this.append(sent);
      if (trouble === 'answerLost') throw new TypeError('Failed to fetch');
      return { ok: true, data };
    } finally {
      this.inFlight--;
    }
  };

  append(batch: GameEvent[]): EventBatchAnswer {
    if (batch.length > MAX_EVENTS_PER_REQUEST) throw new Error('Too many events');
    if (this.removed) return { ok: false, reason: 'noSuchGame' };
    if (batch.some((event) => event.order === this.unreadable))
      return { ok: false, reason: 'malformed' };
    const ids = new Set(this.events.map((event) => event.id));
    const added: GameEvent[] = [];
    for (const event of batch) {
      if (ids.has(event.id)) continue;
      if (event.control !== this.control)
        return { ok: false, reason: 'wrongControl', control: this.control };
      const last = this.events.length + added.length;
      if (event.order <= last) return { ok: false, reason: 'orderTaken', order: event.order };
      if (event.order > last + 1) return { ok: false, reason: 'gap', missingFrom: last + 1 };
      ids.add(event.id);
      added.push(event);
    }
    this.events.push(...added);
    return { ok: true, last: this.events.length };
  }
}

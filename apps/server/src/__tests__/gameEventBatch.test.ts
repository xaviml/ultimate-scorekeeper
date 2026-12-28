import {
  MAX_EVENTS_PER_REQUEST,
  eventBatchAnswerSchema,
  eventBatchRequestSchema,
  type EventBatchAnswer,
} from '@scorekeeper/contracts';
import { describe, expect, expectTypeOf, it } from 'vitest';
import type { Appended } from '../gameEvents';

describe('the answer to a batch of events', () => {
  it('is what appendEvents returns', () => {
    // Checked by the compiler: an outcome that only one of them has is a type error.
    expectTypeOf<Appended>().toMatchTypeOf<EventBatchAnswer>();
    expectTypeOf<EventBatchAnswer>().toMatchTypeOf<Appended>();
  });

  it.each<Appended>([
    { ok: true, last: 0 },
    { ok: false, reason: 'noSuchGame' },
    { ok: false, reason: 'malformed' },
    { ok: false, reason: 'newerVersion' },
    { ok: false, reason: 'wrongControl', control: 2 },
    { ok: false, reason: 'gap', missingFrom: 3 },
    { ok: false, reason: 'orderTaken', order: 4 },
  ])('travels whole: %o', (answer) => {
    expect(eventBatchAnswerSchema.parse(answer)).toEqual(answer);
  });

  it('needs what its reason comes with', () => {
    expect(eventBatchAnswerSchema.safeParse({ ok: false, reason: 'gap' }).success).toBe(false);
    expect(eventBatchAnswerSchema.safeParse({ ok: false }).success).toBe(false);
  });
});

describe('a batch of events', () => {
  it('has at least one and no more than the limit', () => {
    const fits = (length: number) =>
      eventBatchRequestSchema.safeParse({ events: Array(length).fill({}) }).success;
    expect([0, 1, MAX_EVENTS_PER_REQUEST, MAX_EVENTS_PER_REQUEST + 1].map(fits)).toEqual([
      false,
      true,
      true,
      false,
    ]);
  });
});

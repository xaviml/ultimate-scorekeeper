import { healthSchema } from '@scorekeeper/contracts';
import { describe, expect, it } from 'vitest';
import { app } from '../app';

describe('GET /health', () => {
  it('answers what the contract says', async () => {
    const response = await app.request('/health');

    expect(response.status).toBe(200);
    expect(healthSchema.parse(await response.json())).toEqual({ status: 'ok' });
  });
});

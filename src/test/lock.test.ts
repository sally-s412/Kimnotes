import { describe, expect, it } from 'vitest';
import { checkPin, makeLockRecord } from '../lib/lock';

describe('private lock PIN', () => {
  it('stores a salted hash, never the PIN, and checks it', async () => {
    const rec = await makeLockRecord('2468');
    expect(JSON.stringify(rec)).not.toContain('2468');
    expect(rec.iter).toBeGreaterThanOrEqual(100_000);
    expect(await checkPin('2468', rec)).toBe(true);
    expect(await checkPin('2469', rec)).toBe(false);
    expect(await checkPin('', rec)).toBe(false);
  });
  it('uses a fresh salt each time', async () => {
    const a = await makeLockRecord('1111');
    const b = await makeLockRecord('1111');
    expect(a.salt).not.toBe(b.salt);
    expect(a.hash).not.toBe(b.hash);
  });
});

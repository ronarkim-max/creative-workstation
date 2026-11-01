import { describe, expect, it } from 'vitest';
import { BRIDGE_SMOKE_VERSION } from './bridge-smoke';

describe('bridge-smoke', () => {
  it('exposes version 1', () => {
    expect(BRIDGE_SMOKE_VERSION).toBe(1);
  });
});

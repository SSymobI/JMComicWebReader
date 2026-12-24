import { describe, expect, it } from 'vitest';

describe('smoke', () => {
  it('runs vitest', () => {
    expect(typeof import.meta.env.MODE).toBe('string');
  });
});

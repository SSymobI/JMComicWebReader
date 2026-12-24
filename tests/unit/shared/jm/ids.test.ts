import { describe, expect, it } from 'vitest';
import { canonicalizeId, isCanonicalId } from '#shared/jm/ids';

describe('jm ids', () => {
  it('canonicalizes safe positive integers and numeric strings', () => {
    expect(canonicalizeId(404884)).toBe('404884');
    expect(canonicalizeId('000404884')).toBe('404884');
    expect(canonicalizeId(' 12 ')).toBe('12');
    expect(canonicalizeId('9007199254740991')).toBe('9007199254740991');
  });

  it.each([
    0,
    '0',
    'abc',
    '-1',
    '1.5',
    '12abc',
    '9007199254740992',
    '',
    null,
    undefined,
    1.2,
  ])(
    'rejects invalid id %j',
    (value) => {
      expect(canonicalizeId(value)).toBeNull();
    },
  );

  it('accepts only canonical strings', () => {
    expect(isCanonicalId('404884')).toBe(true);
    expect(isCanonicalId('9007199254740991')).toBe(true);
    for (const value of [
      '0404884',
      '0',
      ' 1',
      '1 ',
      'abc',
      404884,
      null,
      '9007199254740992',
    ]) {
      expect(isCanonicalId(value)).toBe(false);
    }
  });
});

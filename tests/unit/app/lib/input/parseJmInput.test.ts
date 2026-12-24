import { describe, expect, it } from 'vitest';
import { parseJmInput } from '@/lib/input/parseJmInput';

describe('parseJmInput', () => {
  it.each([
    ['404884', '404884'],
    [' 000404884 ', '404884'],
    ['JM404884', '404884'],
    ['jm404884', '404884'],
    ['JM 404884', '404884'],
    ['jm\t000404884', '404884'],
    ['https://18comic.vip/album/404884/?x=1', '404884'],
    ['https://example.com/album/400222/', '400222'],
    ['https://example.com/albums/400222', '400222'],
    ['https://example.com/photo/413446', '413446'],
    ['https://example.com/photo/413446/?id=1', '413446'],
    ['https://example.com/photos/413446?from=share', '413446'],
    ['https://example.com/album/?id=400222', '400222'],
    ['http://example.com/photo/?id=000413446', '413446'],
  ])('accepts %s', (raw, expected) => {
    expect(parseJmInput(raw)).toEqual({ ok: true, id: expected });
  });

  it.each([
    '',
    '0',
    '000',
    'abc',
    'jm',
    'JM0',
    'JM-404884',
    'https://example.com/search/photos?search_query=404884',
    'https://example.com/album/',
    'https://example.com/album/0',
    'https://example.com/album/abc',
    'https://example.com/album/?id=0',
    'https://example.com/album/1/extra',
    '9007199254740992',
    '404884/1',
    'ftp://example.com/album/1',
    'javascript:alert(1)',
  ])('rejects %s', (raw) => {
    expect(parseJmInput(raw)).toEqual({ ok: false });
  });
});

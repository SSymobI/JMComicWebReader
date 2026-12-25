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

  it.each([
    ['加里奥10分钟5级打20拳打出了63伤害', '1052063'],
    ['148名护士大萝莉115天后会在第1人民医院治疗患者', '1481151'],
    ['太刀侠用了58分钟登龙93次，空了70次', '589370'],
    ['双刀侠在35分钟内搓了0次背，掉下来234次', '350234'],
    ['铳枪侠，在40分钟，消耗超级全弹发射20次，空19次，雌火龙很生气，说了句下次吧就走了', '402019'],
    ['在鸣潮里146抽出了4个6链角色，最后发现抽的是常驻5星，1点星声不剩了', '1464651'],
    ['肝了14天鸣潮发现只有44级，才拿到348星声', '1444348'],
  ])('extracts a JM id from abstract text %s', (raw, expected) => {
    expect(parseJmInput(raw)).toEqual({ ok: true, id: expected });
  });

  it('prefers an explicit JM id inside prose over concatenating other numbers', () => {
    expect(parseJmInput('快看 JM404884 这部作品，评分 9.5，共 20 话')).toEqual({
      ok: true,
      id: '404884',
    });
  });

  it.each([
    '我今年24岁',
    '版本 12',
    '404884/1',
    'abc123',
    'https://example.com/2024/123',
  ])('does not extract an id from non-abstract text %s', (raw) => {
    expect(parseJmInput(raw)).toEqual({ ok: false });
  });
});

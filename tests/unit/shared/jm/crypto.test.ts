import CryptoJS from 'crypto-js';
import { describe, expect, it } from 'vitest';
import { APP_DATA_SECRET, APP_TOKEN_SECRET, DEFAULT_APP_VERSION } from '#shared/jm/constants';
import {
  createToken,
  createTokenParam,
  decodeApiEnvelope,
  decryptApiData,
  md5Hex,
} from '#shared/jm/crypto';

function encryptFixture(data: unknown, ts: number): string {
  const key = CryptoJS.enc.Utf8.parse(md5Hex(`${ts}${APP_DATA_SECRET}`));
  const encrypted = CryptoJS.AES.encrypt(JSON.stringify(data), key, {
    mode: CryptoJS.mode.ECB,
    padding: CryptoJS.pad.Pkcs7,
  });
  return encrypted.ciphertext.toString(CryptoJS.enc.Base64);
}

describe('jm crypto', () => {
  it('computes lowercase md5 hex', () => {
    expect(md5Hex('40488400001.webp')).toBe('e56743e2b6c2d8363eb4b303eb197c60');
    expect(md5Hex('')).toBe('d41d8cd98f00b204e9800998ecf8427e');
  });

  it('creates token and tokenparam', () => {
    expect(createToken(1700000000, APP_TOKEN_SECRET)).toBe(md5Hex(`1700000000${APP_TOKEN_SECRET}`));
    expect(createTokenParam(1700000000, DEFAULT_APP_VERSION)).toBe(`1700000000,${DEFAULT_APP_VERSION}`);
  });

  it('decrypts AES-256-ECB base64 json including Chinese', () => {
    const ts = 1700000000;
    const payload = {
      id: '404884',
      name: '测试漫画',
      nested: { ok: true },
    };
    expect(decryptApiData<typeof payload>(encryptFixture(payload, ts), ts)).toEqual(payload);
  });

  it('throws for malformed ciphertext and wrong key', () => {
    const ts = 1700000000;
    expect(() => decryptApiData('not-base64!!!', ts)).toThrow();
    const encrypted = encryptFixture({ ok: true }, ts);
    expect(() => decryptApiData(encrypted, ts + 1)).toThrow();
  });

  it('decodes plain object envelopes', () => {
    expect(decodeApiEnvelope('{"code":200,"data":{"id":"1"}}', 1)).toEqual({
      status: 'ok',
      data: { id: '1' },
    });
  });

  it('decodes encrypted envelopes', () => {
    const ts = 1700000000;
    const envelope = JSON.stringify({
      code: 200,
      data: encryptFixture({ id: '404884' }, ts),
    });
    expect(decodeApiEnvelope(envelope, ts)).toEqual({
      status: 'ok',
      data: { id: '404884' },
    });
  });

  it.each([
    '{"code":200,"data":[]}',
    '{"code":200,"data":null}',
    '{"code":200,"data":""}',
    '{"code":404}',
    '{"code":404,"data":{"id":"1"}}',
  ])('maps %s to not_found', (text) => {
    expect(decodeApiEnvelope(text, 1)).toEqual({ status: 'not_found' });
  });

  it.each([
    ['not json', 'invalid_json'],
    ['[]', 'invalid_json'],
    ['{"code":500,"data":{"id":"1"}}', 'http_code'],
    ['{"code":500,"data":[]}', 'http_code'],
    ['{"code":200,"data":"bad-cipher"}', 'decrypt_failed'],
    ['{"code":200,"data":123}', 'decrypt_failed'],
    ['{"code":200,"data":[1]}', 'decrypt_failed'],
  ] as const)('maps %s to retryable %s', (text, reason) => {
    expect(decodeApiEnvelope(text, 1)).toEqual({ status: 'retryable', reason });
  });

  it('maps decrypted scalar or non-empty arrays to retryable', () => {
    const ts = 1700000000;
    const scalar = JSON.stringify({
      code: 200,
      data: encryptFixture('text', ts),
    });
    const array = JSON.stringify({
      code: 200,
      data: encryptFixture([
        { id: '1' },
      ], ts),
    });
    const empty = JSON.stringify({
      code: 200,
      data: encryptFixture([], ts),
    });
    expect(decodeApiEnvelope(scalar, ts)).toEqual({ status: 'retryable', reason: 'decrypt_failed' });
    expect(decodeApiEnvelope(array, ts)).toEqual({ status: 'retryable', reason: 'decrypt_failed' });
    expect(decodeApiEnvelope(empty, ts)).toEqual({ status: 'not_found' });
  });
});

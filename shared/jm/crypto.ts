import CryptoJS from 'crypto-js';
import { APP_DATA_SECRET } from './constants';

export type DecodeApiEnvelopeResult
  = | { status: 'ok'; data: unknown }
    | { status: 'not_found' }
    | { status: 'retryable'; reason: 'invalid_json' | 'http_code' | 'decrypt_failed' };

export function md5Hex(input: string): string {
  return CryptoJS.MD5(input).toString(CryptoJS.enc.Hex).toLowerCase();
}

export function createToken(tsSeconds: number, secret: string): string {
  return md5Hex(`${tsSeconds}${secret}`);
}

export function createTokenParam(tsSeconds: number, appVersion: string): string {
  return `${tsSeconds},${appVersion}`;
}

export function decryptApiData<T>(encrypted: string, tsSeconds: number): T {
  const key = CryptoJS.enc.Utf8.parse(md5Hex(`${tsSeconds}${APP_DATA_SECRET}`));
  try {
    const ciphertext = CryptoJS.enc.Base64.parse(encrypted);
    const decrypted = CryptoJS.AES.decrypt(
      { ciphertext } as CryptoJS.lib.CipherParams,
      key,
      { mode: CryptoJS.mode.ECB, padding: CryptoJS.pad.Pkcs7 },
    );
    const plaintext = decrypted.toString(CryptoJS.enc.Utf8);
    if (!plaintext) {
      throw new Error('empty plaintext');
    }
    return JSON.parse(plaintext) as T;
  }
  catch (error) {
    throw new Error('DECRYPT_FAILED', { cause: error });
  }
}

export function decodeApiEnvelope(responseText: string, tsSeconds: number): DecodeApiEnvelopeResult {
  let envelope: unknown;
  try {
    envelope = JSON.parse(responseText);
  }
  catch {
    return { status: 'retryable', reason: 'invalid_json' };
  }
  if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) {
    return { status: 'retryable', reason: 'invalid_json' };
  }
  const outer = envelope as { code?: unknown; data?: unknown };
  if (outer.code === 404) {
    return { status: 'not_found' };
  }
  if (outer.code !== 200) {
    return { status: 'retryable', reason: 'http_code' };
  }
  const data = outer.data;
  if (data == null || data === '') {
    return { status: 'not_found' };
  }
  if (Array.isArray(data)) {
    return data.length === 0
      ? { status: 'not_found' }
      : { status: 'retryable', reason: 'decrypt_failed' };
  }
  if (typeof data === 'string') {
    let decoded: unknown;
    try {
      decoded = decryptApiData<unknown>(data, tsSeconds);
    }
    catch {
      return { status: 'retryable', reason: 'decrypt_failed' };
    }
    if (Array.isArray(decoded)) {
      return decoded.length === 0
        ? { status: 'not_found' }
        : { status: 'retryable', reason: 'decrypt_failed' };
    }
    if (decoded && typeof decoded === 'object') {
      return { status: 'ok', data: decoded };
    }
    return { status: 'retryable', reason: 'decrypt_failed' };
  }
  if (typeof data === 'object') {
    return { status: 'ok', data };
  }
  return { status: 'retryable', reason: 'decrypt_failed' };
}

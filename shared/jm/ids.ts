export function isCanonicalId(value: unknown): value is string {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    return false;
  }
  return Number.isSafeInteger(Number(value));
}

export function canonicalizeId(raw: unknown): string | null {
  if (typeof raw === 'number') {
    return Number.isSafeInteger(raw) && raw > 0
      ? String(raw)
      : null;
  }
  if (typeof raw !== 'string') {
    return null;
  }
  const value = raw.trim();
  if (!/^\d+$/.test(value)) {
    return null;
  }
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0
    ? String(parsed)
    : null;
}

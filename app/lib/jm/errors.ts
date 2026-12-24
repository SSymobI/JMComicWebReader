import type { ApiErrorCode } from '~/types/jm';

export class JmApiError extends Error {
  constructor(
    public code: ApiErrorCode,
    message: string,
    cause?: unknown,
  ) {
    super(message, { cause });
    this.name = 'JmApiError';
  }
}

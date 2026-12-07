import { describe, expect, it } from 'vitest';

import { formatAuthError } from '@/lib/formatAuthError';

describe('formatAuthError (SC-AUTH-16)', () => {
  it('prefers error_description from Error.code structured OAuth payload', () => {
    const err = new Error('[object Object]') as Error & { code: object };
    err.code = {
      error: 'invalid_client',
      error_description: 'Unauthorized',
    };
    expect(formatAuthError(err)).toBe('Unauthorized');
    expect(formatAuthError(err)).not.toBe('[object Object]');
  });

  it('falls back to error when error_description is missing', () => {
    const err = new Error('[object Object]') as Error & { code: object };
    err.code = { error: 'access_denied' };
    expect(formatAuthError(err)).toBe('access_denied');
  });

  it('JSON.stringifies structured code when no string fields', () => {
    const err = new Error('[object Object]') as Error & { code: object };
    err.code = { nested: true, code: 42 };
    expect(formatAuthError(err)).toBe(JSON.stringify({ nested: true, code: 42 }));
  });

  it('uses Error.message when readable', () => {
    expect(formatAuthError(new Error('network down'))).toBe('network down');
  });

  it('passes through cancel string', () => {
    expect(formatAuthError('cancelled')).toBe('cancelled');
  });

  it('reads bare { error, error_description } object', () => {
    expect(
      formatAuthError({
        error: 'invalid_client',
        error_description: 'Client authentication failed',
      }),
    ).toBe('Client authentication failed');
  });
});

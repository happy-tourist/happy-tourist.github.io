import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { client } from '@/boot/colyseus';
import { useAuthStore } from '@/stores/auth';

/* eslint-disable @typescript-eslint/unbound-method */

describe('auth store loginWithGoogle (SC-AUTH-05/16)', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.mocked(client.auth.signInWithProvider).mockReset();
  });

  it('SC-AUTH-16: structured OAuth object → readable auth.error (not [object Object])', async () => {
    const err = new Error('[object Object]') as Error & { code: object };
    err.code = {
      error: 'invalid_client',
      error_description: 'Unauthorized',
    };
    vi.mocked(client.auth.signInWithProvider).mockRejectedValueOnce(err);

    const auth = useAuthStore();
    await expect(auth.loginWithGoogle()).rejects.toBe(err);

    expect(auth.error).toBe('Unauthorized');
    expect(auth.error).not.toBe('[object Object]');
    expect(client.auth.signInWithProvider).toHaveBeenCalledWith('google');
  });

  it('SC-AUTH-05: cancel string lands in auth.error', async () => {
    vi.mocked(client.auth.signInWithProvider).mockRejectedValueOnce('cancelled');

    const auth = useAuthStore();
    await expect(auth.loginWithGoogle()).rejects.toBe('cancelled');
    expect(auth.error).toBe('cancelled');
  });
});

import { afterEach, expect, it, vi } from 'vitest';
import { useAuth } from '../src/stores/auth';
import { loadTokens } from '../src/api/client';

afterEach(() => { localStorage.clear(); vi.unstubAllGlobals(); });
it('does not store tokens while waiting for verification', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
    success: true, data: { verificationRequired: true }
  }))));
  expect(await useAuth.getState().register({ email: 'test@example.invalid' })).toBe('pending');
  expect(loadTokens()).toBeNull();
});

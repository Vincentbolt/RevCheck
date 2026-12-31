import { describe, expect, it, vi, beforeEach } from 'vitest';
import { api, ApiRequestError, errorMessage, saveTokens, loadTokens } from '../src/api/client';

describe('API client', () => {
  beforeEach(() => { localStorage.clear(); vi.restoreAllMocks(); });

  it('stores and loads tokens under the RevCheck key', () => {
    expect(loadTokens()).toBeNull();
    saveTokens({ accessToken: 'a', refreshToken: 'r' });
    expect(loadTokens()).toEqual({ accessToken: 'a', refreshToken: 'r' });
    saveTokens(null);
    expect(loadTokens()).toBeNull();
  });

  it('serialises query parameters and skips empty values', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, data: [], meta: { page: 1, pageSize: 15, total: 0, totalPages: 0 } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await api.get('/orders', { page: 1, q: '', status: undefined, risk: 'HIGH' });
    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toContain('page=1');
    expect(url).toContain('risk=HIGH');
    expect(url).not.toContain('q=');
    expect(url).not.toContain('status=');
  });

  it('turns non-2xx responses into ApiRequestError with the server message', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: false, error: { code: 'INVALID_CREDENTIALS', message: 'Incorrect email or password.' } }), { status: 401 })));
    await expect(api.post('/auth/login', {})).rejects.toMatchObject({ status: 401, error: { code: 'INVALID_CREDENTIALS' } });
    expect(errorMessage(new ApiRequestError(401, { code: 'X', message: 'Boom' }))).toBe('Boom');
    expect(errorMessage('plain')).toBe('Something went wrong');
  });
});

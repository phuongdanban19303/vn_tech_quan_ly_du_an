import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  apiRequest,
  buildAuthenticatedFileUrl,
  clearJwtToken,
  getJwtToken,
  setJwtToken,
  setUnauthorizedHandler
} from './apiClient.js';

describe('apiClient (JWT + ApiResponse<T> envelope)', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    clearJwtToken();
    setUnauthorizedHandler(null);
  });

  afterEach(() => {
    global.fetch = originalFetch;
    clearJwtToken();
    setUnauthorizedHandler(null);
  });

  it('attaches Authorization Bearer JWT and unwraps ApiResponse<T>.data', async () => {
    setJwtToken('hdr.pay.sig');
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({
        success: true,
        status: 200,
        code: 'OK',
        message: 'Thành công',
        data: { id: 'proj-1', code: 'YB04' },
        timestamp: '2026-12-16T10:00:00+07:00'
      })
    });

    const data = await apiRequest('/api/projects');
    expect(data).toEqual({ id: 'proj-1', code: 'YB04' });
    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [, init] = global.fetch.mock.calls[0];
    expect(init.headers.Authorization).toBe('Bearer hdr.pay.sig');
  });

  it('throws structured DomainError with code & message when ApiResponse.success is false', async () => {
    setJwtToken('hdr.pay.sig');
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      headers: { get: () => 'application/json' },
      json: async () => ({
        success: false,
        status: 403,
        code: 'FORBIDDEN',
        message: 'Thao tác này chỉ dành cho Leader dự án.',
        data: null,
        timestamp: '2026-12-16T10:00:00+07:00'
      })
    });

    await expect(apiRequest('/api/projects', { method: 'POST', body: {} }))
      .rejects.toMatchObject({
        message: 'Thao tác này chỉ dành cho Leader dự án.',
        code: 'FORBIDDEN',
        status: 403
      });
  });

  it('clears JWT and calls unauthorized handler on 401', async () => {
    setJwtToken('expired.jwt.token');
    const onUnauth = vi.fn();
    setUnauthorizedHandler(onUnauth);
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      headers: { get: () => 'application/json' },
      json: async () => ({
        success: false,
        status: 401,
        code: 'UNAUTHORIZED',
        message: 'Token đã hết hạn.'
      })
    });

    await expect(apiRequest('/api/auth/me')).rejects.toMatchObject({ status: 401 });
    expect(getJwtToken()).toBeNull();
    expect(onUnauth).toHaveBeenCalledTimes(1);
  });

  it('builds authenticated file URL with ?token= query param for binary streaming', () => {
    setJwtToken('abc.def.ghi');
    expect(buildAuthenticatedFileUrl('/api/files/file-123/content'))
      .toBe('/api/files/file-123/content?token=abc.def.ghi');
  });
});

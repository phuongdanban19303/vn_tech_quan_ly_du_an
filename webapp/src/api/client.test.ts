import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest, getAuthToken, setAuthToken } from './client';

describe('SPEC-028 F2: API Client & JWT handling', () => {
  beforeEach(() => {
    setAuthToken('');
    vi.restoreAllMocks();
  });

  it('đính kèm Authorization Bearer token và unwrap ApiResponse.data', async () => {
    setAuthToken('jwt-token-123');
    expect(getAuthToken()).toBe('jwt-token-123');

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ success: true, data: { items: [1, 2] } })
    } as Response);

    const data = await apiRequest<{ items: number[] }>('/api/daily-tasks');
    expect(data).toEqual({ items: [1, 2] });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/daily-tasks',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer jwt-token-123'
        })
      })
    );
  });

  it('ném lỗi rõ ràng khi API trả lỗi HTTP hoặc success=false', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ success: false, message: 'Phiên đăng nhập hết hạn.' })
    } as Response);

    await expect(apiRequest('/api/auth/me')).rejects.toThrow('Phiên đăng nhập hết hạn.');
  });
});

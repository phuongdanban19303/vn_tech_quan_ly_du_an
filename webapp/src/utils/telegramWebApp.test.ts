import { describe, expect, it, vi } from 'vitest';
import { getTelegramInitData, initTelegramWebApp, isTelegramWebApp } from './telegramWebApp';

describe('SPEC-028 F2: Telegram Mini App SDK helper', () => {
  it('trả về false và chuỗi rỗng khi mở ngoài Telegram', () => {
    expect(isTelegramWebApp({} as Window)).toBe(false);
    expect(getTelegramInitData({} as Window)).toBe('');
  });

  it('gọi ready() + expand() và trả về initData khi mở trong Telegram', () => {
    const ready = vi.fn();
    const expand = vi.fn();
    const fakeWin = {
      Telegram: {
        WebApp: {
          initData: 'query_id=AAH&user=%7B%22id%22%3A123%7D&hash=abc',
          ready,
          expand
        }
      }
    } as unknown as Window;

    expect(isTelegramWebApp(fakeWin)).toBe(true);
    expect(getTelegramInitData(fakeWin)).toContain('query_id=AAH');
    initTelegramWebApp(fakeWin);
    expect(ready).toHaveBeenCalledTimes(1);
    expect(expand).toHaveBeenCalledTimes(1);
  });
});

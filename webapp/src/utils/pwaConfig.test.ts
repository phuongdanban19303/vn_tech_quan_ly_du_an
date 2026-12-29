import { describe, expect, it } from 'vitest';
import { createPwaManifest, shouldBypassServiceWorkerCache } from './pwaConfig';

describe('SPEC-028 F1: PWA manifest & Service Worker safety', () => {
  it('tạo manifest chuẩn standalone với 2 icon 192x192 và 512x512', () => {
    const manifest = createPwaManifest();
    expect(manifest.short_name).toBe('VN Tech');
    expect(manifest.display).toBe('standalone');
    expect(manifest.theme_color).toBe('#2563eb');
    expect(manifest.icons.map((i) => i.sizes)).toEqual(['192x192', '512x512']);
  });

  it('không cache /api/* và /uploads/* trong Service Worker', () => {
    expect(shouldBypassServiceWorkerCache('/api/daily-tasks')).toBe(true);
    expect(shouldBypassServiceWorkerCache('/uploads/file-123.pdf')).toBe(true);
    expect(shouldBypassServiceWorkerCache('/assets/index.js')).toBe(false);
    expect(shouldBypassServiceWorkerCache('')).toBe(true);
  });
});

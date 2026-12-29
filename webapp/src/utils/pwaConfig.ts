export interface PwaIcon {
  src: string;
  sizes: string;
  type: string;
  purpose?: string;
}

export interface PwaManifest {
  name: string;
  short_name: string;
  description: string;
  start_url: string;
  display: 'standalone' | 'fullscreen' | 'minimal-ui' | 'browser';
  background_color: string;
  theme_color: string;
  icons: PwaIcon[];
}

const BYPASS_PREFIXES = ['/api/', '/uploads/'];

export function createPwaManifest(): PwaManifest {
  return {
    name: 'VN Tech — Quản lý Công việc & Dự án',
    short_name: 'VN Tech',
    description: 'Ứng dụng di động quản lý công việc hàng ngày và triển khai dự án VN Tech.',
    start_url: '/',
    display: 'standalone',
    background_color: '#f8fafc',
    theme_color: '#2563eb',
    icons: [
      {
        src: '/icons/icon-192.svg',
        sizes: '192x192',
        type: 'image/svg+xml',
        purpose: 'any maskable'
      },
      {
        src: '/icons/icon-512.svg',
        sizes: '512x512',
        type: 'image/svg+xml',
        purpose: 'any maskable'
      }
    ]
  };
}

export function shouldBypassServiceWorkerCache(pathname: string): boolean {
  if (typeof pathname !== 'string' || pathname.trim() === '') {
    return true;
  }
  const normalized = pathname.trim();
  return BYPASS_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

export interface TelegramWebAppInstance {
  initData?: string;
  initDataUnsafe?: {
    user?: {
      id?: number;
      username?: string;
      first_name?: string;
      last_name?: string;
    };
  };
  ready?: () => void;
  expand?: () => void;
  BackButton?: {
    show?: () => void;
    hide?: () => void;
    onClick?: (cb: () => void) => void;
    offClick?: (cb: () => void) => void;
  };
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebAppInstance;
    };
  }
}

export function getTelegramWebApp(win: Window | undefined = typeof window !== 'undefined' ? window : undefined): TelegramWebAppInstance | null {
  if (!win || !win.Telegram?.WebApp) {
    return null;
  }
  return win.Telegram.WebApp;
}

export function getTelegramInitData(win?: Window): string {
  const webApp = getTelegramWebApp(win);
  if (!webApp || typeof webApp.initData !== 'string') {
    return '';
  }
  return webApp.initData.trim();
}

export function isTelegramWebApp(win?: Window): boolean {
  return getTelegramInitData(win).length > 0;
}

export function initTelegramWebApp(win?: Window): void {
  const webApp = getTelegramWebApp(win);
  if (!webApp) {
    return;
  }
  try {
    webApp.ready?.();
    webApp.expand?.();
  } catch {
    // Ignore errors outside Telegram container
  }
}

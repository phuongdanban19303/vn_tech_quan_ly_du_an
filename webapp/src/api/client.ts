const TOKEN_KEY = 'yb04_webapp_token';
let memoryToken = '';
let onUnauthorizedHandler: (() => void) | null = null;

export function setOnUnauthorized(handler: (() => void) | null): void {
  onUnauthorizedHandler = handler;
}

export function getAuthToken(): string {
  if (memoryToken) return memoryToken;
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(TOKEN_KEY) || '';
    }
  } catch {
    // Ignore storage errors
  }
  return '';
}

export function setAuthToken(token: string): void {
  memoryToken = token || '';
  try {
    if (typeof localStorage !== 'undefined') {
      if (token) {
        localStorage.setItem(TOKEN_KEY, token);
      } else {
        localStorage.removeItem(TOKEN_KEY);
      }
    }
  } catch {
    // Ignore storage errors
  }
}

export async function apiRequest<T = unknown>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined)
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(url, { ...options, headers });
  let payload: { success?: boolean; data?: T; message?: string } = {};
  try {
    payload = await res.json();
  } catch {
    payload = {};
  }

  if (res.status === 401) {
    onUnauthorizedHandler?.();
  }

  if (!res.ok || payload.success === false) {
    throw new Error(payload.message || `Lỗi kết nối (${res.status}).`);
  }

  return (payload.data !== undefined ? payload.data : payload) as T;
}

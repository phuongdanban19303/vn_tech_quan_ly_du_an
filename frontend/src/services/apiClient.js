/**
 * HTTP client for Java 21 + Spring Boot 3 Backend API.
 * - Automatically attaches Authorization: Bearer <jwt>
 * - Unwraps standard ApiResponse<T> envelope ({ success, status, code, message, data, timestamp })
 * - Triggers unauthorized callback on 401
 */

export const JWT_STORAGE_KEY = 'yb04_jwt_token_v1';

let liveMode = false;
let unauthorizedHandler = null;

export function isBackendLiveMode() {
  return liveMode;
}

export function setBackendLiveMode(enabled) {
  liveMode = Boolean(enabled);
}

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = typeof fn === 'function' ? fn : null;
}

export function getJwtToken() {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(JWT_STORAGE_KEY)
      || window.sessionStorage?.getItem(JWT_STORAGE_KEY)
      || null;
  } catch {
    return null;
  }
}

export function setJwtToken(token, remember = true) {
  if (typeof window === 'undefined') return;
  try {
    if (!token) {
      window.localStorage.removeItem(JWT_STORAGE_KEY);
      window.sessionStorage?.removeItem(JWT_STORAGE_KEY);
      return;
    }
    if (remember) {
      window.localStorage.setItem(JWT_STORAGE_KEY, token);
      window.sessionStorage?.removeItem(JWT_STORAGE_KEY);
    } else {
      window.sessionStorage?.setItem(JWT_STORAGE_KEY, token);
      window.localStorage.removeItem(JWT_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota / privacy errors
  }
}

export function clearJwtToken() {
  setJwtToken(null);
}

function getApiBaseUrl() {
  try {
    return import.meta.env?.VITE_API_BASE_URL || '';
  } catch {
    return '';
  }
}

export function buildAuthenticatedFileUrl(fileUrl) {
  if (!fileUrl || typeof fileUrl !== 'string') return null;
  const base = getApiBaseUrl();
  const full = fileUrl.startsWith('http://') || fileUrl.startsWith('https://')
    ? fileUrl
    : `${base}${fileUrl.startsWith('/') ? fileUrl : `/${fileUrl}`}`;
  const token = getJwtToken();
  if (!token) return full;
  if (full.includes('token=')) return full;
  const sep = full.includes('?') ? '&' : '?';
  return `${full}${sep}token=${encodeURIComponent(token)}`;
}

export async function apiRequest(path, options = {}) {
  const {
    method = 'GET',
    body = undefined,
    skipAuth = false,
    headers = {},
    signal = undefined,
    timeoutMs = 15000
  } = options;

  const url = `${getApiBaseUrl()}${path}`;
  const reqHeaders = {
    Accept: 'application/json',
    ...headers
  };

  if (body !== undefined && !(body instanceof FormData)) {
    reqHeaders['Content-Type'] = 'application/json';
  }

  const token = !skipAuth ? getJwtToken() : null;
  if (token) {
    reqHeaders.Authorization = `Bearer ${token}`;
  }

  let controller = null;
  let timer = null;
  let effectiveSignal = signal;
  if (!signal && timeoutMs > 0 && typeof AbortController !== 'undefined') {
    controller = new AbortController();
    effectiveSignal = controller.signal;
    timer = setTimeout(() => controller.abort(), timeoutMs);
  }

  try {
    const response = await fetch(url, {
      method,
      headers: reqHeaders,
      body: body === undefined
        ? undefined
        : (body instanceof FormData ? body : JSON.stringify(body)),
      signal: effectiveSignal
    });

    const contentType = response.headers?.get?.('content-type') || '';
    const isJson = contentType.includes('application/json');
    const payload = isJson ? await response.json() : null;

    if (response.status === 401 && !skipAuth) {
      clearJwtToken();
      if (unauthorizedHandler) {
        unauthorizedHandler(payload?.message || 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
      }
    }

    const isEnvelope = payload && typeof payload === 'object' && typeof payload.success === 'boolean';
    if (!response.ok || (isEnvelope && payload.success === false)) {
      const err = new Error(
        payload?.message || `Yêu cầu thất bại (HTTP ${response.status}).`
      );
      err.status = response.status;
      err.code = payload?.code || 'HTTP_ERROR';
      err.payload = payload;
      throw err;
    }

    return isEnvelope ? payload.data : payload;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function uploadFileToServer(file, relativePath = '') {
  const formData = new FormData();
  formData.append('file', file);
  if (relativePath && String(relativePath).trim()) {
    formData.append('relativePath', String(relativePath).trim());
  }
  return apiRequest('/api/files/upload', {
    method: 'POST',
    body: formData,
    timeoutMs: 60000
  });
}

/**
 * Internal HTTP bridge client talking to Spring Boot `/api/internal/telegram-ai/**`.
 * Never accesses PostgreSQL directly — reuses 100% Backend RBAC and validation.
 */
export function createBackendClient({
  baseUrl,
  internalSecret,
  timeoutMs = 8000,
  fetchImpl = globalThis.fetch
} = {}) {
  const cleanBase = String(baseUrl || '').replace(/\/+$/, '');

  const request = async (method, path, { actorUserId, query, body } = {}) => {
    if (!cleanBase) {
      throw new Error('Thiếu BACKEND_INTERNAL_URL.');
    }
    const url = new URL(`${cleanBase}${path}`);
    if (query && typeof query === 'object') {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== null && String(value).trim() !== '') {
          url.searchParams.set(key, String(value).trim());
        }
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(url.toString(), {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-Internal-Secret': internalSecret || '',
          'X-Actor-User-Id': actorUserId || ''
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal
      });
      const text = await response.text();
      let parsed = null;
      try {
        parsed = text ? JSON.parse(text) : null;
      } catch {
        parsed = { raw: text };
      }
      if (!response.ok) {
        const message = parsed?.message || parsed?.error || `Backend HTTP ${response.status}`;
        throw new Error(message);
      }
      return parsed?.data !== undefined ? parsed.data : parsed;
    } finally {
      clearTimeout(timer);
    }
  };

  return {
    searchEntities: (actorUserId, query, stage) =>
      request('GET', '/api/internal/telegram-ai/search-entities', {
        actorUserId,
        query: { q: query, stage }
      }),
    getEntitySummary: (actorUserId, entityKey) =>
      request('GET', '/api/internal/telegram-ai/entity-summary', {
        actorUserId,
        query: { entityKey }
      }),
    listProjectTasks: (actorUserId, params) =>
      request('GET', '/api/internal/telegram-ai/tasks', {
        actorUserId,
        query: params
      }),
    listDailyTasks: (actorUserId, params) =>
      request('GET', '/api/internal/telegram-ai/daily-tasks', {
        actorUserId,
        query: params
      }),
    listDocuments: (actorUserId, params) =>
      request('GET', '/api/internal/telegram-ai/documents', {
        actorUserId,
        query: params
      }),
    findUsers: (actorUserId, query) =>
      request('GET', '/api/internal/telegram-ai/users', {
        actorUserId,
        query: { q: query }
      })
  };
}

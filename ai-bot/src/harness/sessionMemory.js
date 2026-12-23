const DEFAULT_MAX_MESSAGES = 6;
const DEFAULT_TTL_MS = 30 * 60 * 1000;
const MAX_SESSIONS = 500;
const MAX_ENTRY_CHARS = 500;

/**
 * Sliding-window in-memory conversation memory with strict TTL and message cap.
 * Stores only compact user/assistant text (never raw tool JSON dumps).
 */
export function createSessionMemory({
  maxMessages = DEFAULT_MAX_MESSAGES,
  ttlMs = DEFAULT_TTL_MS,
  now = () => Date.now()
} = {}) {
  const store = new Map();

  const pruneExpired = (currentTime) => {
    for (const [key, entry] of store.entries()) {
      if (currentTime - entry.updatedAt > ttlMs) {
        store.delete(key);
      }
    }
    if (store.size <= MAX_SESSIONS) return;
    const keys = Array.from(store.keys());
    const overflow = store.size - MAX_SESSIONS;
    for (let i = 0; i < overflow; i += 1) {
      store.delete(keys[i]);
    }
  };

  return {
    get(sessionKey) {
      if (!sessionKey) return [];
      const currentTime = now();
      const entry = store.get(sessionKey);
      if (!entry) return [];
      if (currentTime - entry.updatedAt > ttlMs) {
        store.delete(sessionKey);
        return [];
      }
      return entry.messages.map((m) => ({ ...m }));
    },

    append(sessionKey, role, content) {
      if (!sessionKey || (role !== 'user' && role !== 'assistant')) return;
      const text = typeof content === 'string' ? content.trim() : '';
      if (!text) return;

      const currentTime = now();
      pruneExpired(currentTime);
      const safeText = text.length > MAX_ENTRY_CHARS
        ? `${text.slice(0, MAX_ENTRY_CHARS)}...`
        : text;

      const existing = store.get(sessionKey);
      const base = existing && (currentTime - existing.updatedAt <= ttlMs)
        ? existing.messages
        : [];
      const next = [...base, { role, content: safeText }].slice(-maxMessages);
      store.set(sessionKey, { messages: next, updatedAt: currentTime });
    },

    clear(sessionKey) {
      store.delete(sessionKey);
    }
  };
}

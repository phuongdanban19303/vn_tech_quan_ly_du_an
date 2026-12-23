const VALID_PROVIDERS = new Set(['google', 'openai']);
const DEFAULT_PORT = 3100;
const DEFAULT_GOOGLE_MODEL = 'gemini-3.5-flash-lite';
const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';
const DEFAULT_MAX_INPUT_CHARS = 600;
const DEFAULT_MAX_OUTPUT_TOKENS = 450;
const DEFAULT_MAX_STEPS = 4;
const DEFAULT_MAX_HISTORY_MESSAGES = 6;
const DEFAULT_SESSION_TTL_MINUTES = 30;
const DEFAULT_MAX_TURNS_PER_USER_DAY = 50;
const DEFAULT_MAX_TOKENS_PER_USER_DAY = 60000;
const DEFAULT_MAX_TOKENS_PER_DAY_GLOBAL = 500000;
const DEFAULT_REQUEST_TIMEOUT_MS = 20000;
const DEFAULT_BACKEND_TIMEOUT_MS = 8000;

function parsePositiveInt(rawValue, fallback, label) {
  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') {
    return fallback;
  }
  const parsed = Number(rawValue);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${label} phải là số nguyên dương (nhận được "${rawValue}").`);
  }
  return parsed;
}

/**
 * Load and validate runtime configuration for the Telegram AI Harness sidecar.
 * @param {Record<string, string | undefined>} env
 */
export function loadConfig(env = process.env) {
  const safeEnv = env && typeof env === 'object' ? env : {};
  const provider = String(safeEnv.AI_PROVIDER || 'google').trim().toLowerCase();
  if (!VALID_PROVIDERS.has(provider)) {
    throw new Error(`AI_PROVIDER "${provider}" không được hỗ trợ (chỉ hỗ trợ: google, openai).`);
  }

  const defaultModel = provider === 'openai' ? DEFAULT_OPENAI_MODEL : DEFAULT_GOOGLE_MODEL;
  const model = String(safeEnv.AI_MODEL || defaultModel).trim() || defaultModel;

  return {
    port: parsePositiveInt(safeEnv.AI_BOT_PORT, DEFAULT_PORT, 'AI_BOT_PORT'),
    provider,
    model,
    apiKey: String(safeEnv.AI_API_KEY || '').trim(),
    internalSecret: String(safeEnv.TELEGRAM_AI_INTERNAL_SECRET || '').trim(),
    backendInternalUrl: String(safeEnv.BACKEND_INTERNAL_URL || 'http://backend:3001').trim().replace(/\/+$/, ''),
    maxInputChars: parsePositiveInt(safeEnv.AI_MAX_INPUT_CHARS, DEFAULT_MAX_INPUT_CHARS, 'AI_MAX_INPUT_CHARS'),
    maxOutputTokens: parsePositiveInt(safeEnv.AI_MAX_OUTPUT_TOKENS, DEFAULT_MAX_OUTPUT_TOKENS, 'AI_MAX_OUTPUT_TOKENS'),
    maxSteps: parsePositiveInt(safeEnv.AI_MAX_STEPS, DEFAULT_MAX_STEPS, 'AI_MAX_STEPS'),
    maxHistoryMessages: parsePositiveInt(safeEnv.AI_MAX_HISTORY_MESSAGES, DEFAULT_MAX_HISTORY_MESSAGES, 'AI_MAX_HISTORY_MESSAGES'),
    sessionTtlMs: parsePositiveInt(safeEnv.AI_SESSION_TTL_MINUTES, DEFAULT_SESSION_TTL_MINUTES, 'AI_SESSION_TTL_MINUTES') * 60 * 1000,
    maxTurnsPerUserDay: parsePositiveInt(safeEnv.AI_MAX_TURNS_PER_USER_DAY, DEFAULT_MAX_TURNS_PER_USER_DAY, 'AI_MAX_TURNS_PER_USER_DAY'),
    maxTokensPerUserDay: parsePositiveInt(safeEnv.AI_MAX_TOKENS_PER_USER_DAY, DEFAULT_MAX_TOKENS_PER_USER_DAY, 'AI_MAX_TOKENS_PER_USER_DAY'),
    maxTokensPerDayGlobal: parsePositiveInt(safeEnv.AI_MAX_TOKENS_PER_DAY_GLOBAL, DEFAULT_MAX_TOKENS_PER_DAY_GLOBAL, 'AI_MAX_TOKENS_PER_DAY_GLOBAL'),
    requestTimeoutMs: parsePositiveInt(safeEnv.AI_REQUEST_TIMEOUT_MS, DEFAULT_REQUEST_TIMEOUT_MS, 'AI_REQUEST_TIMEOUT_MS'),
    backendTimeoutMs: parsePositiveInt(safeEnv.AI_BACKEND_TIMEOUT_MS, DEFAULT_BACKEND_TIMEOUT_MS, 'AI_BACKEND_TIMEOUT_MS')
  };
}

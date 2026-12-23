const DEFAULT_MAX_OUTPUT_CHARS = 3500;
const MIN_SECRET_LENGTH = 8;

/**
 * Masks any configured secret value and truncates output safely for Telegram.
 * @param {unknown} rawText
 * @param {Array<string | undefined>} secrets
 * @param {number} maxChars
 * @returns {string}
 */
export function sanitizeAgentOutput(rawText, secrets = [], maxChars = DEFAULT_MAX_OUTPUT_CHARS) {
  let output = typeof rawText === 'string' ? rawText.trim() : '';
  if (!output) {
    return 'Mình chưa tạo được câu trả lời phù hợp. Bạn thử hỏi lại cụ thể hơn hoặc dùng /menu nhé.';
  }

  for (const secret of Array.isArray(secrets) ? secrets : []) {
    if (typeof secret !== 'string') continue;
    const trimmed = secret.trim();
    if (trimmed.length < MIN_SECRET_LENGTH) continue;
    output = output.split(trimmed).join('[REDACTED]');
  }

  if (output.length > maxChars) {
    const suffix = '\n… (đã rút gọn)';
    output = `${output.slice(0, Math.max(10, maxChars - suffix.length))}${suffix}`;
  }

  return output;
}

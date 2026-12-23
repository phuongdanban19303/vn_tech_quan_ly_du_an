/**
 * Pure helpers to auto-generate unique sequential business codes (editable by user).
 * Example: generateSequentialCode('SP', ['SP-001', 'SP-009']) -> 'SP-010'
 */

const DEFAULT_PAD_LENGTH = 3;

function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Compute next sequential code `<PREFIX>-<NNN>` that never collides with existingCodes.
 * @param {string} prefix
 * @param {Array<string | null | undefined>} existingCodes
 * @param {{ padLength?: number }} options
 * @returns {string}
 */
export function generateSequentialCode(prefix, existingCodes = [], { padLength = DEFAULT_PAD_LENGTH } = {}) {
  const cleanPrefix = String(prefix || '').trim().toUpperCase().replace(/-+$/, '');
  if (!cleanPrefix) {
    throw new Error('Prefix mã không được để trống.');
  }

  const list = Array.isArray(existingCodes) ? existingCodes : [];
  const matcher = new RegExp(`^${escapeRegExp(cleanPrefix)}-(\\d+)$`, 'i');
  let maxNumber = 0;

  for (const rawCode of list) {
    if (typeof rawCode !== 'string') continue;
    const match = rawCode.trim().match(matcher);
    if (!match) continue;
    const parsed = Number.parseInt(match[1], 10);
    if (Number.isFinite(parsed) && parsed > maxNumber) {
      maxNumber = parsed;
    }
  }

  const nextNumber = maxNumber + 1;
  return `${cleanPrefix}-${String(nextNumber).padStart(padLength, '0')}`;
}

/**
 * Compute next monthly code `<PREFIX>-YYYYMM-<NNN>`.
 * @param {string} prefix
 * @param {Array<string | null | undefined>} existingCodes
 * @param {Date | string} dateInput
 * @param {{ padLength?: number }} options
 * @returns {string}
 */
export function generateMonthlyCode(prefix, existingCodes = [], dateInput = new Date(), options = {}) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  const year = safeDate.getFullYear();
  const month = String(safeDate.getMonth() + 1).padStart(2, '0');
  const cleanPrefix = String(prefix || '').trim().toUpperCase().replace(/-+$/, '');
  return generateSequentialCode(`${cleanPrefix}-${year}${month}`, existingCodes, options);
}

/**
 * Pure Vietnam-timezone (+07:00) datetime-local helpers.
 * Defaults any empty or date-only value to the current local time (HH:mm).
 */

const VN_OFFSET_MS = 7 * 3_600_000;

export const END_OF_DAY_HM = '23:59';

export function nowDatetimeLocalVn(referenceMs = Date.now()) {
  const vn = new Date(referenceMs + VN_OFFSET_MS);
  return vn.toISOString().slice(0, 16);
}

export function endOfDayDatetimeLocalVn(referenceMs = Date.now()) {
  return `${nowDatetimeLocalVn(referenceMs).slice(0, 10)}T${END_OF_DAY_HM}`;
}

export function currentTimeHmVn(referenceMs = Date.now()) {
  return nowDatetimeLocalVn(referenceMs).slice(11, 16);
}

export function toDatetimeLocalVnWithDefault(value, fallbackNow = true) {
  if (!value) {
    return fallbackNow ? nowDatetimeLocalVn() : '';
  }
  const str = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(str)) {
    return str;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return `${str}T${currentTimeHmVn()}`;
  }
  const ms = Date.parse(str);
  if (Number.isNaN(ms)) {
    return fallbackNow ? nowDatetimeLocalVn() : '';
  }
  const vn = new Date(ms + VN_OFFSET_MS);
  return vn.toISOString().slice(0, 16);
}

export function fromDatetimeLocalToIsoVn(localStr) {
  if (!localStr) return null;
  const str = String(localStr).trim();
  if (!str) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return `${str}T${currentTimeHmVn()}:00+07:00`;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(str)) {
    return `${str}:00+07:00`;
  }
  return str;
}

export function formatDateDdMmYyyy(value) {
  if (!value || typeof value !== 'string') {
    return '';
  }
  const local = toDatetimeLocalVnWithDefault(value, false);
  if (!local || local.length < 10) {
    return '';
  }
  const [yyyy, mm, dd] = local.slice(0, 10).split('-');
  if (!yyyy || !mm || !dd) {
    return '';
  }
  return `${dd}/${mm}/${yyyy}`;
}

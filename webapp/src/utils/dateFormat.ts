const VN_TIMEZONE = 'Asia/Ho_Chi_Minh';

export function formatVnDateTime(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const raw = typeof value === 'string' ? value.trim() : '';
  if (typeof value === 'string' && !raw) return '—';

  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split('-');
    return `${d}/${m}/${y}`;
  }

  const parsed = value instanceof Date ? value : new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    return typeof value === 'string' ? raw : '—';
  }

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: VN_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(parsed);

  const map: Record<string, string> = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }
  return `${map.hour}:${map.minute} ${map.day}/${map.month}/${map.year}`;
}

export function formatNotificationMessageDates(message: string | null | undefined): string {
  if (!message) return '';
  return String(message).replace(
    /\b\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?\b/g,
    (match) => formatVnDateTime(match)
  );
}

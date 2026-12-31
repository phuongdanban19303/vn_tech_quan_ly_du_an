import { getAuthToken } from '../api/client';
import type { AttachmentItem, DailyTaskItem } from './taskHelpers';

export interface DailyTicketItem {
  id: string;
  code: string;
  content: string;
  attachments?: AttachmentItem[];
  mentionedUserIds?: string[];
  createdBy?: string;
  createdByName?: string;
  createdAt?: string;
  updatedAt?: string;
  convertedTaskId?: string | null;
  convertedBy?: string | null;
  convertedByName?: string | null;
  convertedAt?: string | null;
}

const IMAGE_EXT_REGEX = /\.(png|jpe?g|gif|webp|bmp|svg|heic)$/i;

export function isImageAttachment(att: AttachmentItem | null | undefined): boolean {
  if (!att) return false;
  if (att.mimeType && att.mimeType.toLowerCase().startsWith('image/')) return true;
  const name = att.fileName || att.originalFileName || '';
  return IMAGE_EXT_REGEX.test(name);
}

export function resolveTicketAttachmentUrl(att: AttachmentItem | null | undefined): string {
  if (!att) return '';
  const raw = att.fileUrl || (att.fileId ? `/api/files/${att.fileId}/content` : '');
  if (!raw) return '';
  if (raw.startsWith('data:') || raw.startsWith('blob:') || raw.startsWith('http://') || raw.startsWith('https://')) {
    return raw;
  }
  const token = getAuthToken();
  if (!token || !raw.startsWith('/api/')) return raw;
  const sep = raw.includes('?') ? '&' : '?';
  return `${raw}${sep}token=${encodeURIComponent(token)}`;
}

export function formatVnShortDateTime(raw?: string): string {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  const vn = new Date(d.getTime() + 7 * 3600 * 1000);
  const hh = String(vn.getUTCHours()).padStart(2, '0');
  const mm = String(vn.getUTCMinutes()).padStart(2, '0');
  const dd = String(vn.getUTCDate()).padStart(2, '0');
  const mo = String(vn.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = vn.getUTCFullYear();
  return `${hh}:${mm} ${dd}/${mo}/${yyyy}`;
}

export function getLinkedTasksForTicket(
  ticket: DailyTicketItem,
  tasks: DailyTaskItem[]
): DailyTaskItem[] {
  if (!ticket || !Array.isArray(tasks)) return [];
  return tasks.filter(
    (t) =>
      (t as DailyTaskItem & { sourceTicketId?: string }).sourceTicketId === ticket.id ||
      (ticket.convertedTaskId && t.id === ticket.convertedTaskId)
  );
}

export function buildCreatorSummary(
  ticket: DailyTicketItem,
  linkedTasks: DailyTaskItem[],
  usersById: Map<string, { fullName?: string }>
): { primaryName: string; othersCount: number; totalTasks: number } {
  const names: string[] = [];
  for (const t of linkedTasks) {
    const uid = t.createdBy || '';
    const name = (uid && usersById.get(uid)?.fullName) || '';
    if (name && !names.includes(name)) {
      names.push(name);
    }
  }
  if (names.length === 0 && ticket.convertedByName) {
    names.push(ticket.convertedByName);
  }
  const primaryName = names[0] || 'Nhân sự';
  const othersCount = Math.max(0, names.length - 1);
  return {
    primaryName,
    othersCount,
    totalTasks: Math.max(linkedTasks.length, ticket.convertedTaskId ? 1 : 0)
  };
}

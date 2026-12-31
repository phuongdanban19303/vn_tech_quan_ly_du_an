import { apiRequest, getAuthToken } from '../api/client';

export interface AttachmentItem {
  id?: string;
  fileId?: string;
  fileName?: string;
  originalFileName?: string;
  fileUrl?: string;
  fileType?: string;
  mimeType?: string;
  storageRef?: string;
  sizeBytes?: number;
  uploadedBy?: string;
  uploadedByName?: string;
  uploadedAt?: string;
}

export interface HandoverDocItem {
  id: string;
  name: string;
  status: 'chua_nhan' | 'da_nhan' | string;
  receivedAt?: string;
  note?: string;
  files?: AttachmentItem[];
}

export interface DailyTaskItem {
  id: string;
  title: string;
  description?: string;
  status: 'backlog' | 'in_progress' | 'completed' | 'cancelled' | string;
  priority?: 'medium' | 'urgent' | string;
  createdDate?: string;
  dueDate?: string;
  assigneeId?: string;
  secondaryAssigneeId?: string;
  assigneeIds?: string[];
  assigneeName?: string;
  secondaryAssigneeName?: string;
  createdBy?: string;
  resultNote?: string;
  attachments?: AttachmentItem[];
  handoverDocs?: HandoverDocItem[];
  sourceTicketId?: string;
  sourceTicketCode?: string;
  sourceTicketContent?: string;
  sourceTicketAttachments?: AttachmentItem[];
}

export function getTaskAssignees(task: DailyTaskItem | null | undefined): string[] {
  if (!task) return [];
  const out: string[] = [];
  if (Array.isArray(task.assigneeIds)) {
    for (const uid of task.assigneeIds) {
      if (uid && !out.includes(uid)) out.push(uid);
    }
  }
  if (task.assigneeId && !out.includes(task.assigneeId)) out.unshift(task.assigneeId);
  if (task.secondaryAssigneeId && !out.includes(task.secondaryAssigneeId)) out.push(task.secondaryAssigneeId);
  return out;
}

export function getTodayIsoVn(): string {
  const vnMs = Date.now() + 7 * 3600 * 1000;
  return new Date(vnMs).toISOString().slice(0, 10);
}

export function toVnDateKey(raw: string | undefined): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return '';
  const vnMs = parsed.getTime() + 7 * 3600 * 1000;
  return new Date(vnMs).toISOString().slice(0, 10);
}

export function isTaskOverdue(task: DailyTaskItem, nowMs = Date.now()): boolean {
  if (!task.dueDate) return false;
  if (task.status === 'completed' || task.status === 'cancelled') return false;
  const dueMs = new Date(task.dueDate).getTime();
  if (Number.isNaN(dueMs)) return false;
  return dueMs < nowMs;
}

export function nowDatetimeLocalVn(): string {
  const vn = new Date(Date.now() + 7 * 3600 * 1000);
  return vn.toISOString().slice(0, 16);
}

export function endOfDayDatetimeLocalVn(): string {
  return `${getTodayIsoVn()}T17:30`;
}

export function toDatetimeLocalVn(raw: string | undefined): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) return trimmed;
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return '';
  return new Date(d.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 16);
}

export function fromDatetimeLocalToIsoVn(localVal: string | undefined): string {
  if (!localVal) return '';
  const trimmed = localVal.trim();
  if (!trimmed) return '';
  if (/[+-]\d{2}:?\d{2}$|Z$/.test(trimmed)) return trimmed;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return `${trimmed}T17:30:00+07:00`;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) return `${trimmed}:00+07:00`;
  return trimmed;
}

export function hasHardCopyAttachment(files: AttachmentItem[] | undefined): boolean {
  return (Array.isArray(files) ? files : []).some(
    (f) =>
      f?.mimeType === 'application/x-hard-copy' ||
      f?.storageRef === 'hardcopy://physical' ||
      f?.fileType === 'HARD_COPY' ||
      f?.fileName === 'Đã nhận (Bản cứng)'
  );
}

export function createHardCopyAttachment(uploadedBy = '', uploadedByName = ''): AttachmentItem {
  const id = `hardcopy-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  return {
    id,
    fileId: id,
    fileType: 'HARD_COPY',
    fileName: 'Đã nhận (Bản cứng)',
    sizeBytes: 0,
    mimeType: 'application/x-hard-copy',
    storageRef: 'hardcopy://physical',
    uploadedBy,
    uploadedByName,
    uploadedAt: new Date().toISOString()
  };
}

export async function uploadTaskFile(file: File): Promise<AttachmentItem> {
  const form = new FormData();
  form.append('file', file);
  const uploaded = await apiRequest<AttachmentItem>('/api/files/upload', {
    method: 'POST',
    body: form
  });
  return {
    ...uploaded,
    id: uploaded.fileId || uploaded.id || `att-${Date.now()}`,
    fileName: uploaded.fileName || file.name,
    sizeBytes: uploaded.sizeBytes || file.size
  };
}

export function openAttachmentFile(att: AttachmentItem): void {
  if (!att) return;
  if (att.storageRef === 'hardcopy://physical' || att.fileType === 'HARD_COPY') return;
  const rawUrl = att.fileUrl || (att.fileId ? `/api/files/${att.fileId}/download` : '');
  if (!rawUrl) return;
  const token = getAuthToken();
  const sep = rawUrl.includes('?') ? '&' : '?';
  const targetUrl = token && rawUrl.startsWith('/api/') ? `${rawUrl}${sep}token=${encodeURIComponent(token)}` : rawUrl;
  window.open(targetUrl, '_blank', 'noopener,noreferrer');
}

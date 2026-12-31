import React, { useEffect, useState } from 'react';
import { CheckCircle2, Copy, FileText, Ticket, X } from 'lucide-react';
import type { AppUser } from '../../contexts/AuthContext';
import {
  type AttachmentItem,
  type DailyTaskItem,
  type HandoverDocItem,
  endOfDayDatetimeLocalVn,
  fromDatetimeLocalToIsoVn,
  getTaskAssignees,
  nowDatetimeLocalVn,
  openAttachmentFile,
  toDatetimeLocalVn
} from '../../utils/taskHelpers';
import {
  type DailyTicketItem,
  formatVnShortDateTime,
  isImageAttachment,
  resolveTicketAttachmentUrl
} from '../../utils/ticketHelpers';
import FileUploadSection from './FileUploadSection';
import HandoverDocsEditor from './HandoverDocsEditor';

interface TaskFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialTask?: DailyTaskItem | null;
  sourceTicket?: DailyTicketItem | null;
  users: Array<AppUser & { active?: boolean }>;
  currentUser: AppUser | null;
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>, options?: { cloneAfterSave?: boolean }) => Promise<void>;
}

export default function TaskFormModal({
  open,
  mode,
  initialTask,
  sourceTicket = null,
  users,
  currentUser,
  onClose,
  onSubmit
}: TaskFormModalProps) {
  const activeUsers = users.filter((u) => u && u.active !== false);
  const isLeader = currentUser?.systemRole === 'LEADER' || currentUser?.role === 'LEADER';
  const canEditMeta = mode === 'create' || isLeader || initialTask?.createdBy === currentUser?.id;

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('medium');
  const [status, setStatus] = useState('backlog');
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [createdDate, setCreatedDate] = useState(nowDatetimeLocalVn());
  const [dueDate, setDueDate] = useState(endOfDayDatetimeLocalVn());
  const [resultNote, setResultNote] = useState('');
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [handoverDocs, setHandoverDocs] = useState<HandoverDocItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setNotice('');
    setError('');
    if (mode === 'edit' && initialTask) {
      setTitle(initialTask.title || '');
      setDescription(initialTask.description || '');
      setPriority(initialTask.priority || 'medium');
      setStatus(initialTask.status || 'backlog');
      setAssigneeIds(getTaskAssignees(initialTask));
      setCreatedDate(toDatetimeLocalVn(initialTask.createdDate) || nowDatetimeLocalVn());
      setDueDate(toDatetimeLocalVn(initialTask.dueDate) || '');
      setResultNote(initialTask.resultNote || '');
      setAttachments(Array.isArray(initialTask.attachments) ? [...initialTask.attachments] : []);
      setHandoverDocs(
        Array.isArray(initialTask.handoverDocs)
          ? initialTask.handoverDocs.map((d, idx) => ({
              id: d.id || `hdoc-${idx + 1}`,
              name: d.name || '',
              status: d.status === 'da_nhan' ? 'da_nhan' : 'chua_nhan',
              receivedAt: toDatetimeLocalVn(d.receivedAt) || '',
              note: d.note || '',
              files: Array.isArray(d.files) ? [...d.files] : []
            }))
          : []
      );
    } else {
      setTitle('');
      setDescription('');
      setPriority('medium');
      setStatus('backlog');
      setAssigneeIds([]);
      setCreatedDate(nowDatetimeLocalVn());
      setDueDate(endOfDayDatetimeLocalVn());
      setResultNote('');
      setAttachments([]);
      setHandoverDocs([]);
    }
  }, [open, mode, initialTask]);

  if (!open) return null;

  const effectiveTicketCode = sourceTicket?.code || initialTask?.sourceTicketCode || '';
  const effectiveTicketContent = sourceTicket?.content || initialTask?.sourceTicketContent || '';
  const effectiveTicketAttachments =
    (sourceTicket?.attachments && sourceTicket.attachments.length > 0
      ? sourceTicket.attachments
      : initialTask?.sourceTicketAttachments) || [];

  const buildPayload = () => ({
    title: title.trim(),
    description: description.trim(),
    priority,
    status,
    assigneeIds,
    assigneeId: assigneeIds[0] || '',
    secondaryAssigneeId: assigneeIds[1] || '',
    createdDate: fromDatetimeLocalToIsoVn(createdDate),
    dueDate: fromDatetimeLocalToIsoVn(dueDate),
    ...(mode === 'edit' ? { resultNote: resultNote.trim() } : {}),
    ...(sourceTicket
      ? {
          sourceTicketId: sourceTicket.id,
          sourceTicketCode: sourceTicket.code,
          sourceTicketContent: sourceTicket.content || '',
          sourceTicketAttachments: Array.isArray(sourceTicket.attachments) ? sourceTicket.attachments : []
        }
      : {}),
    attachments,
    handoverDocs: handoverDocs.map((d) => ({
      id: d.id,
      name: (d.name || '').trim(),
      status: d.status === 'da_nhan' ? 'da_nhan' : 'chua_nhan',
      receivedAt: d.receivedAt ? fromDatetimeLocalToIsoVn(d.receivedAt) : '',
      note: (d.note || '').trim(),
      files: Array.isArray(d.files) ? d.files : []
    }))
  });

  const handleSave = async (cloneAfterSave = false) => {
    if (!title.trim()) {
      setError('Tên công việc không được để trống.');
      return;
    }
    setError('');
    setNotice('');
    setSaving(true);
    try {
      await onSubmit(buildPayload(), { cloneAfterSave });
      if (cloneAfterSave && mode === 'create') {
        setNotice(`Đã lưu và nhân bản "${title.trim()}". Bạn có thể sửa nhanh và tạo tiếp.`);
      } else {
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu công việc.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-center">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSave(false);
        }}
        className="w-full max-w-md bg-white rounded-t-2xl sm:rounded-2xl p-4 space-y-3 max-h-[92vh] overflow-y-auto safe-bottom"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
          <h3 className="text-sm font-bold text-slate-900">
            {mode === 'create' ? 'Thêm Công việc Hàng ngày' : 'Chi tiết & Cập nhật Công việc'}
          </h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-500 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {notice && (
          <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{notice}</span>
          </div>
        )}
        {error && (
          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
            {error}
          </div>
        )}

        {(effectiveTicketCode || effectiveTicketContent || effectiveTicketAttachments.length > 0) && (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-bold text-indigo-800">
                <Ticket className="w-3.5 h-3.5" />
                Ticket liên quan đến công việc
              </span>
              {effectiveTicketCode && (
                <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-bold">
                  {effectiveTicketCode}
                </span>
              )}
            </div>
            {sourceTicket?.createdByName && (
              <div className="text-[11px] text-slate-600">
                Người tạo: <strong className="text-slate-900">{sourceTicket.createdByName}</strong>
                {sourceTicket.createdAt ? ` · ${formatVnShortDateTime(sourceTicket.createdAt)}` : ''}
              </div>
            )}
            {effectiveTicketContent && (
              <div className="rounded-lg bg-white border border-indigo-100 p-2 text-slate-700 whitespace-pre-wrap break-words max-h-28 overflow-y-auto">
                {effectiveTicketContent}
              </div>
            )}
            {effectiveTicketAttachments.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {effectiveTicketAttachments.map((att, idx) => {
                  const isImg = isImageAttachment(att);
                  const url = resolveTicketAttachmentUrl(att);
                  return isImg && url ? (
                    <button
                      key={`st-${idx}`}
                      type="button"
                      onClick={() => openAttachmentFile(att)}
                      className="rounded-lg overflow-hidden border border-indigo-200 cursor-pointer"
                    >
                      <img src={url} alt={att.fileName || 'Ảnh'} className="w-12 h-12 object-cover" />
                    </button>
                  ) : (
                    <button
                      key={`st-${idx}`}
                      type="button"
                      onClick={() => openAttachmentFile(att)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-indigo-200 text-[11px] text-indigo-700 cursor-pointer"
                    >
                      <FileText className="w-3 h-3" />
                      <span className="truncate max-w-[140px]">{att.fileName || 'Tệp'}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Tên công việc *</label>
            <input
              type="text"
              required
              disabled={!canEditMeta}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Nhập tên đầu việc..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Mô tả / Yêu cầu</label>
            <textarea
              aria-label="Mô tả / Yêu cầu"
              rows={2}
              disabled={!canEditMeta}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 disabled:bg-slate-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Mức độ</label>
              <select
                disabled={!canEditMeta}
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-2.5 py-2 bg-white disabled:bg-slate-100"
              >
                <option value="medium">Trung bình</option>
                <option value="urgent">Khẩn cấp</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Trạng thái</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-2.5 py-2 bg-white"
              >
                <option value="backlog">Tồn đọng</option>
                <option value="in_progress">Đang làm</option>
                <option value="completed">Hoàn thành</option>
                <option value="cancelled">Hủy</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Người thực hiện (có thể chọn nhiều người)
            </label>
            <div className="rounded-xl border border-slate-200 p-2 space-y-2 bg-slate-50/70">
              {assigneeIds.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {assigneeIds.map((uid, idx) => {
                    const u = activeUsers.find((item) => item.id === uid) || users.find((item) => item.id === uid);
                    return (
                      <span
                        key={uid}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[11px] font-semibold"
                      >
                        #{idx + 1} {u?.fullName || uid}
                        {(mode === 'create' || isLeader) && (
                          <button
                            type="button"
                            onClick={() => setAssigneeIds((prev) => prev.filter((id) => id !== uid))}
                            className="text-blue-500 hover:text-rose-600 cursor-pointer"
                          >
                            ×
                          </button>
                        )}
                      </span>
                    );
                  })}
                </div>
              )}
              {(mode === 'create' || isLeader) && (
                <select
                  aria-label="Thêm người thực hiện"
                  value=""
                  onChange={(e) => {
                    const uid = e.target.value;
                    if (!uid || assigneeIds.includes(uid)) return;
                    setAssigneeIds((prev) => [...prev, uid]);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="">-- + Thêm người thực hiện --</option>
                  {activeUsers
                    .filter((u) => !assigneeIds.includes(u.id))
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName}
                      </option>
                    ))}
                </select>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Ngày &amp; giờ tạo</label>
              <input
                type="datetime-local"
                disabled={!canEditMeta}
                value={createdDate}
                onChange={(e) => setCreatedDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-2.5 py-2 disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Ngày &amp; giờ kết thúc</label>
              <input
                type="datetime-local"
                disabled={!canEditMeta}
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-2.5 py-2 disabled:bg-slate-100"
              />
            </div>
          </div>

          {mode === 'edit' && (
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Kết quả thực hiện / Ghi chú</label>
              <textarea
                rows={2}
                value={resultNote}
                onChange={(e) => setResultNote(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
          )}

          <FileUploadSection
            label="Tệp đính kèm"
            files={attachments}
            currentUser={currentUser}
            onChange={setAttachments}
          />

          <HandoverDocsEditor
            docs={handoverDocs}
            currentUser={currentUser}
            onChange={setHandoverDocs}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
          {mode === 'create' ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(true)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-blue-200 bg-blue-50 text-blue-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <Copy className="w-3.5 h-3.5" />
              Lưu việc và nhân bản
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Đang lưu...' : mode === 'create' ? 'Tạo công việc' : 'Lưu cập nhật'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, FileText, Image as ImageIcon, Loader2, Paperclip, Send, X } from 'lucide-react';
import type { AppUser } from '../../contexts/AuthContext';
import { type AttachmentItem, uploadTaskFile } from '../../utils/taskHelpers';
import {
  type DailyTicketItem,
  isImageAttachment,
  resolveTicketAttachmentUrl
} from '../../utils/ticketHelpers';
import UserAvatar from '../Common/UserAvatar';

interface TicketComposerSheetProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialTicket?: DailyTicketItem | null;
  users: Array<AppUser & { active?: boolean }>;
  currentUser: AppUser | null;
  onClose: () => void;
  onSubmit: (payload: {
    content: string;
    attachments: AttachmentItem[];
    mentionedUserIds: string[];
  }) => Promise<void>;
}

export default function TicketComposerSheet({
  open,
  mode,
  initialTicket,
  users,
  currentUser,
  onClose,
  onSubmit
}: TicketComposerSheetProps) {
  const activeUsers = useMemo(
    () => users.filter((u) => u && u.active !== false),
    [users]
  );

  const [content, setContent] = useState('');
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [mentionedIds, setMentionedIds] = useState<string[]>([]);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionStartIndex, setMentionStartIndex] = useState<number>(-1);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setError('');
    setMentionQuery(null);
    setMentionStartIndex(-1);
    if (mode === 'edit' && initialTicket) {
      setContent(initialTicket.content || '');
      setAttachments(Array.isArray(initialTicket.attachments) ? [...initialTicket.attachments] : []);
      setMentionedIds(Array.isArray(initialTicket.mentionedUserIds) ? [...initialTicket.mentionedUserIds] : []);
    } else {
      setContent('');
      setAttachments([]);
      setMentionedIds([]);
    }
  }, [open, mode, initialTicket]);

  const mentionCandidates = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.trim().toLowerCase();
    return activeUsers
      .filter((u) => u.id !== currentUser?.id)
      .filter((u) => !q || (u.fullName || '').toLowerCase().includes(q))
      .slice(0, 6);
  }, [activeUsers, currentUser?.id, mentionQuery]);

  if (!open) return null;

  const handleContentChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setContent(val);
    setError('');

    const cursor = e.target.selectionStart ?? val.length;
    const beforeCursor = val.slice(0, cursor);
    const match = beforeCursor.match(/(?:^|\s)@([^\s@]*)$/);
    if (match) {
      setMentionQuery(match[1] || '');
      setMentionStartIndex(cursor - (match[1]?.length || 0) - 1);
    } else {
      setMentionQuery(null);
      setMentionStartIndex(-1);
    }
  };

  const handlePickMention = (picked: AppUser) => {
    const el = textareaRef.current;
    const cursor = el?.selectionStart ?? content.length;
    const start = mentionStartIndex >= 0 ? mentionStartIndex : content.lastIndexOf('@');
    const safeStart = start >= 0 ? start : cursor;
    const insertText = `@${picked.fullName} `;
    const nextContent = `${content.slice(0, safeStart)}${insertText}${content.slice(cursor)}`;
    setContent(nextContent);
    setMentionedIds((prev) => (prev.includes(picked.id) ? prev : [...prev, picked.id]));
    setMentionQuery(null);
    setMentionStartIndex(-1);
    requestAnimationFrame(() => {
      if (textareaRef.current) {
        const nextPos = safeStart + insertText.length;
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(nextPos, nextPos);
      }
    });
  };

  const handleUploadFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    setError('');
    try {
      const uploaded: AttachmentItem[] = [];
      for (const file of Array.from(fileList)) {
        const item = await uploadTaskFile(file);
        uploaded.push({
          ...item,
          mimeType: item.mimeType || file.type || '',
          uploadedBy: currentUser?.id || '',
          uploadedByName: currentUser?.fullName || ''
        });
      }
      setAttachments((prev) => [...prev, ...uploaded]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được tệp lên máy chủ.');
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveAttachment = (idx: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async () => {
    if (!content.trim() && attachments.length === 0) {
      setError('Nhập nội dung hoặc đính kèm ít nhất 1 ảnh / tệp để tạo Ticket.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const finalMentions = new Set<string>(mentionedIds);
      const lowerContent = content.toLowerCase();
      for (const u of activeUsers) {
        if (u.fullName && lowerContent.includes(`@${u.fullName.toLowerCase()}`)) {
          finalMentions.add(u.id);
        }
      }
      await onSubmit({
        content: content.trim(),
        attachments,
        mentionedUserIds: Array.from(finalMentions)
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu Ticket.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-end justify-center"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'edit' ? 'Chỉnh sửa Ticket' : 'Tạo Ticket mới'}
        className="w-full max-w-md bg-white rounded-t-2xl shadow-2xl flex flex-col max-h-[90vh] safe-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              {mode === 'edit' ? `Sửa Ticket ${initialTicket?.code || ''}` : 'Tạo Ticket mới'}
            </h2>
            <p className="text-[11px] text-slate-500">
              Dán tin nhắn, gõ @ để tag đồng nghiệp hoặc chụp ảnh/gửi file.
            </p>
          </div>
          <button
            type="button"
            aria-label="Đóng"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto">
          {error && (
            <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
              {error}
            </div>
          )}

          {mentionCandidates.length > 0 && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-2 space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-indigo-700 px-1">
                Chạm để gắn thẻ (@mention)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {mentionCandidates.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => handlePickMention(u)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white border border-indigo-200 hover:bg-indigo-100 text-xs font-semibold text-slate-800 shadow-xs cursor-pointer"
                  >
                    <UserAvatar name={u.fullName} size="xs" />
                    <span>{u.fullName}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <textarea
            ref={textareaRef}
            rows={4}
            value={content}
            onChange={handleContentChange}
            placeholder="Dán đoạn chat Zalo / ghi chú nhanh (gõ @ để nhắc tên nhân sự)..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 px-3 py-2.5 text-sm text-slate-900 outline-none resize-none"
          />

          {/* 3 nút đính kèm nhanh cho ngón cái */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={uploading}
              onClick={() => cameraInputRef.current?.click()}
              className="flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-200 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-60"
            >
              <Camera className="w-4 h-4 text-blue-600 shrink-0" />
              <span>Chụp ảnh</span>
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={() => galleryInputRef.current?.click()}
              className="flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-200 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-60"
            >
              <ImageIcon className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Chọn ảnh</span>
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-200 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-60"
            >
              <Paperclip className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>Chọn file</span>
            </button>
          </div>

          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              handleUploadFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              handleUploadFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip,.rar,image/*"
            className="hidden"
            onChange={(e) => {
              handleUploadFiles(e.target.files);
              e.target.value = '';
            }}
          />

          {uploading && (
            <div className="flex items-center gap-2 text-xs text-blue-600 font-medium">
              <Loader2 className="w-4 h-4 animate-spin" />
              Đang tải tệp lên...
            </div>
          )}

          {attachments.length > 0 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {attachments.map((att, idx) => {
                const isImg = isImageAttachment(att);
                const url = resolveTicketAttachmentUrl(att);
                return (
                  <div
                    key={`${att.id || att.fileId || att.fileName || idx}-${idx}`}
                    className="relative shrink-0 rounded-xl border border-slate-200 bg-slate-50 overflow-hidden"
                  >
                    {isImg && url ? (
                      <img
                        src={url}
                        alt={att.fileName || 'Ảnh đính kèm'}
                        className="w-20 h-20 object-cover"
                      />
                    ) : (
                      <div className="w-28 h-20 p-2 flex flex-col items-center justify-center text-center gap-1">
                        <FileText className="w-5 h-5 text-indigo-600 shrink-0" />
                        <span className="text-[10px] font-medium text-slate-700 line-clamp-2 break-all">
                          {att.fileName || 'Tệp đính kèm'}
                        </span>
                      </div>
                    )}
                    <button
                      type="button"
                      aria-label="Gỡ tệp"
                      onClick={() => handleRemoveAttachment(idx)}
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-slate-900/75 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t border-slate-100 bg-white">
          <button
            type="button"
            disabled={saving || uploading}
            onClick={handleSave}
            className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition cursor-pointer disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>{mode === 'edit' ? 'Lưu thay đổi' : 'Tạo Ticket'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

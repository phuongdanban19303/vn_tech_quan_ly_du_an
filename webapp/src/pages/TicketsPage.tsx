import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileText,
  Pencil,
  Plus,
  Search,
  Ticket as TicketIcon,
  Trash2,
  X
} from 'lucide-react';
import type { AppUser } from '../contexts/AuthContext';
import {
  type AttachmentItem,
  type DailyTaskItem,
  openAttachmentFile
} from '../utils/taskHelpers';
import {
  type DailyTicketItem,
  buildCreatorSummary,
  formatVnShortDateTime,
  getLinkedTasksForTicket,
  isImageAttachment,
  resolveTicketAttachmentUrl
} from '../utils/ticketHelpers';
import UserAvatar from '../components/Common/UserAvatar';
import TicketComposerSheet from '../components/Tickets/TicketComposerSheet';

interface TicketsPageProps {
  user: AppUser;
  users: Array<AppUser & { active?: boolean }>;
  tickets: DailyTicketItem[];
  tasks: DailyTaskItem[];
  highlightTicketId?: string;
  onCreateTicket: (payload: {
    content: string;
    attachments: AttachmentItem[];
    mentionedUserIds: string[];
  }) => Promise<void>;
  onUpdateTicket: (
    id: string,
    payload: {
      content: string;
      attachments: AttachmentItem[];
      mentionedUserIds: string[];
    }
  ) => Promise<void>;
  onDeleteTicket: (id: string) => Promise<void>;
  onCreateTaskFromTicket: (ticket: DailyTicketItem) => void;
  onOpenTaskDetail?: (task: DailyTaskItem) => void;
}

type TicketFilter = 'all' | 'pending' | 'converted';

function renderContentWithMentions(text: string): React.ReactNode {
  if (!text) return null;
  const parts = text.split(/(@[\p{L}\p{N}_]+(?:\s+[\p{L}\p{N}_]+){0,3})/gu);
  return parts.map((part, idx) =>
    part.startsWith('@') ? (
      <span
        key={idx}
        className="inline-block px-1 py-0.2 rounded bg-indigo-50 text-indigo-700 font-semibold"
      >
        {part}
      </span>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export default function TicketsPage({
  user,
  users,
  tickets,
  tasks,
  highlightTicketId = '',
  onCreateTicket,
  onUpdateTicket,
  onDeleteTicket,
  onCreateTaskFromTicket,
  onOpenTaskDetail
}: TicketsPageProps) {
  const isLeader = user?.systemRole === 'LEADER' || user?.role === 'LEADER';
  const [filter, setFilter] = useState<TicketFilter>('all');
  const [search, setSearch] = useState('');
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingTicket, setEditingTicket] = useState<DailyTicketItem | null>(null);
  const [viewingTasksTicket, setViewingTasksTicket] = useState<DailyTicketItem | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string>('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [deletingId, setDeletingId] = useState<string>('');

  const usersById = useMemo(() => {
    const map = new Map<string, AppUser>();
    for (const u of users) {
      if (u?.id) map.set(u.id, u);
    }
    return map;
  }, [users]);

  const enriched = useMemo(() => {
    return tickets.map((ticket) => {
      const linkedTasks = getLinkedTasksForTicket(ticket, tasks);
      const isConverted = linkedTasks.length > 0 || Boolean(ticket.convertedTaskId);
      return { ticket, linkedTasks, isConverted };
    });
  }, [tickets, tasks]);

  const counts = useMemo(() => {
    let pending = 0;
    let converted = 0;
    for (const item of enriched) {
      if (item.isConverted) converted += 1;
      else pending += 1;
    }
    return { all: enriched.length, pending, converted };
  }, [enriched]);

  const visibleItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter(({ ticket, isConverted }) => {
      if (filter === 'pending' && isConverted) return false;
      if (filter === 'converted' && !isConverted) return false;
      if (!q) return true;
      const inCode = (ticket.code || '').toLowerCase().includes(q);
      const inContent = (ticket.content || '').toLowerCase().includes(q);
      const inCreator = (ticket.createdByName || '').toLowerCase().includes(q);
      return inCode || inContent || inCreator;
    });
  }, [enriched, filter, search]);

  useEffect(() => {
    if (!highlightTicketId) return;
    const el = document.getElementById(`mobile-ticket-${highlightTicketId}`);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightTicketId, visibleItems.length]);

  const handleConfirmDelete = async (ticket: DailyTicketItem) => {
    if (deletingId) return;
    if (typeof window !== 'undefined' && !window.confirm(`Xóa Ticket ${ticket.code}?`)) {
      return;
    }
    setDeletingId(ticket.id);
    try {
      await onDeleteTicket(ticket.id);
    } finally {
      setDeletingId('');
    }
  };

  return (
    <div className="space-y-3 pb-16">
      {/* Thanh tìm kiếm + lọc chip */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm mã ticket, nội dung, người tạo..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:border-blue-500 outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {[
            { id: 'all' as TicketFilter, label: `Tất cả (${counts.all})` },
            { id: 'pending' as TicketFilter, label: `Chưa tạo việc (${counts.pending})` },
            { id: 'converted' as TicketFilter, label: `Đã tạo việc (${counts.converted})` }
          ].map((chip) => {
            const active = filter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilter(chip.id)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Danh sách Ticket 1 cột auto-fit */}
      {visibleItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center space-y-2">
          <div className="w-11 h-11 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
            <TicketIcon className="w-5 h-5" />
          </div>
          <div className="text-sm font-bold text-slate-800">Chưa có Ticket nào</div>
          <p className="text-xs text-slate-500">
            Chạm nút <strong>+</strong> ở góc dưới phải để dán tin nhắn, chụp ảnh hoặc gửi file ngay.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleItems.map(({ ticket, linkedTasks, isConverted }) => {
            const canEditOrDelete = isLeader || ticket.createdBy === user?.id;
            const attachments = Array.isArray(ticket.attachments) ? ticket.attachments : [];
            const imageAtts = attachments.filter(isImageAttachment);
            const docAtts = attachments.filter((a) => !isImageAttachment(a));
            const creatorSummary = isConverted
              ? buildCreatorSummary(ticket, linkedTasks, usersById)
              : null;
            const isHighlighted = highlightTicketId === ticket.id;
            const isLong = (ticket.content || '').length > 180;
            const isExpanded = Boolean(expandedIds[ticket.id]);

            return (
              <article
                id={`mobile-ticket-${ticket.id}`}
                key={ticket.id}
                className={`rounded-2xl border bg-white p-3.5 shadow-xs space-y-2.5 transition ${
                  isHighlighted
                    ? 'border-indigo-400 ring-2 ring-indigo-200'
                    : isConverted
                    ? 'border-slate-200/90 opacity-85'
                    : 'border-slate-200'
                }`}
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <UserAvatar name={ticket.createdByName || 'NS'} size="md" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {ticket.createdByName || 'Nhân sự'}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-mono font-semibold text-slate-600">
                          {ticket.code}
                        </span>
                        {isConverted && creatorSummary && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-semibold text-emerald-700">
                            <CheckCircle2 className="w-3 h-3" />
                            {creatorSummary.totalTasks} việc
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {formatVnShortDateTime(ticket.createdAt)}
                      </div>
                    </div>
                  </div>

                  {canEditOrDelete && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`Sửa ${ticket.code}`}
                        onClick={() => {
                          setEditingTicket(ticket);
                          setComposerOpen(true);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Xóa ${ticket.code}`}
                        disabled={deletingId === ticket.id}
                        onClick={() => handleConfirmDelete(ticket)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Nội dung text */}
                {ticket.content && (
                  <div className="text-[13px] leading-relaxed text-slate-800 whitespace-pre-wrap break-words">
                    <div className={!isExpanded && isLong ? 'line-clamp-4' : ''}>
                      {renderContentWithMentions(ticket.content)}
                    </div>
                    {isLong && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedIds((prev) => ({ ...prev, [ticket.id]: !prev[ticket.id] }))
                        }
                        className="mt-0.5 text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
                      >
                        {isExpanded ? 'Thu gọn' : 'Xem thêm'}
                      </button>
                    )}
                  </div>
                )}

                {/* Lưới ảnh đính kèm */}
                {imageAtts.length > 0 && (
                  <div
                    className={`grid gap-1.5 ${
                      imageAtts.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                    }`}
                  >
                    {imageAtts.slice(0, 4).map((img, idx) => {
                      const url = resolveTicketAttachmentUrl(img);
                      const remaining = imageAtts.length - 4;
                      return (
                        <button
                          key={`${img.id || img.fileId || idx}`}
                          type="button"
                          onClick={() => url && setLightboxUrl(url)}
                          className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100 cursor-pointer group"
                        >
                          <img
                            src={url}
                            alt={img.fileName || 'Ảnh ticket'}
                            className={`w-full object-cover ${
                              imageAtts.length === 1 ? 'max-h-64' : 'h-32'
                            }`}
                          />
                          {idx === 3 && remaining > 0 && (
                            <div className="absolute inset-0 bg-slate-900/55 flex items-center justify-center text-white text-base font-bold">
                              +{remaining}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Danh sách tệp Word/PDF/Excel */}
                {docAtts.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {docAtts.map((doc, idx) => (
                      <button
                        key={`${doc.id || doc.fileId || idx}`}
                        type="button"
                        onClick={() => openAttachmentFile(doc)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-blue-50 text-[11px] font-medium text-slate-700 max-w-full cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <span className="truncate">{doc.fileName || 'Tệp đính kèm'}</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Footer trạng thái tạo công việc */}
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  {isConverted && creatorSummary && (
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 text-xs text-slate-600">
                        <UserAvatar name={creatorSummary.primaryName} size="xs" />
                        <span className="truncate">
                          Đã tạo công việc bởi{' '}
                          <strong className="text-emerald-700">
                            {creatorSummary.primaryName}
                            {creatorSummary.othersCount > 0
                              ? ` và ${creatorSummary.othersCount} người khác`
                              : ''}
                          </strong>
                        </span>
                      </div>
                      <button
                        type="button"
                        aria-label={`Xem công việc đã tạo từ ${ticket.code}`}
                        onClick={() => setViewingTasksTicket(ticket)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 shrink-0 cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => onCreateTaskFromTicket(ticket)}
                    className={`w-full py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      isConverted
                        ? 'bg-amber-300 hover:bg-amber-400 text-amber-950'
                        : 'bg-blue-600 hover:bg-blue-700 text-white'
                    }`}
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isConverted ? 'Tạo tiếp công việc' : 'Tạo công việc'}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Nút nổi FAB tạo nhanh Ticket 1 chạm */}
      <button
        type="button"
        aria-label="Tạo Ticket mới"
        onClick={() => {
          setEditingTicket(null);
          setComposerOpen(true);
        }}
        className="fixed bottom-20 right-4 z-30 w-14 h-14 rounded-full bg-blue-600 hover:bg-blue-700 active:scale-95 text-white shadow-xl flex items-center justify-center cursor-pointer"
      >
        <Plus className="w-7 h-7" />
      </button>

      {/* Bottom Sheet Tạo / Sửa Ticket */}
      <TicketComposerSheet
        open={composerOpen}
        mode={editingTicket ? 'edit' : 'create'}
        initialTicket={editingTicket}
        users={users}
        currentUser={user}
        onClose={() => {
          setComposerOpen(false);
          setEditingTicket(null);
        }}
        onSubmit={async (payload) => {
          if (editingTicket) {
            await onUpdateTicket(editingTicket.id, payload);
          } else {
            await onCreateTicket(payload);
          }
        }}
      />

      {/* Bottom Sheet danh sách công việc đã tạo từ Ticket */}
      {viewingTasksTicket && (() => {
        const linked = getLinkedTasksForTicket(viewingTasksTicket, tasks);
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/50 flex items-end justify-center"
            onClick={() => setViewingTasksTicket(null)}
          >
            <div
              className="w-full max-w-md bg-white rounded-t-2xl p-4 space-y-3 max-h-[75vh] flex flex-col safe-bottom"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Công việc từ Ticket {viewingTasksTicket.code}
                  </h3>
                  <p className="text-[11px] text-slate-500">Tổng {linked.length} công việc</p>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingTasksTicket(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2 overflow-y-auto">
                {linked.length === 0 ? (
                  <div className="text-xs text-slate-500 text-center py-6">
                    Chưa tìm thấy chi tiết công việc liên kết.
                  </div>
                ) : (
                  linked.map((task) => {
                    const creatorName =
                      (task.createdBy && usersById.get(task.createdBy)?.fullName) || 'Nhân sự';
                    return (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => {
                          setViewingTasksTicket(null);
                          onOpenTaskDetail?.(task);
                        }}
                        className="w-full text-left rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 p-3 space-y-1 cursor-pointer"
                      >
                        <div className="text-xs font-bold text-slate-900">{task.title}</div>
                        <div className="flex items-center gap-2 text-[11px] text-slate-500">
                          <span>
                            Người tạo: <strong className="text-emerald-700">{creatorName}</strong>
                          </span>
                          {task.createdDate && (
                            <span>· {formatVnShortDateTime(task.createdDate)}</span>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Lightbox xem ảnh toàn màn hình */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[70] bg-slate-950/90 flex items-center justify-center p-3"
          onClick={() => setLightboxUrl('')}
        >
          <button
            type="button"
            aria-label="Đóng ảnh"
            onClick={() => setLightboxUrl('')}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={lightboxUrl}
            alt="Xem ảnh đầy đủ"
            className="max-w-full max-h-[88vh] object-contain rounded-lg"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}

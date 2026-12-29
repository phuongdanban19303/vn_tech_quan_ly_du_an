import React, { useMemo, useState } from 'react';
import { CheckCircle2, Clock, Eye, FileText, Paperclip } from 'lucide-react';
import { formatVnDateTime } from '../utils/dateFormat';
import {
  type AttachmentItem,
  type DailyTaskItem,
  type HandoverDocItem,
  fromDatetimeLocalToIsoVn,
  nowDatetimeLocalVn,
  openAttachmentFile
} from '../utils/taskHelpers';

interface DailyDocumentsPageProps {
  tasks: DailyTaskItem[];
  onUpdateTask: (id: string, patch: Record<string, unknown>) => Promise<unknown>;
}

type DocRow =
  | {
      kind: 'handover';
      key: string;
      task: DailyTaskItem;
      doc: HandoverDocItem;
      docIdx: number;
    }
  | {
      kind: 'attachment';
      key: string;
      task: DailyTaskItem;
      att: AttachmentItem;
    };

export default function DailyDocumentsPage({ tasks, onUpdateTask }: DailyDocumentsPageProps) {
  const [filter, setFilter] = useState<'all' | 'pending' | 'received' | 'files'>('all');

  const { rows, pendingCount, receivedCount, fileCount } = useMemo(() => {
    const all: DocRow[] = [];
    let pending = 0;
    let received = 0;
    let files = 0;

    for (const task of tasks) {
      if (Array.isArray(task.handoverDocs)) {
        task.handoverDocs.forEach((doc, docIdx) => {
          if (doc.status === 'da_nhan') received += 1;
          else pending += 1;
          all.push({
            kind: 'handover',
            key: `hd-${task.id}-${doc.id || docIdx}`,
            task,
            doc,
            docIdx
          });
        });
      }
      if (Array.isArray(task.attachments)) {
        task.attachments.forEach((att, idx) => {
          files += 1;
          all.push({
            kind: 'attachment',
            key: `att-${task.id}-${att.id || att.fileId || idx}`,
            task,
            att
          });
        });
      }
    }
    return { rows: all, pendingCount: pending, receivedCount: received, fileCount: files };
  }, [tasks]);

  const visibleRows = useMemo(() => {
    if (filter === 'pending') return rows.filter((r) => r.kind === 'handover' && r.doc.status !== 'da_nhan');
    if (filter === 'received') return rows.filter((r) => r.kind === 'handover' && r.doc.status === 'da_nhan');
    if (filter === 'files') return rows.filter((r) => r.kind === 'attachment');
    return rows;
  }, [rows, filter]);

  const handleMarkHandoverReceived = async (task: DailyTaskItem, docIdx: number) => {
    const nextDocs = (task.handoverDocs || []).map((d, i) =>
      i === docIdx
        ? {
            ...d,
            status: 'da_nhan',
            receivedAt: d.receivedAt || fromDatetimeLocalToIsoVn(nowDatetimeLocalVn())
          }
        : d
    );
    await onUpdateTask(task.id, { handoverDocs: nextDocs });
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        <div className="bg-white border border-slate-200 rounded-2xl p-3 text-center">
          <div className="text-base font-bold text-rose-600 tabular-nums">{pendingCount}</div>
          <div className="text-[11px] font-medium text-slate-600">Chưa nhận</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-3 text-center">
          <div className="text-base font-bold text-emerald-600 tabular-nums">{receivedCount}</div>
          <div className="text-[11px] font-medium text-slate-600">Đã nhận</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-3 text-center">
          <div className="text-base font-bold text-blue-600 tabular-nums">{fileCount}</div>
          <div className="text-[11px] font-medium text-slate-600">Tệp đính kèm</div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {[
          { id: 'all', label: `Tất cả (${rows.length})` },
          { id: 'pending', label: `Chưa nhận (${pendingCount})` },
          { id: 'received', label: `Đã nhận (${receivedCount})` },
          { id: 'files', label: `Tệp đính kèm (${fileCount})` }
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id as typeof filter)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border cursor-pointer ${
              filter === tab.id
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-slate-700 border-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {visibleRows.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-400">
          Chưa có giấy tờ hoặc tệp đính kèm nào.
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleRows.map((row) => {
            if (row.kind === 'handover') {
              const done = row.doc.status === 'da_nhan';
              return (
                <div
                  key={row.key}
                  className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                      <span className="text-sm font-bold text-slate-900 truncate">
                        {row.doc.name || `Giấy tờ #${row.docIdx + 1}`}
                      </span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold shrink-0 ${
                        done
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}
                    >
                      {done ? 'Đã nhận' : 'Chưa nhận'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Công việc: <strong className="text-slate-700">{row.task.title}</strong>
                  </div>
                  {row.doc.receivedAt && (
                    <div className="text-[11px] text-slate-500 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Thời gian: {formatVnDateTime(row.doc.receivedAt)}
                    </div>
                  )}
                  {!done && (
                    <div className="flex justify-end pt-1 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => handleMarkHandoverReceived(row.task, row.docIdx)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Đánh dấu đã nhận
                      </button>
                    </div>
                  )}
                </div>
              );
            }

            const fileName = row.att.fileName || row.att.originalFileName || 'Tài liệu';
            const isHc = row.att.storageRef === 'hardcopy://physical' || row.att.fileType === 'HARD_COPY';
            return (
              <div
                key={row.key}
                className="bg-white border border-slate-200 rounded-2xl p-3.5 flex items-center justify-between gap-2 shadow-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5 truncate">
                    <Paperclip className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span className="truncate">{fileName}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    Công việc: {row.task.title}
                  </div>
                </div>
                {!isHc && (
                  <button
                    type="button"
                    onClick={() => openAttachmentFile(row.att)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-blue-200 bg-blue-50 text-blue-700 text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Xem
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

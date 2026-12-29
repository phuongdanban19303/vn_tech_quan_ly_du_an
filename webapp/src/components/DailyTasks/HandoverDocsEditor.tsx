import React from 'react';
import { CheckCircle2, Clock, FileText, Trash2 } from 'lucide-react';
import type { AppUser } from '../../contexts/AuthContext';
import { formatVnDateTime } from '../../utils/dateFormat';
import {
  type HandoverDocItem,
  nowDatetimeLocalVn,
  toDatetimeLocalVn
} from '../../utils/taskHelpers';
import FileUploadSection from './FileUploadSection';

export function HandoverDocsBadges({
  docs,
  onClick
}: {
  docs?: HandoverDocItem[];
  onClick?: () => void;
}) {
  const safeDocs = Array.isArray(docs) ? docs : [];
  if (safeDocs.length === 0) return null;

  const receivedCount = safeDocs.filter((d) => d.status === 'da_nhan').length;
  const allDone = receivedCount === safeDocs.length;

  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-semibold ${
          allDone
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
            : 'bg-amber-50 text-amber-800 border-amber-200'
        }`}
      >
        <FileText className="w-3 h-3 shrink-0" />
        Giấy tờ nhận lại: {receivedCount}/{safeDocs.length} đã nhận
      </span>
      {safeDocs.map((doc, idx) => {
        const done = doc.status === 'da_nhan';
        const label = doc.name?.trim() || `Giấy tờ #${idx + 1}`;
        const timeStr = doc.receivedAt ? formatVnDateTime(doc.receivedAt) : '';
        return (
          <button
            key={doc.id || idx}
            type="button"
            onClick={onClick}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border cursor-pointer ${
              done
                ? 'bg-emerald-50/70 text-emerald-800 border-emerald-200'
                : 'bg-rose-50/80 text-rose-800 border-rose-200'
            }`}
          >
            {done ? (
              <CheckCircle2 className="w-3 h-3 shrink-0 text-emerald-600" />
            ) : (
              <Clock className="w-3 h-3 shrink-0 text-rose-600" />
            )}
            <span className="font-medium">{label}</span>
            <span className="opacity-75">
              ({done ? 'Đã nhận' : 'Chưa nhận'}
              {timeStr && timeStr !== '—' ? ` · ${timeStr}` : ''})
            </span>
          </button>
        );
      })}
    </div>
  );
}

interface HandoverDocsEditorProps {
  docs: HandoverDocItem[];
  currentUser?: AppUser | null;
  onChange: (nextDocs: HandoverDocItem[]) => void;
}

export default function HandoverDocsEditor({
  docs,
  currentUser,
  onChange
}: HandoverDocsEditorProps) {
  const safeDocs = Array.isArray(docs) ? docs : [];

  const handleAdd = () => {
    onChange([
      ...safeDocs,
      {
        id: `hdoc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: '',
        status: 'chua_nhan',
        receivedAt: '',
        note: '',
        files: []
      }
    ]);
  };

  const updateDoc = (docId: string, patch: Partial<HandoverDocItem>) => {
    onChange(
      safeDocs.map((d) => {
        if (d.id !== docId) return d;
        const next = { ...d, ...patch };
        if (patch.status === 'da_nhan' && !next.receivedAt) {
          next.receivedAt = nowDatetimeLocalVn();
        }
        return next;
      })
    );
  };

  return (
    <div className="space-y-2 border-t border-slate-100 pt-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-slate-700">
          Giấy tờ nhận lại ({safeDocs.length})
        </span>
        <button
          type="button"
          onClick={handleAdd}
          className="px-2.5 py-1 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 text-[11px] font-semibold cursor-pointer"
        >
          + Thêm giấy tờ bàn giao
        </button>
      </div>

      {safeDocs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 p-3 text-center text-[11px] text-slate-400">
          Chưa có giấy tờ nhận lại từ đối tác.
        </div>
      ) : (
        <div className="space-y-2.5">
          {safeDocs.map((doc, idx) => (
            <div
              key={doc.id || idx}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-700">Giấy tờ #{idx + 1}</span>
                <button
                  type="button"
                  aria-label={`Xóa giấy tờ nhận lại ${idx + 1}`}
                  onClick={() => onChange(safeDocs.filter((d) => d.id !== doc.id))}
                  className="p-1 text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={doc.name || ''}
                  onChange={(e) => updateDoc(doc.id, { name: e.target.value })}
                  placeholder="Tên giấy tờ (VD: Biên bản bàn giao...)"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                />
                <select
                  aria-label={`Trạng thái giấy tờ nhận lại ${idx + 1}`}
                  value={doc.status || 'chua_nhan'}
                  onChange={(e) => updateDoc(doc.id, { status: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                >
                  <option value="chua_nhan">Chưa nhận</option>
                  <option value="da_nhan">Đã nhận</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="datetime-local"
                  aria-label={`Thời gian giấy tờ nhận lại ${idx + 1}`}
                  value={toDatetimeLocalVn(doc.receivedAt)}
                  onChange={(e) => updateDoc(doc.id, { receivedAt: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                />
                <input
                  type="text"
                  value={doc.note || ''}
                  onChange={(e) => updateDoc(doc.id, { note: e.target.value })}
                  placeholder="Ghi chú (người giao, số lượng...)"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                />
              </div>

              <FileUploadSection
                label="Tệp giấy tờ"
                files={doc.files || []}
                currentUser={currentUser}
                onChange={(nextFiles) => updateDoc(doc.id, { files: nextFiles })}
                onHardCopyAdded={() =>
                  updateDoc(doc.id, {
                    status: 'da_nhan',
                    receivedAt: doc.receivedAt || nowDatetimeLocalVn()
                  })
                }
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

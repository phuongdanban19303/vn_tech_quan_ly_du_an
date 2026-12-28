import React from 'react';
import { CheckCircle2, Clock, FileText, Trash2 } from 'lucide-react';
import { nowDatetimeLocalVn } from '../../utils/dateTimeDefaults.js';
import { prepareUploadedFilePayload } from '../../utils/fileStorage.js';
import { formatVnDateTime } from '../../utils/biddingFormatters.js';
import SmartFileUploader from '../Common/SmartFileUploader.jsx';
import AttachmentFolderTree from '../Common/AttachmentFolderTree.jsx';
import DateTimeInput from '../Common/DateTimeInput.jsx';

/**
 * Shared repeatable list of partner handover documents ("Giấy tờ nhận lại")
 * used in both Create and Edit modals of DailyTasksPage.
 */
export default function DailyHandoverDocsSection({
  docs = [],
  currentUser = null,
  onChangeDocs,
  onOpenFile,
  onError
}) {
  const safeDocs = Array.isArray(docs) ? docs : [];

  const handleAddDoc = () => {
    onChangeDocs([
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

  const handleUpdateDoc = (docId, patch) => {
    onChangeDocs(
      safeDocs.map((doc) => {
        if (doc.id !== docId) return doc;
        const next = { ...doc, ...patch };
        if (patch.status === 'da_nhan' && !next.receivedAt) {
          next.receivedAt = nowDatetimeLocalVn();
        }
        return next;
      })
    );
  };

  const handleRemoveDoc = (docId) => {
    onChangeDocs(safeDocs.filter((doc) => doc.id !== docId));
  };

  const handleUploadDocFile = async (docId, file, { relativePath, isHardCopy } = {}) => {
    try {
      const attachment = await prepareUploadedFilePayload(file, {
        uploadedBy: currentUser?.id || '',
        uploadedByName: currentUser?.fullName || '',
        relativePath: relativePath || '',
        isHardCopy: Boolean(isHardCopy)
      });
      const enriched = {
        ...attachment,
        id: attachment.fileId || `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      };
      onChangeDocs(
        safeDocs.map((doc) => {
          if (doc.id !== docId) return doc;
          const existing = Array.isArray(doc.files) ? doc.files : [];
          if (
            isHardCopy &&
            existing.some(
              (f) => f?.mimeType === 'application/x-hard-copy' || f?.storageRef === 'hardcopy://physical' || f?.fileType === 'HARD_COPY'
            )
          ) {
            return doc;
          }
          return {
            ...doc,
            ...(isHardCopy ? { status: 'da_nhan', receivedAt: doc.receivedAt || nowDatetimeLocalVn() } : {}),
            files: [...existing, enriched]
          };
        })
      );
      return attachment;
    } catch (err) {
      onError?.(err?.message || 'Không thể tải tệp giấy tờ bàn giao.');
      throw err;
    }
  };

  return (
    <div className="text-xs space-y-2 border-t border-slate-100 pt-3">
      <div className="flex items-center justify-between gap-2">
        <div className="font-semibold text-slate-700">
          Giấy tờ nhận lại ({safeDocs.length})
        </div>
        <button
          type="button"
          onClick={handleAddDoc}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-semibold cursor-pointer"
        >
          + Thêm giấy tờ bàn giao
        </button>
      </div>

      {safeDocs.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-3 py-2 text-[11px] text-slate-500">
          Chưa có giấy tờ nhận lại từ đối tác. Bấm &ldquo;+ Thêm giấy tờ bàn giao&rdquo; để tạo mới.
        </div>
      ) : (
        <div className="space-y-2.5 max-h-64 overflow-y-auto pr-0.5">
          {safeDocs.map((doc, idx) => (
            <div key={doc.id} className="rounded-lg border border-slate-200 bg-slate-50/60 p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-600">Giấy tờ #{idx + 1}</span>
                <button
                  type="button"
                  aria-label={`Xóa giấy tờ nhận lại ${idx + 1}`}
                  onClick={() => handleRemoveDoc(doc.id)}
                  className="p-1 rounded text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                  title="Xóa dòng"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">Tên giấy tờ</label>
                  <input
                    type="text"
                    value={doc.name}
                    onChange={(e) => handleUpdateDoc(doc.id, { name: e.target.value })}
                    placeholder="VD: Biên bản bàn giao có dấu đỏ..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">Trạng thái</label>
                  <select
                    aria-label={`Trạng thái giấy tờ nhận lại ${idx + 1}`}
                    value={doc.status}
                    onChange={(e) => handleUpdateDoc(doc.id, { status: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
                  >
                    <option value="chua_nhan">Chưa nhận</option>
                    <option value="da_nhan">Đã nhận</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">Thời gian</label>
                  <DateTimeInput
                    compact
                    ariaLabel={`Thời gian giấy tờ nhận lại ${idx + 1}`}
                    value={doc.receivedAt}
                    onChange={(val) => handleUpdateDoc(doc.id, { receivedAt: val })}
                    className="border-slate-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">Ghi chú</label>
                  <input
                    type="text"
                    value={doc.note}
                    onChange={(e) => handleUpdateDoc(doc.id, { note: e.target.value })}
                    placeholder="Ghi chú giấy tờ (người giao, số lượng bản...)..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <SmartFileUploader
                  buttonLabel="Tải file"
                  hint=""
                  existingFiles={doc.files || []}
                  onUploadFile={(file, meta) => handleUploadDocFile(doc.id, file, meta)}
                />
                {(doc.files || []).length > 0 && (
                  <AttachmentFolderTree
                    files={doc.files}
                    onOpenFile={onOpenFile}
                    onRemoveFile={(target) =>
                      handleUpdateDoc(doc.id, {
                        files: (doc.files || []).filter(
                          (att) => (att.id || att.fileId || att.fileName) !== (target.id || target.fileId || target.fileName)
                        )
                      })
                    }
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Compact summary & status pills for "Giấy tờ nhận lại" rendered on task cards.
 */
export function DailyHandoverDocsBadges({ docs = [], onClick }) {
  const safeDocs = Array.isArray(docs) ? docs : [];
  if (safeDocs.length === 0) return null;
  const receivedCount = safeDocs.filter((d) => d?.status === 'da_nhan').length;
  const allReceived = receivedCount === safeDocs.length;

  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-semibold ${
          allReceived
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
            : 'bg-amber-50 text-amber-800 border-amber-200'
        }`}
      >
        <FileText className="w-3 h-3 shrink-0" />
        Giấy tờ nhận lại: {receivedCount}/{safeDocs.length} đã nhận
      </span>
      {safeDocs.map((doc, idx) => {
        const isDone = doc?.status === 'da_nhan';
        const label = doc?.name?.trim() || `Giấy tờ #${idx + 1}`;
        const timeStr = doc?.receivedAt ? formatVnDateTime(doc.receivedAt) : '';
        return (
          <button
            key={doc?.id || idx}
            type="button"
            onClick={onClick}
            title={doc?.note ? `${label} — ${doc.note}` : label}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border cursor-pointer transition ${
              isDone
                ? 'bg-emerald-50/70 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                : 'bg-rose-50/80 hover:bg-rose-100 text-rose-800 border-rose-200'
            }`}
          >
            {isDone ? (
              <CheckCircle2 className="w-3 h-3 shrink-0 text-emerald-600" />
            ) : (
              <Clock className="w-3 h-3 shrink-0 text-rose-600" />
            )}
            <span className="font-medium">{label}</span>
            <span className="opacity-75">({isDone ? 'Đã nhận' : 'Chưa nhận'}{timeStr ? ` · ${timeStr}` : ''})</span>
          </button>
        );
      })}
    </div>
  );
}

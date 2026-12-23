import React, { useEffect, useState } from 'react';
import { FileCheck2, ArrowRightCircle, CheckCircle2, AlertTriangle } from 'lucide-react';
import {
  formatVnDateTime,
  fromDatetimeLocalVn,
  toDatetimeLocalVn
} from '../../utils/biddingFormatters.js';
import { formatVnd } from '../../utils/formatters.js';
import { useFileViewer } from '../../contexts/FileViewerContext.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import AttachmentChip from '../Common/AttachmentChip.jsx';
import SmartFileUploader from '../Common/SmartFileUploader.jsx';
import AttachmentFolderTree from '../Common/AttachmentFolderTree.jsx';
import { prepareUploadedFilePayload } from '../../utils/fileStorage.js';

export default function Step4ContractPanel({
  pkg,
  users,
  onUpdateStep4,
  onAddFile,
  onConvertToProject,
  onOpenLinkedProject
}) {
  const { openFileViewer } = useFileViewer();
  const { isLeader, canEditTask } = useAuth();
  const step4 = pkg.step4;
  const editable = canEditTask(step4);
  const [form, setForm] = useState({
    signerId: step4.signerId || users.find((u) => u.active !== false)?.id || '',
    counterpartyName: step4.counterpartyName || '',
    expectedSignDate: step4.expectedSignDate || '',
    signedAtLocal: toDatetimeLocalVn(step4.signedAt),
    contractValue: step4.contractValue || pkg.step2?.estimatedAmount || 0,
    note: step4.note || ''
  });

  useEffect(() => {
    setForm({
      signerId: step4.signerId || users.find((u) => u.active !== false)?.id || '',
      counterpartyName: step4.counterpartyName || '',
      expectedSignDate: step4.expectedSignDate || '',
      signedAtLocal: toDatetimeLocalVn(step4.signedAt),
      contractValue: step4.contractValue || pkg.step2?.estimatedAmount || 0,
      note: step4.note || ''
    });
  }, [pkg.id, step4.signerId, step4.counterpartyName, step4.expectedSignDate, step4.signedAt, step4.contractValue, step4.note, users.length]);

  const handleSave = (signStatus) => {
    onUpdateStep4({
      signerId: form.signerId,
      counterpartyName: form.counterpartyName,
      expectedSignDate: form.expectedSignDate || null,
      signedAt: form.signedAtLocal ? fromDatetimeLocalVn(form.signedAtLocal) : null,
      contractValue: Number(form.contractValue || 0),
      signStatus,
      note: form.note
    });
  };

  const handleUploadSingle = async (file, { relativePath } = {}) => {
    const payload = await prepareUploadedFilePayload(file, {
      uploadedBy: form.signerId || pkg.createdBy,
      relativePath: relativePath || ''
    });
    await onAddFile(payload);
    return payload;
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Bước 4: Ký hợp đồng</h3>
          <p className="text-xs text-slate-500">
            Cập nhật người ký, thời gian ký và file hợp đồng. Sau khi <strong>Đã ký</strong> có thể chuyển giao sang Dự án triển khai.
          </p>
        </div>
        <span
          className={`px-2.5 py-1 rounded-full border text-xs font-semibold ${
            step4.signStatus === 'da_ky'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-amber-50 text-amber-800 border-amber-200'
          }`}
        >
          {step4.signStatus === 'da_ky' ? 'Đã ký hợp đồng' : 'Chờ ký'}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div>
          <label className="block font-medium text-slate-700 mb-1">Người ký đại diện *</label>
          <select
            value={form.signerId}
            onChange={(e) => setForm({ ...form, signerId: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 bg-white"
          >
            {users.filter((u) => u.active !== false).map((u) => (
              <option key={u.id} value={u.id}>
                {u.fullName}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">Chủ đầu tư / Đối tác ký</label>
          <input
            value={form.counterpartyName}
            onChange={(e) => setForm({ ...form, counterpartyName: e.target.value })}
            placeholder="Tên Chủ đầu tư..."
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
          />
        </div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">
            Giá trị hợp đồng ({formatVnd(form.contractValue)})
          </label>
          <input
            type="number"
            min="0"
            value={form.contractValue}
            onChange={(e) => setForm({ ...form, contractValue: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
          />
        </div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">Ngày dự kiến ký</label>
          <input
            type="date"
            value={form.expectedSignDate}
            onChange={(e) => setForm({ ...form, expectedSignDate: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
          />
        </div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">Thời gian ký thực tế *</label>
          <input
            type="datetime-local"
            value={form.signedAtLocal}
            onChange={(e) => setForm({ ...form, signedAtLocal: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
          />
        </div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">Ghi chú hợp đồng</label>
          <input
            value={form.note}
            onChange={(e) => setForm({ ...form, note: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
          />
        </div>
      </div>

      {/* Files */}
      <div className="border-t border-slate-100 pt-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-semibold text-slate-800">File hợp đồng ({step4.files.length})</h4>
          {step4.files.length === 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-medium">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              Chưa đính kèm file — có thể bổ sung sau
            </span>
          )}
        </div>
        {editable && (
          <SmartFileUploader
            accept=".pdf,.doc,.docx"
            buttonLabel="Tải file hợp đồng (.pdf/.docx)"
            existingFiles={step4.files}
            onUploadFile={handleUploadSingle}
          />
        )}
        {step4.files.some((f) => Boolean(f.relativePath)) ? (
          <AttachmentFolderTree
            files={step4.files}
            onOpenFile={openFileViewer}
            canRemove={false}
          />
        ) : (
          <div className="space-y-2">
            {step4.files.map((f) => (
              <div key={f.id} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs">
                <AttachmentChip
                  file={f}
                  scope="bid_step4"
                  entityId={pkg.id}
                  ownerAssigneeId={step4.signerId}
                  label={`${f.fileName} (v${f.version || 1})`}
                />
                <span className="text-[11px] text-slate-500">{formatVnDateTime(f.uploadedAt)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="border-t border-slate-100 pt-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          {editable ? (
            <>
              <button
                type="button"
                onClick={() => handleSave('cho_ky')}
                className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-medium cursor-pointer"
              >
                Lưu trạng thái Chờ ký
              </button>
              <button
                type="button"
                onClick={() => handleSave('da_ky')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                Xác nhận Đã ký Hợp đồng
              </button>
            </>
          ) : (
            <span className="text-slate-400">Chỉ xem (bước giao cho người khác)</span>
          )}
        </div>

        {step4.signStatus === 'da_ky' && (
          pkg.linkedProjectId ? (
            <button
              type="button"
              onClick={() => onOpenLinkedProject(pkg.linkedProjectId)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 font-semibold cursor-pointer"
            >
              <ArrowRightCircle className="w-4 h-4" />
              Mở Dự án triển khai ({pkg.linkedProjectId})
            </button>
          ) : isLeader ? (
            <button
              type="button"
              onClick={onConvertToProject}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer"
            >
              <ArrowRightCircle className="w-4 h-4" />
              Chuyển sang Dự án triển khai
            </button>
          ) : null
        )}
      </div>
    </div>
  );
}

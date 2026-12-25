import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle } from 'lucide-react';
import { formatVnd } from '../../utils/formatters.js';
import { useFileViewer } from '../../contexts/FileViewerContext.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { prepareUploadedFilePayload } from '../../utils/fileStorage.js';
import SmartFileUploader from '../Common/SmartFileUploader.jsx';
import AttachmentFolderTree from '../Common/AttachmentFolderTree.jsx';
import TaskAssigneeTabs from '../Common/TaskAssigneeTabs.jsx';
import DateTimeInput from '../Common/DateTimeInput.jsx';

export default function Step2EstimationPanel({
  pkg,
  users,
  onUpdateStep2,
  onAddFile
}) {
  const { openFileViewer } = useFileViewer();
  const { canEditTask, onRemoveAttachment } = useAuth();
  const step2 = pkg.step2;
  const editable = canEditTask(step2);
  const [form, setForm] = useState({
    assigneeId: step2.assigneeId || users.find((u) => u.active !== false)?.id || '',
    secondaryAssigneeId: step2.secondaryAssigneeId || '',
    startDate: step2.startDate || '',
    dueDate: step2.dueDate || '',
    estimatedAmount: step2.estimatedAmount || 0,
    note: step2.note || ''
  });

  useEffect(() => {
    setForm({
      assigneeId: step2.assigneeId || users.find((u) => u.active !== false)?.id || '',
      secondaryAssigneeId: step2.secondaryAssigneeId || '',
      startDate: step2.startDate || '',
      dueDate: step2.dueDate || '',
      estimatedAmount: step2.estimatedAmount || 0,
      note: step2.note || ''
    });
  }, [pkg.id, step2.assigneeId, step2.secondaryAssigneeId, step2.startDate, step2.dueDate, step2.estimatedAmount, step2.note, users.length]);

  const handleSave = (e) => {
    e.preventDefault();
    onUpdateStep2({
      assigneeId: form.assigneeId,
      secondaryAssigneeId: form.secondaryAssigneeId || null,
      startDate: form.startDate || null,
      dueDate: form.dueDate || null,
      estimatedAmount: Number(form.estimatedAmount || 0),
      status: step2.status === 'not_started' ? 'in_progress' : step2.status,
      note: form.note
    });
  };

  const handleComplete = () => {
    onUpdateStep2({
      assigneeId: form.assigneeId,
      secondaryAssigneeId: form.secondaryAssigneeId || null,
      startDate: form.startDate || null,
      dueDate: form.dueDate || null,
      estimatedAmount: Number(form.estimatedAmount || 0),
      status: 'completed',
      note: form.note
    });
  };

  const handleUploadSingle = async (file, { relativePath } = {}) => {
    const payload = await prepareUploadedFilePayload(file, {
      uploadedBy: form.assigneeId || pkg.createdBy,
      relativePath: relativePath || ''
    });
    await onAddFile(payload);
    return payload;
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Bước 2: Lập dự toán</h3>
          <p className="text-xs text-slate-500">
            Gán người lập dự toán và tải file dự toán (.xlsx/.pdf/.docx).
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-full border border-slate-200 bg-slate-50 text-xs font-medium">
          Trạng thái: {step2.status === 'completed' ? 'Đã hoàn thành' : step2.status === 'in_progress' ? 'Đang lập dự toán' : 'Chưa bắt đầu'}
        </span>
      </div>

      <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="md:col-span-3">
          <label className="block font-medium text-slate-700 mb-1">Người lập dự toán (tối đa 2 người) <span className="text-rose-500">*</span></label>
          <TaskAssigneeTabs
            users={users.filter((u) => u.active !== false)}
            primaryId={form.assigneeId}
            secondaryId={form.secondaryAssigneeId}
            onChangePrimary={(val) => setForm((prev) => ({ ...prev, assigneeId: val }))}
            onChangeSecondary={(val) => setForm((prev) => ({ ...prev, secondaryAssigneeId: val }))}
          />
        </div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">Ngày &amp; giờ bắt đầu</label>
          <DateTimeInput
            ariaLabel="Ngày bắt đầu Bước 2"
            value={form.startDate}
            onChange={(val) => setForm({ ...form, startDate: val })}
          />
        </div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">Hạn hoàn thành (Ngày &amp; giờ)</label>
          <DateTimeInput
            ariaLabel="Hạn hoàn thành Bước 2"
            defaultTime="endOfDay"
            value={form.dueDate}
            onChange={(val) => setForm({ ...form, dueDate: val })}
          />
        </div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">
            Giá trị dự toán ({formatVnd(form.estimatedAmount)})
          </label>
          <input
            type="number"
            min="0"
            value={form.estimatedAmount}
            onChange={(e) => setForm({ ...form, estimatedAmount: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
          />
        </div>
        <div className="md:col-span-3">
          <label className="block font-medium text-slate-700 mb-1">Ghi chú lập dự toán</label>
          <input
            value={form.note}
            onChange={(e) => setForm({ ...form, note: e.target.value })}
            placeholder="Ghi chú hạng mục hoặc biên lợi nhuận..."
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
          />
        </div>
        <div className="flex items-end">
          <button
            type="submit"
            className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-medium cursor-pointer"
          >
            Lưu dự toán
          </button>
        </div>
      </form>

      {/* Files */}
      <div className="border-t border-slate-100 pt-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-semibold text-slate-800">File dự toán ({step2.files.length})</h4>
          {step2.files.length === 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-medium">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              Chưa đính kèm file — có thể bổ sung sau
            </span>
          )}
        </div>
        <SmartFileUploader
          accept=".xlsx,.xls,.pdf,.doc,.docx"
          buttonLabel="Tải file dự toán (.xlsx/.pdf)"
          existingFiles={step2.files}
          onUploadFile={handleUploadSingle}
        />
        <AttachmentFolderTree
          files={step2.files}
          onOpenFile={openFileViewer}
          canRemove={Boolean(editable && onRemoveAttachment)}
          onRemoveFile={(file) => onRemoveAttachment?.('bid_step2', pkg.id, file.id)}
        />
      </div>

      <div className="border-t border-slate-100 pt-4 flex items-center gap-3">
        <button
          type="button"
          onClick={handleComplete}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4" />
          Hoàn tất Dự toán
        </button>
      </div>
    </div>
  );
}

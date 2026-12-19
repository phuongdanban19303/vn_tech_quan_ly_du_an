import React, { useEffect, useRef, useState } from 'react';
import { Upload, FileSpreadsheet, CheckCircle2, Eye } from 'lucide-react';
import { formatVnDateTime } from '../../utils/biddingFormatters.js';
import { formatVnd } from '../../utils/formatters.js';
import { useFileViewer } from '../../contexts/FileViewerContext.jsx';
import { prepareUploadedFilePayload } from '../../utils/fileStorage.js';

export default function Step2EstimationPanel({
  pkg,
  users,
  onUpdateStep2,
  onAddFile
}) {
  const { openFileViewer } = useFileViewer();
  const step2 = pkg.step2;
  const fileRef = useRef(null);
  const [form, setForm] = useState({
    assigneeId: step2.assigneeId || users.find((u) => u.active !== false)?.id || '',
    startDate: step2.startDate || '',
    dueDate: step2.dueDate || '',
    estimatedAmount: step2.estimatedAmount || 0,
    note: step2.note || ''
  });

  useEffect(() => {
    setForm({
      assigneeId: step2.assigneeId || users.find((u) => u.active !== false)?.id || '',
      startDate: step2.startDate || '',
      dueDate: step2.dueDate || '',
      estimatedAmount: step2.estimatedAmount || 0,
      note: step2.note || ''
    });
  }, [pkg.id, step2.assigneeId, step2.startDate, step2.dueDate, step2.estimatedAmount, step2.note, users.length]);

  const handleSave = (e) => {
    e.preventDefault();
    onUpdateStep2({
      assigneeId: form.assigneeId,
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
      startDate: form.startDate || null,
      dueDate: form.dueDate || null,
      estimatedAmount: Number(form.estimatedAmount || 0),
      status: 'completed',
      note: form.note
    });
  };

  const handleFilePick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const payload = await prepareUploadedFilePayload(file, {
      uploadedBy: form.assigneeId || pkg.createdBy
    });
    onAddFile(payload);
    e.target.value = '';
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Bước 2: Lập dự toán</h3>
          <p className="text-xs text-slate-500">
            Cần gán người lập dự toán và tải file dự toán (.xlsx/.pdf/.docx) để mở khóa Bước 3.
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-full border border-slate-200 bg-slate-50 text-xs font-medium">
          Trạng thái: {step2.status === 'completed' ? 'Đã hoàn thành' : step2.status === 'in_progress' ? 'Đang lập dự toán' : 'Chưa bắt đầu'}
        </span>
      </div>

      <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
        <div>
          <label className="block font-medium text-slate-700 mb-1">Người lập dự toán *</label>
          <select
            value={form.assigneeId}
            onChange={(e) => setForm({ ...form, assigneeId: e.target.value })}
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
          <label className="block font-medium text-slate-700 mb-1">Ngày bắt đầu</label>
          <input
            type="date"
            value={form.startDate}
            onChange={(e) => setForm({ ...form, startDate: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
          />
        </div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">Hạn hoàn thành</label>
          <input
            type="date"
            value={form.dueDate}
            onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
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
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold text-slate-800">File dự toán ({step2.files.length})</h4>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-medium cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Tải file dự toán (.xlsx/.pdf)
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls,.pdf,.doc,.docx"
            className="hidden"
            onChange={handleFilePick}
          />
        </div>
        <div className="space-y-2">
          {step2.files.map((f) => (
            <div key={f.id} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs">
              <button
                type="button"
                onClick={() => openFileViewer(f)}
                className="flex items-center gap-2 text-left hover:text-blue-700 cursor-pointer"
                title="Bấm để xem file dự toán"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="font-medium text-slate-800 hover:underline">{f.fileName}</span>
                <span className="text-[11px] text-slate-400">v{f.version}</span>
                <Eye className="w-3.5 h-3.5 text-blue-600 opacity-70" />
              </button>
              <span className="text-[11px] text-slate-500">{formatVnDateTime(f.uploadedAt)}</span>
            </div>
          ))}
          {step2.files.length === 0 && (
            <div className="text-xs text-slate-400 italic">Chưa tải file dự toán nào.</div>
          )}
        </div>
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

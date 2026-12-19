import React, { useEffect, useRef, useState } from 'react';
import { Upload, FileText, Send, CheckCircle2, XCircle, Eye } from 'lucide-react';
import { formatVnDateTime } from '../../utils/biddingFormatters.js';
import { useFileViewer } from '../../contexts/FileViewerContext.jsx';
import { prepareUploadedFilePayload } from '../../utils/fileStorage.js';

export default function Step1QuotationPanel({
  pkg,
  users,
  onUpdateStep1,
  onAddFile
}) {
  const { openFileViewer } = useFileViewer();
  const step1 = pkg.step1;
  const fileRef = useRef(null);
  const [form, setForm] = useState({
    assigneeId: step1.assigneeId || users.find((u) => u.active !== false)?.id || '',
    startDate: step1.startDate || '',
    dueDate: step1.dueDate || '',
    resultNote: step1.resultNote || ''
  });

  useEffect(() => {
    setForm({
      assigneeId: step1.assigneeId || users.find((u) => u.active !== false)?.id || '',
      startDate: step1.startDate || '',
      dueDate: step1.dueDate || '',
      resultNote: step1.resultNote || ''
    });
  }, [pkg.id, step1.assigneeId, step1.startDate, step1.dueDate, step1.resultNote, users.length]);

  const handleSaveInfo = (e) => {
    e.preventDefault();
    onUpdateStep1({
      assigneeId: form.assigneeId,
      startDate: form.startDate || null,
      dueDate: form.dueDate || null,
      resultNote: form.resultNote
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
          <h3 className="text-sm font-bold text-slate-900">Bước 1: Báo giá</h3>
          <p className="text-xs text-slate-500">
            Tải file báo giá (.doc, .docx, .pdf, .xlsx), gửi khách hàng và chốt kết quả. Chỉ khi <strong>Thành công</strong> mới mở khóa Bước 2.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="px-2.5 py-1 rounded-full border border-slate-200 bg-slate-50 font-medium">
            Trạng thái: {step1.sendStatus === 'da_gui' ? 'Đã gửi' : 'Chưa gửi'}
          </span>
          <span className="px-2.5 py-1 rounded-full border border-slate-200 bg-slate-50 font-medium">
            Kết quả: {step1.result === 'thanh_cong' ? 'Thành công' : step1.result === 'bi_tu_choi' ? 'Bị từ chối' : 'Chờ kết quả'}
          </span>
        </div>
      </div>

      <form onSubmit={handleSaveInfo} className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div>
          <label className="block font-medium text-slate-700 mb-1">Người báo giá</label>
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
          <label className="block font-medium text-slate-700 mb-1">Hạn thực hiện</label>
          <input
            type="date"
            value={form.dueDate}
            onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
          />
        </div>
        <div className="md:col-span-2">
          <label className="block font-medium text-slate-700 mb-1">Ghi chú báo giá / lý do kết quả</label>
          <input
            value={form.resultNote}
            onChange={(e) => setForm({ ...form, resultNote: e.target.value })}
            placeholder="Nhập ghi chú phản hồi từ Chủ đầu tư..."
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
          />
        </div>
        <div className="flex items-end">
          <button
            type="submit"
            className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-medium cursor-pointer"
          >
            Lưu thông tin Bước 1
          </button>
        </div>
      </form>

      {/* Files section */}
      <div className="border-t border-slate-100 pt-4 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold text-slate-800">File báo giá ({step1.files.length})</h4>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-medium cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Tải file báo giá (.docx/.pdf)
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".doc,.docx,.pdf,.xlsx"
            className="hidden"
            onChange={handleFilePick}
          />
        </div>

        <div className="space-y-2">
          {step1.files.map((f) => (
            <div key={f.id} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs">
              <button
                type="button"
                onClick={() => openFileViewer(f)}
                className="flex items-center gap-2 text-left hover:text-blue-700 cursor-pointer"
                title="Bấm để xem file báo giá"
              >
                <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                <span className="font-medium text-slate-800 hover:underline">{f.fileName}</span>
                <span className="text-[11px] text-slate-400">v{f.version}</span>
                <Eye className="w-3.5 h-3.5 text-blue-600 opacity-70" />
              </button>
              <span className="text-[11px] text-slate-500">{formatVnDateTime(f.uploadedAt)}</span>
            </div>
          ))}
          {step1.files.length === 0 && (
            <div className="text-xs text-slate-400 italic">Chưa tải file báo giá nào.</div>
          )}
        </div>
      </div>

      {/* Actions Gate */}
      <div className="border-t border-slate-100 pt-4 flex flex-wrap items-center gap-2.5 text-xs">
        {step1.sendStatus !== 'da_gui' ? (
          <button
            type="button"
            onClick={() => onUpdateStep1({ sendStatus: 'da_gui', executedAt: new Date().toISOString() })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            Đã gửi báo giá
          </button>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 font-semibold">
              <Send className="w-3.5 h-3.5" />
              Đã gửi báo giá
            </span>

            {step1.result === 'thanh_cong' ? (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Đã chốt Thành công
              </span>
            ) : step1.result === 'bi_tu_choi' ? (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 text-white font-semibold">
                <XCircle className="w-3.5 h-3.5" />
                Đã bị từ chối
              </span>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onUpdateStep1({ sendStatus: 'da_gui', result: 'thanh_cong', resultNote: form.resultNote })}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Chốt Thành công
                </button>

                <button
                  type="button"
                  onClick={() => onUpdateStep1({ sendStatus: 'da_gui', result: 'bi_tu_choi', resultNote: form.resultNote })}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  Bị từ chối
                </button>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

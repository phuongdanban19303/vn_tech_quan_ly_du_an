import React, { useEffect, useState } from 'react';
import { Send, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';
import { formatVnDateTime } from '../../utils/biddingFormatters.js';
import { useFileViewer } from '../../contexts/FileViewerContext.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { prepareUploadedFilePayload } from '../../utils/fileStorage.js';
import SmartFileUploader from '../Common/SmartFileUploader.jsx';
import AttachmentFolderTree from '../Common/AttachmentFolderTree.jsx';
import TaskAssigneeTabs from '../Common/TaskAssigneeTabs.jsx';
import DateTimeInput from '../Common/DateTimeInput.jsx';

export default function Step1QuotationPanel({
  pkg,
  users,
  onUpdateStep1,
  onAddFile
}) {
  const { openFileViewer } = useFileViewer();
  const { canEditTask, onRemoveAttachment } = useAuth();
  const step1 = pkg.step1;
  const editable = canEditTask(step1);
  const [form, setForm] = useState({
    assigneeId: step1.assigneeId || users.find((u) => u.active !== false)?.id || '',
    secondaryAssigneeId: step1.secondaryAssigneeId || '',
    startDate: step1.startDate || '',
    dueDate: step1.dueDate || '',
    resultNote: step1.resultNote || ''
  });

  useEffect(() => {
    setForm({
      assigneeId: step1.assigneeId || users.find((u) => u.active !== false)?.id || '',
      secondaryAssigneeId: step1.secondaryAssigneeId || '',
      startDate: step1.startDate || '',
      dueDate: step1.dueDate || '',
      resultNote: step1.resultNote || ''
    });
  }, [pkg.id, step1.assigneeId, step1.secondaryAssigneeId, step1.startDate, step1.dueDate, step1.resultNote, users.length]);

  const handleSaveInfo = (e) => {
    e.preventDefault();
    onUpdateStep1({
      assigneeId: form.assigneeId,
      secondaryAssigneeId: form.secondaryAssigneeId || null,
      startDate: form.startDate || null,
      dueDate: form.dueDate || null,
      resultNote: form.resultNote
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
          <h3 className="text-sm font-bold text-slate-900">Bước 1: Báo giá</h3>
          <p className="text-xs text-slate-500">
            Tải file báo giá (.doc, .docx, .pdf, .xlsx), gửi khách hàng và chốt kết quả.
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
        <div className="md:col-span-3">
          <label className="block font-medium text-slate-700 mb-1">Người báo giá (tối đa 2 người)</label>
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
            ariaLabel="Ngày bắt đầu Bước 1"
            value={form.startDate}
            onChange={(val) => setForm({ ...form, startDate: val })}
          />
        </div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">Hạn thực hiện (Ngày &amp; giờ)</label>
          <DateTimeInput
            ariaLabel="Hạn thực hiện Bước 1"
            defaultTime="endOfDay"
            value={form.dueDate}
            onChange={(val) => setForm({ ...form, dueDate: val })}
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-semibold text-slate-800">File báo giá ({step1.files.length})</h4>
          {step1.files.length === 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-medium">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              Chưa đính kèm file — có thể bổ sung sau
            </span>
          )}
        </div>

        <SmartFileUploader
          accept=".doc,.docx,.pdf,.xlsx"
          buttonLabel="Tải file báo giá (.docx/.pdf)"
          existingFiles={step1.files}
          onUploadFile={handleUploadSingle}
        />

        <AttachmentFolderTree
          files={step1.files}
          onOpenFile={openFileViewer}
          canRemove={Boolean(editable && onRemoveAttachment)}
          onRemoveFile={(file) => onRemoveAttachment?.('bid_step1', pkg.id, file.id)}
        />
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

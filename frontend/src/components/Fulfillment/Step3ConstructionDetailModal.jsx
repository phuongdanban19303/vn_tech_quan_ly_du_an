import React from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Calendar,
  FileText,
  MapPin,
  NotebookPen,
  Users,
  Wrench,
  X
} from 'lucide-react';
import { CONSTRUCTION_STATUSES } from '../../domain/fulfillment-construction.js';
import { formatDateDdMmYyyy } from '../../utils/dateTimeDefaults.js';
import { formatVnd } from '../../utils/formatters.js';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { isDocumentApprovedLocked } from '../../domain/auth-rbac.js';
import AttachmentChip from '../Common/AttachmentChip.jsx';
import SmartFileUploader from '../Common/SmartFileUploader.jsx';

const STATUS_META = {
  [CONSTRUCTION_STATUSES.DANG_NHAN_LAM]: { label: 'Đang nhận làm', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  [CONSTRUCTION_STATUSES.DA_XONG]: { label: 'Đã xong', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  [CONSTRUCTION_STATUSES.KHONG_LAM_DUOC]: { label: 'Không làm được', cls: 'bg-rose-50 text-rose-700 border-rose-200' }
};

export default function Step3ConstructionDetailModal({
  task,
  linkedBatch = null,
  locations = [],
  partners = [],
  users = [],
  exporting = false,
  onExportHandover,
  onUploadCommitmentFile,
  onClose
}) {
  const { isLeader, canEditTask } = useAuth();
  if (!task) return null;

  const userMap = new Map((users || []).map((u) => [u.id, u]));
  const locMap = new Map((locations || []).map((l) => [l.id, l]));
  const installerMap = new Map((partners || []).filter((p) => p.type === 'INSTALLER').map((p) => [p.id, p]));

  const st = STATUS_META[task.constructionStatus] || STATUS_META[CONSTRUCTION_STATUSES.DANG_NHAN_LAM];
  const loc = task.locationNodeId ? locMap.get(task.locationNodeId) : null;
  const installer = task.installerId ? installerMap.get(task.installerId) : null;
  const assignee = task.assigneeId ? userMap.get(task.assigneeId) : null;
  const editable = canEditTask(task);
  const taskItems = Array.isArray(task.items) ? task.items : [];
  const allowanceCosts = Array.isArray(task.allowanceExtraCosts) ? task.allowanceExtraCosts : [];
  const allowanceSum = allowanceCosts.reduce((s, c) => s + Number(c.amount || 0), 0);
  const commitmentFiles = Array.isArray(task.paymentCommitmentFiles) ? task.paymentCommitmentFiles : [];
  const latestCommitment = commitmentFiles.length > 0 ? commitmentFiles[commitmentFiles.length - 1] : null;
  const commitmentLocked = latestCommitment ? isDocumentApprovedLocked(latestCommitment) : false;

  const promisedLabel = formatDateDdMmYyyy(task.promisedHandoverAt) || task.promisedHandoverAt || '—';
  const completedLabel = formatDateDdMmYyyy(task.completedAt) || task.completedAt || '';

  return createPortal(
    <div
      className="fixed inset-0 z-[70] bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`Chi tiết Phiếu Thi công ${task.code}`}
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="px-2.5 py-0.5 rounded bg-blue-100 text-blue-800 font-mono text-xs font-bold">
              {task.code}
            </span>
            <h3 className="text-base font-bold text-slate-900 truncate">
              Chi tiết Phiếu Thi công — {task.code}
            </h3>
            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-xs font-semibold ${st.cls}`}>
              <span aria-hidden="true" className="text-[9px]">●</span>
              {st.label}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onExportHandover && (
              <button
                type="button"
                disabled={exporting}
                onClick={onExportHandover}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                <FileText className="w-3.5 h-3.5" />
                {exporting ? 'Đang xuất...' : 'Xuất biên bản bàn giao'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Đóng
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Overview & Costs */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5 text-blue-600" />
                Thông tin &amp; Chi phí
              </div>
              <div className="font-bold text-sm text-slate-900">
                {task.workTitle || linkedBatch?.batchName || `Thi công ${task.code}`}
              </div>
              <div className="space-y-1 pt-1 border-t border-slate-200/80 text-slate-700">
                <div className="flex justify-between">
                  <span>Chi phí thuê thợ:</span>
                  <strong className="tabular-nums">{formatVnd(task.laborCost || 0)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Phụ cấp &amp; phát sinh ({allowanceCosts.length}):</span>
                  <strong className="tabular-nums">{formatVnd(allowanceSum)}</strong>
                </div>
                <div className="flex justify-between pt-1 border-t border-slate-200 text-sm">
                  <span className="font-bold text-slate-900">Tổng CP thi công:</span>
                  <strong className="tabular-nums text-blue-700">{formatVnd(task.totalConstructionCost || 0)}</strong>
                </div>
              </div>
            </div>

            {/* Location & Partner */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-sky-600" />
                Điểm thi công &amp; Đối tác
              </div>
              <div className="space-y-1.5 text-slate-700">
                <div>
                  <span className="text-slate-500">Điểm thi công:</span>{' '}
                  <strong className="text-slate-900">{loc?.name || task.locationNodeId || '—'}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Đối tác thi công:</span>{' '}
                  <strong className="text-slate-900">{installer?.name || 'Thuê NCTM trực tiếp'}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Giám sát phụ trách:</span>{' '}
                  <strong className="text-slate-900">{assignee?.fullName || task.assigneeId || '—'}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Thuộc đơn hàng:</span>{' '}
                  <strong className="font-mono text-slate-900">{linkedBatch?.code || '—'}</strong>
                </div>
              </div>
            </div>

            {/* Timeline & External Workers */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                Tiến độ &amp; Cam kết
              </div>
              <div className="space-y-1.5 text-slate-700">
                <div>
                  <span className="text-slate-500">Cam kết bàn giao:</span>{' '}
                  <strong className="text-slate-900">{promisedLabel}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Hoàn thành:</span>{' '}
                  <strong className={completedLabel ? 'text-emerald-700' : 'text-slate-500'}>
                    {completedLabel || 'Chưa hoàn thành'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">Nhân công thuê ngoài:</span>{' '}
                  <strong className="text-slate-900">
                    {task.usesExternalWorkers ? `Có (${(task.externalWorkers || []).length} thợ)` : 'Không'}
                  </strong>
                </div>
              </div>
            </div>
          </div>

          {/* Allowance extra costs list if any */}
          {allowanceCosts.length > 0 && (
            <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
              <div className="text-xs font-bold text-slate-800">Chi tiết Phụ cấp &amp; Phát sinh (Nhóm Có LĐ)</div>
              <div className="flex flex-wrap gap-2">
                {allowanceCosts.map((c, idx) => (
                  <span key={c.id || idx} className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-800">
                    {c.name}: <strong className="tabular-nums">{formatVnd(c.amount)}</strong>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Product Items Table */}
          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <span className="font-bold text-slate-800">
                Hạng mục sản phẩm giao đội này ({taskItems.length} dòng)
              </span>
            </div>
            {taskItems.length === 0 ? (
              <div className="p-4 text-center text-slate-500">Chưa có hạng mục sản phẩm nào.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-50/70 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3 font-semibold w-10">#</th>
                      <th className="py-2 px-3 font-semibold">Tên sản phẩm</th>
                      <th className="py-2 px-3 font-semibold text-right">SL giao</th>
                      <th className="py-2 px-3 font-semibold text-right">Đã xong</th>
                      <th className="py-2 px-3 font-semibold text-right">Tiến độ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {taskItems.map((it, idx) => {
                      const qty = Number(it.qty || 0);
                      const done = Number(it.completedQty ?? 0);
                      const pct = qty > 0 ? Math.min(100, Math.round((done * 100) / qty)) : 0;
                      return (
                        <tr key={`${it.allocationId || it.productId || idx}-${idx}`} className="hover:bg-slate-50/60">
                          <td className="py-2 px-3 text-slate-400 tabular-nums">{idx + 1}</td>
                          <td className="py-2 px-3 font-medium text-slate-900">
                            {it.productName || it.productId || it.allocationId}
                          </td>
                          <td className="py-2 px-3 text-right font-semibold tabular-nums">{qty}</td>
                          <td className="py-2 px-3 text-right font-semibold text-emerald-700 tabular-nums">{done}</td>
                          <td className="py-2 px-3 text-right tabular-nums text-slate-700 font-semibold">{pct}%</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* External workers & Commitment */}
          {task.usesExternalWorkers && (
            <div className="rounded-xl bg-purple-50/50 border border-purple-200 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1.5">
                <div className="font-bold text-purple-900 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  Danh sách Nhân công thuê ngoài (NCTM)
                </div>
                <div className="flex flex-wrap gap-2">
                  {(task.externalWorkers || []).map((w, idx) => (
                    <span key={idx} className="px-2 py-0.5 rounded bg-white border border-purple-200 text-slate-800">
                      {w.fullName} — <strong>{w.phone}</strong>
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {latestCommitment ? (
                  <AttachmentChip
                    file={latestCommitment}
                    scope="construction"
                    entityId={task.id}
                    ownerAssigneeId={task.assigneeId}
                  />
                ) : (
                  <span className="text-rose-700 font-semibold">Chưa có Cam kết thanh toán</span>
                )}
                {(isLeader || (editable && !commitmentLocked)) && onUploadCommitmentFile && (
                  <SmartFileUploader
                    buttonLabel="Tải Cam kết"
                    folderButtonLabel="Thư mục"
                    hint=""
                    onUploadFile={onUploadCommitmentFile}
                  />
                )}
              </div>
            </div>
          )}

          {/* Issue reason & Note */}
          {task.constructionStatus === CONSTRUCTION_STATUSES.KHONG_LAM_DUOC && task.issueReason && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 flex items-start gap-2 text-rose-900">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <strong>Lý do Không làm được (phần chưa xong đã trả về Chưa giao):</strong> {task.issueReason}
              </div>
            </div>
          )}

          {task.note && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-start gap-2 text-slate-700">
              <NotebookPen className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <strong>Ghi chú thi công:</strong> {task.note}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

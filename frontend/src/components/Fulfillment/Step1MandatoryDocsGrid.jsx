import React from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { PROCUREMENT_DOC_TYPES } from '../../domain/fulfillment-procurement.js';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useConfirm } from '../../contexts/ConfirmContext.jsx';
import { isDocumentApprovedLocked } from '../../domain/auth-rbac.js';
import AttachmentChip from '../Common/AttachmentChip.jsx';
import SmartFileUploader from '../Common/SmartFileUploader.jsx';

export const STEP1_DOC_LABELS = {
  [PROCUREMENT_DOC_TYPES.HD_VAO]: 'Hóa đơn đầu vào (HĐ vào)',
  [PROCUREMENT_DOC_TYPES.CO_CQ]: 'CO - CQ (Hàng nhập khẩu)',
  [PROCUREMENT_DOC_TYPES.GTCNXX]: 'Giấy CN xuất xưởng (Hàng VN)'
};

/**
 * Lưới 3 ô chứng từ bắt buộc của Đơn nhập mua (HĐ vào, CO-CQ, Giấy CN xuất xưởng),
 * hỗ trợ Tải file, Chọn thư mục, đánh dấu Đã nhận (Bản cứng) và xem/xóa file đính kèm.
 */
export default function Step1MandatoryDocsGrid({
  batch,
  requiredDocTypes = [],
  docsByType,
  editable = false,
  onUploadDocFile
}) {
  const { isLeader, onRemoveAttachment } = useAuth();
  const confirm = useConfirm();

  if (!batch) return null;

  return (
    <div className="p-2.5 bg-white border-t border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-2">
      {requiredDocTypes.map((docType) => {
        const uploaded = docsByType.get(docType) || [];
        const hasDoc = uploaded.length > 0;
        const latestDoc = uploaded[uploaded.length - 1];
        const latestLocked = hasDoc && isDocumentApprovedLocked(latestDoc);
        const canUploadThis = Boolean(onUploadDocFile) && (isLeader || (editable && !latestLocked));
        const hasReceivedMarker = uploaded.some(
          (f) => f?.fileType === 'HARD_COPY' || f?.storageRef === 'hardcopy://physical'
        );

        return (
          <div
            key={docType}
            className={`rounded-lg border p-2.5 text-xs flex items-center justify-between gap-2 ${
              hasDoc ? 'bg-emerald-50/60 border-emerald-200' : 'bg-amber-50/50 border-amber-200'
            }`}
          >
            <div className="min-w-0">
              <div className="font-semibold text-slate-800">{STEP1_DOC_LABELS[docType]}</div>
              {hasDoc ? (
                <div className="mt-1 flex flex-wrap gap-1">
                  {uploaded.map((f) => {
                    const isReceived = f?.fileType === 'HARD_COPY' || f?.storageRef === 'hardcopy://physical';
                    if (isReceived) {
                      return (
                        <span
                          key={f.id}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800"
                        >
                          <CheckCircle2 className="w-3 h-3 shrink-0" />
                          Đã nhận
                          {canUploadThis && onRemoveAttachment && (
                            <button
                              type="button"
                              aria-label="Xóa đánh dấu Đã nhận"
                              title="Bỏ đánh dấu Đã nhận"
                              onClick={async () => {
                                const ok = await confirm({
                                  title: 'Bỏ đánh dấu Đã nhận',
                                  message: 'Bạn có chắc chắn muốn bỏ đánh dấu "Đã nhận"?'
                                });
                                if (ok) onRemoveAttachment('procurement', batch.id, f.id);
                              }}
                              className="ml-0.5 text-emerald-700 hover:text-rose-600 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </span>
                      );
                    }
                    return (
                      <AttachmentChip
                        key={f.id}
                        file={f}
                        scope="procurement"
                        entityId={batch.id}
                        ownerAssigneeId={batch.assigneeId}
                        hideApproval
                      />
                    );
                  })}
                </div>
              ) : (
                <div className="text-[11px] text-amber-700 mt-0.5">Chưa nhận chứng từ</div>
              )}
            </div>
            {canUploadThis && (
              <div className="shrink-0">
                <SmartFileUploader
                  buttonLabel="Tải file"
                  folderButtonLabel="Thư mục"
                  allowHardCopy={!hasReceivedMarker}
                  hardCopyButtonLabel="Đã nhận"
                  hardCopyLabel="Đã nhận"
                  hardCopyButtonClass="bg-emerald-50 border-emerald-300 hover:bg-emerald-100 text-emerald-700"
                  hint=""
                  existingFiles={uploaded}
                  onUploadFile={(file, meta) => onUploadDocFile(batch.id, docType, file, meta)}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

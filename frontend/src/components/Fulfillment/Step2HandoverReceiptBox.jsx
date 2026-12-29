import React from 'react';
import { CheckCircle2, Trash2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useConfirm } from '../../contexts/ConfirmContext.jsx';
import { isDocumentApprovedLocked } from '../../domain/auth-rbac.js';
import AttachmentChip from '../Common/AttachmentChip.jsx';
import SmartFileUploader from '../Common/SmartFileUploader.jsx';

/**
 * Khối hiển thị và tải Biên bản bàn giao (Bước 2) dùng chung cho Card và Popup Chi tiết.
 */
export default function Step2HandoverReceiptBox({
  delivery,
  editable = false,
  onUploadReceiptFile
}) {
  const { isLeader, onRemoveAttachment } = useAuth();
  const confirm = useConfirm();

  if (!delivery) return null;

  const receiptFiles = Array.isArray(delivery.handoverReceiptFiles) ? delivery.handoverReceiptFiles : [];
  const latestReceipt = receiptFiles.length > 0 ? receiptFiles[receiptFiles.length - 1] : null;
  const receiptLocked = latestReceipt ? isDocumentApprovedLocked(latestReceipt) : false;
  const hasHardCopyMarker = receiptFiles.some(
    (f) => f?.fileType === 'HARD_COPY' || f?.storageRef === 'hardcopy://physical'
  );
  const canUpload = Boolean(onUploadReceiptFile) && (isLeader || (editable && !receiptLocked));

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
        {receiptFiles.length > 0 ? (
          receiptFiles.map((receiptFile, rIdx) => {
            const isReceived =
              receiptFile?.fileType === 'HARD_COPY' || receiptFile?.storageRef === 'hardcopy://physical';
            if (isReceived) {
              return (
                <span
                  key={receiptFile.id || receiptFile.fileId || rIdx}
                  className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800"
                >
                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                  Đã nhận
                  {(isLeader || editable) && onRemoveAttachment && (
                    <button
                      type="button"
                      aria-label="Xóa đánh dấu Đã nhận"
                      title="Bỏ đánh dấu Đã nhận"
                      onClick={async () => {
                        const ok = await confirm({
                          title: 'Bỏ đánh dấu Đã nhận',
                          message: 'Bạn có chắc chắn muốn bỏ đánh dấu "Đã nhận"?'
                        });
                        if (ok) onRemoveAttachment('delivery', delivery.id, receiptFile.id);
                      }}
                      className="ml-0.5 text-emerald-700 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </span>
              );
            }
            return (
              <AttachmentChip
                key={receiptFile.id || receiptFile.fileId || rIdx}
                file={receiptFile}
                scope="delivery"
                entityId={delivery.id}
                ownerAssigneeId={delivery.assigneeId}
                hideApproval
              />
            );
          })
        ) : (
          <span className="text-xs text-amber-700 font-medium">Chưa có Biên bản bàn giao</span>
        )}
      </div>
      {canUpload && (
        <SmartFileUploader
          buttonLabel="Tải Biên bản bàn giao"
          folderButtonLabel="Thư mục"
          allowHardCopy={!hasHardCopyMarker}
          hardCopyButtonLabel="Đã nhận"
          hardCopyLabel="Đã nhận"
          hardCopyButtonClass="bg-emerald-50 border-emerald-300 hover:bg-emerald-100 text-emerald-700"
          hint=""
          existingFiles={receiptFiles}
          onUploadFile={(file, meta) => onUploadReceiptFile(delivery.id, file, meta)}
        />
      )}
    </div>
  );
}

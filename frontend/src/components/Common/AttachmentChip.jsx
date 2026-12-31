import React from 'react';
import { Eye, FileText, Lock, Unlock, ShieldCheck, Trash2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useFileViewer } from '../../contexts/FileViewerContext.jsx';
import { useConfirm } from '../../contexts/ConfirmContext.jsx';
import { isDocumentApprovedLocked } from '../../domain/auth-rbac.js';

export default function AttachmentChip({
  file,
  scope,
  entityId,
  ownerAssigneeId = null,
  label = null,
  hideApproval = false
}) {
  const { currentUser, isLeader, canModifyDoc, onToggleAttachmentApproval, onRemoveAttachment } = useAuth();
  const { openFileViewer } = useFileViewer();
  const confirm = useConfirm();
  const locked = isDocumentApprovedLocked(file);
  const modifyCheck = canModifyDoc(file, ownerAssigneeId);
  const isUploader = Boolean(file?.uploadedBy && currentUser?.id && file.uploadedBy === currentUser.id);
  const canDeleteFile = Boolean(onRemoveAttachment) && (isLeader || (modifyCheck.allowed && isUploader));
  const isHardCopy = file?.fileType === 'HARD_COPY' || file?.storageRef === 'hardcopy://physical';

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] ${
        locked
          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
          : isHardCopy
            ? 'bg-amber-50 border-amber-200 text-amber-800'
            : 'bg-slate-50 border-slate-200 text-slate-700'
      }`}
    >
      {isHardCopy ? (
        <span className="inline-flex items-center gap-1 font-semibold">
          <FileText className="w-3 h-3 shrink-0" />
          <span className="max-w-[180px] truncate">{label || file.fileName || 'Bản cứng (Giấy)'}</span>
        </span>
      ) : (
        <button
          type="button"
          onClick={() => openFileViewer(file)}
          title="Bấm để xem nội dung file"
          className="inline-flex items-center gap-1 hover:underline font-medium cursor-pointer"
        >
          <Eye className="w-3 h-3 shrink-0" />
          <span className="max-w-[180px] truncate">{label || file.fileName}</span>
        </button>
      )}

      {!hideApproval && locked && (
        <span
          title="Leader đã duyệt và khóa chỉnh sửa"
          className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded bg-emerald-100 text-emerald-700 text-[10px] font-semibold"
        >
          <Lock className="w-2.5 h-2.5" />
          Đã duyệt
        </span>
      )}

      {!hideApproval && isLeader && onToggleAttachmentApproval && (
        <button
          type="button"
          onClick={() => onToggleAttachmentApproval(scope, entityId, file.id, !locked)}
          title={locked ? 'Mở khóa để nhân viên sửa lại' : 'Leader duyệt & khóa file này'}
          className={`inline-flex items-center gap-0.5 px-1 rounded text-[10px] font-semibold cursor-pointer ${
            locked
              ? 'text-amber-700 hover:bg-amber-100'
              : 'text-blue-700 hover:bg-blue-100'
          }`}
        >
          {locked ? <Unlock className="w-2.5 h-2.5" /> : <ShieldCheck className="w-2.5 h-2.5" />}
          {locked ? 'Mở khóa' : 'Duyệt'}
        </button>
      )}

      {canDeleteFile && (
        <button
          type="button"
          onClick={async () => {
            const ok = await confirm({
              title: 'Xác nhận xóa file',
              message: `Bạn có chắc chắn muốn xóa file "${label || file.fileName}"? Thao tác này không thể hoàn tác.`
            });
            if (ok) onRemoveAttachment(scope, entityId, file.id);
          }}
          title="Xóa file"
          className="text-rose-500 hover:text-rose-700 cursor-pointer"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      )}
    </span>
  );
}

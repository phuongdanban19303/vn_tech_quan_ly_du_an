import React, { useRef, useState } from 'react';
import { Upload, FolderUp, CheckCircle2, AlertCircle, AlertTriangle, Plus, History, Lock, Unlock, Eye } from 'lucide-react';
import {
  DOC_DEADLINE_STATUS_LABELS,
  DOC_REVIEW_STATUS_LABELS,
  formatDurationDaysHours,
  formatVnDateTime,
  fromDatetimeLocalVn,
  toDatetimeLocalVn
} from '../../utils/biddingFormatters.js';
import { useFileViewer } from '../../contexts/FileViewerContext.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { prepareUploadedFilePayload } from '../../utils/fileStorage.js';
import SmartFileUploader from '../Common/SmartFileUploader.jsx';
import AttachmentFolderTree from '../Common/AttachmentFolderTree.jsx';
import DateTimeInput from '../Common/DateTimeInput.jsx';

export default function Step3DocumentChecklist({
  step3,
  docStatuses,
  users,
  onUpdateDocConfig,
  onUploadDocFile,
  onRemoveDocFile,
  onReviewDoc,
  onUnlockDoc,
  onAddCustomDoc
}) {
  const { openFileViewer } = useFileViewer();
  const { isLeader, currentUser } = useAuth();
  const [uploadTargetId, setUploadTargetId] = useState(null);
  const [expandedDocId, setExpandedDocId] = useState(null);
  const [showAddCustom, setShowAddCustom] = useState(false);
  const [customForm, setCustomForm] = useState({ name: '', isRequired: false });
  const fileInputRef = useRef(null);
  const folderInputRef = useRef(null);

  const statusMap = new Map((docStatuses || []).map((s) => [s.docId, s]));
  const activeUsers = users.filter((u) => u.active !== false);

  const triggerUpload = (docId) => {
    setUploadTargetId(docId);
    fileInputRef.current?.click();
  };

  const triggerFolderUpload = (docId) => {
    setUploadTargetId(docId);
    folderInputRef.current?.click();
  };

  const handleFileChange = async (e) => {
    const picked = Array.from(e.target.files || []);
    if (picked.length === 0 || !uploadTargetId) return;
    const doc = step3.requiredDocuments.find((d) => d.id === uploadTargetId);
    const uploaderId = doc?.ownerId || step3.assigneeId;
    const note = doc?.files?.length > 0 ? 'Bản chỉnh sửa cập nhật trong quá trình rà soát' : 'Bản nộp lần đầu';
    for (const file of picked) {
      const relativePath = file.webkitRelativePath || '';
      const payload = await prepareUploadedFilePayload(file, { uploadedBy: uploaderId, note, relativePath });
      await onUploadDocFile(uploadTargetId, payload);
    }
    e.target.value = '';
    setUploadTargetId(null);
  };

  const handleAddCustomSubmit = (e) => {
    e.preventDefault();
    if (!customForm.name.trim()) return;
    onAddCustomDoc({ name: customForm.name.trim(), isRequired: customForm.isRequired });
    setCustomForm({ name: '', isRequired: false });
    setShowAddCustom(false);
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
            Checklist 6 Bộ Hồ sơ Bắt buộc &amp; Thời hạn Nội bộ (Ngắn hơn hạn đóng thầu)
          </h4>
          <p className="text-[11px] text-slate-500">
            Hồ sơ đã được duyệt sẽ bị khóa sửa; cần Leader mở khóa nếu muốn chỉnh sửa lại.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddCustom((v) => !v)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Thêm hồ sơ bổ sung
        </button>
      </div>

      {showAddCustom && (
        <form onSubmit={handleAddCustomSubmit} className="px-4 py-3 bg-blue-50/50 border-b border-blue-100 flex flex-wrap items-center gap-2 text-xs">
          <input
            value={customForm.name}
            onChange={(e) => setCustomForm({ ...customForm, name: e.target.value })}
            placeholder="Tên hồ sơ bổ sung..."
            className="flex-1 min-w-[200px] rounded-lg border border-slate-200 bg-white px-3 py-1.5"
          />
          <label className="inline-flex items-center gap-1.5 text-slate-700">
            <input
              type="checkbox"
              checked={customForm.isRequired}
              onChange={(e) => setCustomForm({ ...customForm, isRequired: e.target.checked })}
            />
            Bắt buộc nộp
          </label>
          <button
            type="submit"
            className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-medium cursor-pointer"
          >
            Thêm
          </button>
        </form>
      )}

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,.doc,.docx,.xlsx,.xls,.png,.jpg,.jpeg,.zip"
        className="hidden"
        onChange={handleFileChange}
      />
      <input
        ref={folderInputRef}
        type="file"
        webkitdirectory=""
        directory=""
        multiple
        className="hidden"
        onChange={handleFileChange}
      />

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
              <th className="px-4 py-2.5">Bộ hồ sơ</th>
              <th className="px-3 py-2.5">Người phụ trách</th>
              <th className="px-3 py-2.5">Hạn hoàn thành nội bộ (&lt; hạn thầu)</th>
              <th className="px-3 py-2.5">Trạng thái hạn</th>
              <th className="px-3 py-2.5">Rà soát &amp; File</th>
              <th className="px-4 py-2.5 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {step3.requiredDocuments.map((doc) => {
              const evalInfo = statusMap.get(doc.id);
              const deadlineKey = evalInfo?.docDeadlineStatus || doc.docDeadlineStatus || 'on_track';
              const deadlineMeta = DOC_DEADLINE_STATUS_LABELS[deadlineKey] || DOC_DEADLINE_STATUS_LABELS.on_track;
              const reviewMeta = DOC_REVIEW_STATUS_LABELS[doc.status] || DOC_REVIEW_STATUS_LABELS.missing;
              const isExpanded = expandedDocId === doc.id;
              const isApproved = doc.status === 'approved';
              const hasFile = doc.files.length > 0;

              let dueCountdownText = null;
              if (hasFile) {
                dueCountdownText = deadlineKey === 'late_uploaded'
                  ? `Đã nộp trễ ${formatDurationDaysHours(evalInfo?.lateHours)}`
                  : 'Đã nộp đúng hạn nội bộ';
              } else if (evalInfo?.remainingHoursToDocDue !== null && evalInfo?.remainingHoursToDocDue !== undefined) {
                dueCountdownText = evalInfo.remainingHoursToDocDue >= 0
                  ? `Còn ${formatDurationDaysHours(evalInfo.remainingHoursToDocDue)} tới hạn nội bộ`
                  : `Quá hạn nội bộ ${formatDurationDaysHours(Math.abs(evalInfo.remainingHoursToDocDue))}`;
              }

              return (
                <React.Fragment key={doc.id}>
                  <tr className="hover:bg-slate-50/70 align-top">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                        <span>{doc.name}</span>
                        {doc.isRequired && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px] font-semibold">
                            Bắt buộc
                          </span>
                        )}
                        {isApproved && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">
                            <Lock className="w-2.5 h-2.5" />
                            Khóa sửa
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {doc.firstUploadedAt
                          ? `Nộp lần đầu: ${formatVnDateTime(doc.firstUploadedAt)}`
                          : 'Chưa có file hợp lệ'}
                      </div>
                    </td>

                    <td className="px-3 py-3">
                      <select
                        aria-label={`Người phụ trách ${doc.name}`}
                        disabled={isApproved || !isLeader}
                        value={doc.ownerId || ''}
                        onChange={(e) => onUpdateDocConfig(doc.id, { ownerId: e.target.value })}
                        className="w-full max-w-[180px] rounded border border-slate-200 px-2 py-1 bg-white text-xs disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                      >
                        <option value="">-- Chưa phân công --</option>
                        {activeUsers.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.fullName}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="px-3 py-3 space-y-1">
                      <DateTimeInput
                        compact
                        ariaLabel={`Hạn nội bộ ${doc.name}`}
                        defaultTime="endOfDay"
                        disabled={isApproved || !isLeader}
                        value={toDatetimeLocalVn(doc.targetDueAt)}
                        onChange={(val) => {
                          if (!val) return;
                          onUpdateDocConfig(doc.id, { targetDueAt: fromDatetimeLocalVn(val) });
                        }}
                      />
                      {dueCountdownText && (
                        <div className={`text-[11px] ${hasFile && deadlineKey === 'on_track' ? 'text-emerald-700 font-medium' : 'text-slate-500'}`}>
                          {dueCountdownText}
                        </div>
                      )}
                    </td>

                    <td className="px-3 py-3">
                      <span className={`inline-flex px-2 py-0.5 rounded-full border text-[11px] font-medium ${deadlineMeta.badgeClass}`}>
                        {deadlineMeta.label}
                      </span>
                      {evalInfo?.lateHours > 0 && (
                        <div className="mt-1 text-[11px] text-rose-600">
                          Trễ {formatDurationDaysHours(evalInfo.lateHours)}
                        </div>
                      )}
                    </td>

                    <td className="px-3 py-3 space-y-1.5">
                      <span className={`inline-flex px-2 py-0.5 rounded-full border text-[11px] font-medium ${reviewMeta.badgeClass}`}>
                        {reviewMeta.label}
                      </span>
                      <div className="text-[11px] text-slate-600">
                        {doc.files.length > 0 ? (() => {
                          const latestFile = doc.files[doc.files.length - 1];
                          const displayName = latestFile.fileName || `v${latestFile.version}`;
                          return (
                            <button
                              type="button"
                              onClick={() => openFileViewer(latestFile)}
                              className="inline-flex items-center gap-1 max-w-[220px] text-blue-700 hover:text-blue-900 hover:underline font-medium cursor-pointer"
                              title={`Bấm để xem: ${displayName} (v${latestFile.version})`}
                            >
                              <Eye className="w-3 h-3 shrink-0" />
                              <span className="truncate">{displayName}</span>
                              {doc.files.length > 1 && (
                                <span className="shrink-0 text-[10px] text-slate-500 font-normal">
                                  (+{doc.files.length - 1})
                                </span>
                              )}
                            </button>
                          );
                        })() : (
                          <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            Chưa đính kèm file — có thể bổ sung sau
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3 text-right space-y-1.5">
                      {(() => {
                        const isOwner = isLeader || doc.ownerId === currentUser?.id;
                        return (
                          <div className="flex justify-end flex-wrap gap-1.5">
                            {!isApproved && isOwner && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => triggerUpload(doc.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-medium cursor-pointer"
                                >
                                  <Upload className="w-3 h-3" />
                                  {doc.files.length > 0 ? 'Tải bản sửa' : 'Tải file'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => triggerFolderUpload(doc.id)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-medium cursor-pointer"
                                  title="Tải lên cả thư mục"
                                >
                                  <FolderUp className="w-3 h-3" />
                                  Thư mục
                                </button>
                              </>
                            )}

                            {!isApproved && !isOwner && (
                              <span className="text-[11px] text-slate-400 px-2 py-1">Chỉ xem</span>
                            )}

                            {isLeader && !isApproved && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onReviewDoc(doc.id, { status: 'approved', reviewNote: 'Đã kiểm tra đạt yêu cầu' })}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-medium cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  Duyệt
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onReviewDoc(doc.id, { status: 'revision_needed', reviewNote: 'Cần sửa sai sót' })}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-[11px] font-medium cursor-pointer"
                                >
                                  <AlertCircle className="w-3 h-3" />
                                  Cần sửa
                                </button>
                              </>
                            )}

                            {isLeader && isApproved && (
                              <button
                                type="button"
                                onClick={() =>
                                  onUnlockDoc(doc.id, {
                                    leaderId: currentUser?.id || activeUsers[0]?.id,
                                    reason: 'Leader mở khóa chỉnh sửa'
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-medium cursor-pointer"
                              >
                                <Unlock className="w-3 h-3" />
                                Leader mở khóa
                              </button>
                            )}

                            {(doc.files.length > 0 || (!isApproved && isOwner)) && (
                              <button
                                type="button"
                                onClick={() => setExpandedDocId(isExpanded ? null : doc.id)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[11px] cursor-pointer"
                                title="Mở danh sách & tải nhiều file / thư mục"
                              >
                                <History className="w-3 h-3" />
                                {doc.files.length}
                              </button>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                  </tr>

                  {isExpanded && (
                    <tr className="bg-slate-50/70">
                      <td colSpan={6} className="px-6 py-3 space-y-2.5">
                        {!isApproved && (isLeader || doc.ownerId === currentUser?.id) && (
                          <SmartFileUploader
                            accept=".pdf,.doc,.docx,.xlsx,.xls,.png,.jpg,.jpeg,.zip"
                            buttonLabel={doc.files.length > 0 ? 'Tải thêm file / bản sửa' : 'Tải nhiều file'}
                            existingFiles={doc.files}
                            onUploadFile={async (file, { relativePath } = {}) => {
                              const uploaderId = doc.ownerId || step3.assigneeId;
                              const note = doc.files?.length > 0 ? 'Bản chỉnh sửa cập nhật trong quá trình rà soát' : 'Bản nộp lần đầu';
                              const payload = await prepareUploadedFilePayload(file, {
                                uploadedBy: uploaderId,
                                note,
                                relativePath: relativePath || ''
                              });
                              await onUploadDocFile(doc.id, payload);
                              return payload;
                            }}
                          />
                        )}
                        {doc.files.length > 0 && (
                          <>
                            <div className="text-[11px] font-semibold text-slate-700">
                              Lịch sử phiên bản file — {doc.name}
                            </div>
                            <AttachmentFolderTree
                              files={doc.files}
                              onOpenFile={openFileViewer}
                              canRemove={!isApproved}
                              onRemoveFile={(file) => onRemoveDocFile(doc.id, file.id)}
                            />
                          </>
                        )}
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

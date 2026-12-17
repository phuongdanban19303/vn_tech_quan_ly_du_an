import React, { useEffect, useState } from 'react';
import { Upload, CheckCircle2, AlertTriangle, Plus, FileCheck2, FileText, Eye, Lock } from 'lucide-react';
import {
  ACCEPTANCE_APPROVAL_STATUSES,
  ACCEPTANCE_ROLES
} from '../../domain/fulfillment-acceptance.js';
import { useFileViewer } from '../../contexts/FileViewerContext.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { prepareUploadedFilePayload } from '../../utils/fileStorage.js';

const APPROVAL_META = {
  [ACCEPTANCE_APPROVAL_STATUSES.CHUA_NOP]: { label: 'Chưa nộp', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  [ACCEPTANCE_APPROVAL_STATUSES.CHUA_DUOC_DUYET]: { label: 'Chưa được duyệt', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  [ACCEPTANCE_APPROVAL_STATUSES.DA_DUOC_DUYET]: { label: 'Đã được duyệt', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
};

export default function Step5AcceptancePanel({
  dossier,
  users,
  procurements,
  deliveries = [],
  constructions,
  batchGate,
  onUpdateMeta,
  onAddDoc,
  onUploadFile,
  onUpdateDocStatus,
  onCompleteAcceptance
}) {
  const { openFileViewer } = useFileViewer();
  const { isLeader, canEditTask, currentUser } = useAuth();
  const [errorMsg, setErrorMsg] = useState('');
  const [newDocName, setNewDocName] = useState('');
  const [showAddDoc, setShowAddDoc] = useState(false);
  const [notesDraft, setNotesDraft] = useState(dossier?.stakeholderNotes || '');

  useEffect(() => {
    setNotesDraft(dossier?.stakeholderNotes || '');
  }, [dossier?.id, dossier?.stakeholderNotes]);

  if (!dossier) return null;

  const canEditDossier = canEditTask(dossier);

  const docs = dossier.documents || [];
  const requiredDocs = docs.filter((d) => d.isRequired);
  const approvedRequiredCount = requiredDocs.filter((d) => d.approvalStatus === ACCEPTANCE_APPROVAL_STATUSES.DA_DUOC_DUYET).length;
  const unfinishedConstructions = constructions.filter((c) => c.constructionStatus !== 'da_xong' || !c.handoverConfirmed).length;
  const totalStep1Docs = procurements.reduce((s, p) => s + (p.documents?.length || 0), 0);
  const isCompleted = dossier.acceptanceStatus === 'completed';

  const runSafe = async (fn) => {
    setErrorMsg('');
    try {
      await fn();
    } catch (err) {
      setErrorMsg(err.message || 'Thao tác không hợp lệ.');
    }
  };

  const handleUpload = async (docId, event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const payload = await prepareUploadedFilePayload(file, {
      uploadedBy: dossier.assigneeId || users[0]?.id
    });
    await runSafe(async () => {
      await onUploadFile(docId, payload);
      event.target.value = '';
    });
  };

  const handleAddCustomDoc = async (e) => {
    e.preventDefault();
    if (!newDocName.trim()) return;
    await runSafe(async () => {
      await onAddDoc({ name: newDocName.trim(), isRequired: false });
      setNewDocName('');
      setShowAddDoc(false);
    });
  };

  const commitStakeholderNotes = () => {
    const trimmed = notesDraft;
    if (trimmed === (dossier.stakeholderNotes || '')) return;
    runSafe(() => onUpdateMeta({ stakeholderNotes: trimmed }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Bước 5: Bàn giao Nghiệm thu (BGNThu) & Lưu trữ Hồ sơ Tập trung</h3>
          <p className="text-xs text-slate-500">
            Tập trung toàn bộ Hợp đồng (tự kế thừa từ Đấu thầu), Biên bản bàn giao đủ chữ ký và bộ CO-CQ/GTCNXX với 3 trạng thái kiểm soát: <strong>Chưa nộp</strong> · <strong>Chưa được duyệt</strong> · <strong>Đã được duyệt</strong>.
          </p>
        </div>

        {isLeader && (
          <button
            type="button"
            disabled={isCompleted}
            onClick={() => runSafe(() => onCompleteAcceptance())}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold ${
              isCompleted
                ? 'bg-emerald-100 text-emerald-800 cursor-default'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
            }`}
          >
            <FileCheck2 className="w-4 h-4" />
            {isCompleted ? 'Đã hoàn tất Bàn giao Nghiệm thu' : 'Chốt Hoàn tất Nghiệm thu'}
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Assignee & Stakeholders */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Người phụ trách BGNThu (1 người)</label>
          <select
            disabled={!isLeader}
            value={dossier.assigneeId || ''}
            onChange={(e) => runSafe(() => onUpdateMeta({ assigneeId: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white disabled:bg-slate-100"
          >
            <option value="">-- Chưa phân công (Tự gán sau) --</option>
            {users.map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}
          </select>
        </div>
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Vai trò đảm nhiệm</label>
          <select
            disabled={!isLeader}
            value={dossier.assigneeRole || ACCEPTANCE_ROLES.NGUOI_PHU_TRACH_DA}
            onChange={(e) => runSafe(() => onUpdateMeta({ assigneeRole: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white disabled:bg-slate-100"
          >
            <option value={ACCEPTANCE_ROLES.NGUOI_PHU_TRACH_DA}>Người phụ trách Dự án</option>
            <option value={ACCEPTANCE_ROLES.KE_TOAN}>Kế toán</option>
          </select>
        </div>
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Đại diện các bên liên quan</label>
          <input
            type="text"
            disabled={!canEditDossier}
            value={notesDraft}
            onChange={(e) => setNotesDraft(e.target.value)}
            onBlur={commitStakeholderNotes}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              }
            }}
            placeholder="Chủ đầu tư, BGH nhà trường, liên danh..."
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs disabled:bg-slate-100"
          />
        </div>
      </div>

      {/* Readiness Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-slate-500">Hồ sơ bắt buộc đã duyệt</div>
          <div className="text-base font-bold text-slate-900 mt-0.5 tabular-nums">
            {approvedRequiredCount} / {requiredDocs.length} bộ
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-slate-500">Phiếu Bước 4 Thi công còn dang dở</div>
          <div className={`text-base font-bold mt-0.5 tabular-nums ${unfinishedConstructions > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
            {unfinishedConstructions} phiếu {unfinishedConstructions === 0 ? '(Sẵn sàng)' : '(Cần xong trước khi chốt)'}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-slate-500">Đối chiếu chứng từ Bước 1 (CO-CQ / GTCNXX)</div>
          <div className="text-base font-bold text-blue-700 mt-0.5 tabular-nums">
            {totalStep1Docs} file từ {procurements.length} lô nhập ({batchGate?.summary?.deliveredBatches ?? deliveries.filter((d) => d.status === 'delivered').length} lô đã giao)
          </div>
        </div>
      </div>

      {/* Documents Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-800">Danh mục Hồ sơ Hợp đồng &amp; Bàn giao Nghiệm thu</span>
          {isLeader && (
            <button
              type="button"
              onClick={() => setShowAddDoc((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Thêm hồ sơ bổ sung
            </button>
          )}
        </div>

        {showAddDoc && (
          <form onSubmit={handleAddCustomDoc} className="p-3 bg-slate-50 border-b border-slate-200 flex gap-2">
            <input
              type="text"
              required
              value={newDocName}
              onChange={(e) => setNewDocName(e.target.value)}
              placeholder="Tên hồ sơ bổ sung (VD: Biên bản thanh lý, Hóa đơn đầu ra...)"
              className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
            />
            <button type="submit" className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">Thêm</button>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-3 font-semibold">Hạng mục hồ sơ</th>
                <th className="py-2.5 px-3 font-semibold">File đính kèm</th>
                <th className="py-2.5 px-3 font-semibold">Trạng thái kiểm soát</th>
                <th className="py-2.5 px-3 font-semibold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {docs.map((doc) => {
                const st = APPROVAL_META[doc.approvalStatus] || APPROVAL_META.chua_nop;
                const files = doc.files || [];
                return (
                  <tr key={doc.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900 flex flex-wrap items-center gap-1.5">
                        {doc.name}
                        {doc.isRequired && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px] font-semibold">Bắt buộc</span>
                        )}
                        {doc.inheritedFromBidding && (
                          <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-semibold">
                            Kế thừa Đấu thầu
                          </span>
                        )}
                      </div>
                      {doc.note && <div className="text-[11px] text-slate-500 mt-0.5">{doc.note}</div>}
                    </td>
                    <td className="py-2.5 px-3">
                      {files.length === 0 ? (
                        <span className="text-slate-400">Chưa có file</span>
                      ) : (
                        <div className="flex flex-col items-start gap-1">
                          {files.map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => openFileViewer(f)}
                              className="inline-flex items-center gap-1 text-blue-700 hover:text-blue-900 hover:underline font-medium cursor-pointer text-left"
                              title="Bấm để xem file hồ sơ"
                            >
                              <FileText className="w-3 h-3 shrink-0" />
                              {f.sourceDocName && doc.inheritedFromBidding && (
                                <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold shrink-0">
                                  {f.sourceDocName}
                                </span>
                              )}
                              <span>{f.fileName} (v{f.version || 1})</span>
                              <Eye className="w-3 h-3 opacity-70 shrink-0" />
                            </button>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${st.cls}`}>
                        {st.label}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {(() => {
                        const isApprovedLocked = doc.approvalStatus === ACCEPTANCE_APPROVAL_STATUSES.DA_DUOC_DUYET;
                        const canUploadThisDoc = isLeader || (canEditDossier && !isApprovedLocked);
                        return (
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            {canUploadThisDoc ? (
                              <>
                                <label className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-medium cursor-pointer">
                                  <Upload className="w-3 h-3" />
                                  Tải file
                                  <input type="file" className="hidden" onChange={(e) => handleUpload(doc.id, e)} />
                                </label>
                                {files.length === 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      runSafe(() =>
                                        onUploadFile(doc.id, {
                                          fileName: `${doc.docType}-v1.pdf`,
                                          sizeBytes: 180000,
                                          uploadedBy: currentUser?.id || dossier.assigneeId || users[0]?.id
                                        })
                                      )
                                    }
                                    className="px-2 py-1 rounded bg-slate-800 text-white text-[11px] font-medium cursor-pointer"
                                  >
                                    +PDF
                                  </button>
                                )}
                              </>
                            ) : isApprovedLocked ? (
                              <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
                                <Lock className="w-3 h-3" />
                                Đã duyệt (Khóa)
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-400">Chỉ xem</span>
                            )}
                            {isLeader && (
                              <select
                                aria-label={`Trạng thái duyệt ${doc.name}`}
                                value={doc.approvalStatus}
                                onChange={(e) =>
                                  runSafe(() =>
                                    onUpdateDocStatus(doc.id, {
                                      approvalStatus: e.target.value,
                                      reviewerId: currentUser?.id || users[0]?.id
                                    })
                                  )
                                }
                                className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium"
                              >
                                <option value={ACCEPTANCE_APPROVAL_STATUSES.CHUA_NOP}>Chưa nộp</option>
                                <option value={ACCEPTANCE_APPROVAL_STATUSES.CHUA_DUOC_DUYET}>Chưa được duyệt</option>
                                <option value={ACCEPTANCE_APPROVAL_STATUSES.DA_DUOC_DUYET}>Đã được duyệt</option>
                              </select>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import { Upload, CheckCircle2, AlertTriangle, Plus, FileCheck2, FileText, Eye, Lock, NotebookPen, PackageCheck } from 'lucide-react';
import {
  ACCEPTANCE_APPROVAL_STATUSES,
  ACCEPTANCE_ROLES
} from '../../domain/fulfillment-acceptance.js';
import { summarizeStep4AcceptanceGoods } from '../../domain/fulfillment-construction.js';
import { useFileViewer } from '../../contexts/FileViewerContext.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { prepareUploadedFilePayload } from '../../utils/fileStorage.js';
import SmartFileUploader from '../Common/SmartFileUploader.jsx';

const APPROVAL_META = {
  [ACCEPTANCE_APPROVAL_STATUSES.CHUA_NOP]: { label: 'Chưa nộp', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  [ACCEPTANCE_APPROVAL_STATUSES.CHUA_DUOC_DUYET]: { label: 'Chưa được duyệt', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  [ACCEPTANCE_APPROVAL_STATUSES.DA_DUOC_DUYET]: { label: 'Đã được duyệt', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
};

export default function Step5AcceptancePanel({
  dossier,
  users,
  procurements = [],
  deliveries = [],
  constructions = [],
  allocations = [],
  products = [],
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
  const [goodsFilter, setGoodsFilter] = useState('all'); // all | install | non_install
  const [notesDraft, setNotesDraft] = useState(dossier?.stakeholderNotes || '');

  const goodsStats = useMemo(
    () =>
      summarizeStep4AcceptanceGoods({
        procurements,
        deliveries,
        constructions,
        allocations,
        products
      }),
    [procurements, deliveries, constructions, allocations, products]
  );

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

  const handleUploadSingle = async (docId, file, { relativePath } = {}) => {
    const payload = await prepareUploadedFilePayload(file, {
      uploadedBy: dossier.assigneeId || users[0]?.id,
      relativePath: relativePath || ''
    });
    await runSafe(async () => {
      await onUploadFile(docId, payload);
    });
    return payload;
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
          <h3 className="text-sm font-bold text-slate-900">Bước 4: Bàn giao Nghiệm thu (BGNThu) & Lưu trữ Hồ sơ Tập trung</h3>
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
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Người phụ trách BGNThu (1 người)</label>
          <select
            disabled={!isLeader}
            value={dossier.assigneeId || ''}
            onChange={(e) => runSafe(() => onUpdateMeta({ assigneeId: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white disabled:bg-slate-100"
          >
            <option value="">-- Chưa phân công (Tự gán sau) --</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.fullName}
              </option>
            ))}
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
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="bg-white border border-emerald-200 rounded-xl p-3">
          <div className="text-emerald-700 font-semibold">Tổng số hàng đã bàn giao</div>
          <div className="text-base font-bold text-emerald-700 mt-0.5 tabular-nums">
            {goodsStats.totals.totalHandedOverQty.toLocaleString('vi-VN')} / {goodsStats.totals.totalOrderedQty.toLocaleString('vi-VN')} SP
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            Có LĐ đã lắp: <strong>{goodsStats.totals.totalInstalledQty.toLocaleString('vi-VN')}</strong> · Không LĐ đã giao: <strong>{goodsStats.totals.totalNonInstallHandedOverQty.toLocaleString('vi-VN')}</strong>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-slate-500">Hồ sơ bắt buộc đã duyệt</div>
          <div className="text-base font-bold text-slate-900 mt-0.5 tabular-nums">
            {approvedRequiredCount} / {requiredDocs.length} bộ
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-slate-500">Phiếu Bước 3 Thi công còn dang dở</div>
          <div className={`text-base font-bold mt-0.5 tabular-nums ${unfinishedConstructions > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
            {unfinishedConstructions} phiếu {unfinishedConstructions === 0 ? '(Sẵn sàng)' : '(Cần xong trước khi chốt)'}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-slate-500">Đối chiếu chứng từ Bước 1 (CO-CQ / GTCNXX)</div>
          <div className="text-base font-bold text-blue-700 mt-0.5 tabular-nums">
            {totalStep1Docs} file từ {procurements.length} đơn hàng nhập ({batchGate?.summary?.deliveredBatches ?? deliveries.filter((d) => d.status === 'delivered').length} đơn hàng đã giao)
          </div>
        </div>
      </div>

      {/* Project Products Handover Summary Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <PackageCheck className="w-4 h-4 text-emerald-600" />
            <span className="text-xs font-bold text-slate-800">
              Danh sách Sản phẩm của Dự án ({goodsStats.items.length} mặt hàng)
            </span>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-semibold">
            {[
              { id: 'all', label: `Tất cả (${goodsStats.items.length})` },
              { id: 'install', label: `Có lắp đặt (${goodsStats.items.filter((i) => i.requiresInstallation).length})` },
              { id: 'non_install', label: `Không lắp đặt (${goodsStats.items.filter((i) => !i.requiresInstallation).length})` }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setGoodsFilter(tab.id)}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                  goodsFilter === tab.id ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2 px-3 font-semibold">Mã SP</th>
                <th className="py-2 px-3 font-semibold">Tên sản phẩm</th>
                <th className="py-2 px-3 font-semibold">Phân loại</th>
                <th className="py-2 px-3 font-semibold">ĐVT</th>
                <th className="py-2 px-3 font-semibold text-right">Tổng mua</th>
                <th className="py-2 px-3 font-semibold text-right">Đã đến điểm LĐ</th>
                <th className="py-2 px-3 font-semibold text-right">Đã lắp xong</th>
                <th className="py-2 px-3 font-semibold text-right">Đã bàn giao</th>
                <th className="py-2 px-3 font-semibold text-right">Còn thiếu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(() => {
                const visibleItems = goodsStats.items.filter((it) => {
                  if (goodsFilter === 'install') return it.requiresInstallation;
                  if (goodsFilter === 'non_install') return !it.requiresInstallation;
                  return true;
                });
                if (visibleItems.length === 0) {
                  return (
                    <tr>
                      <td colSpan={9} className="py-6 text-center text-slate-400">
                        Chưa có sản phẩm nào trong dự án.
                      </td>
                    </tr>
                  );
                }
                return visibleItems.map((it) => (
                  <tr key={it.key} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-mono text-slate-600">{it.sku}</td>
                    <td className="py-2 px-3 font-medium text-slate-900">{it.productName}</td>
                    <td className="py-2 px-3">
                      <span className="px-1.5 py-0.5 rounded border border-slate-200 bg-slate-50 text-slate-600 text-[11px] font-medium">
                        {it.requiresInstallation ? 'Có LĐ' : 'Không LĐ'}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-slate-500">{it.unit}</td>
                    <td className="py-2 px-3 text-right tabular-nums font-medium">{it.orderedQty.toLocaleString('vi-VN')}</td>
                    <td className="py-2 px-3 text-right tabular-nums text-blue-700">{it.deliveredAtSiteQty.toLocaleString('vi-VN')}</td>
                    <td className="py-2 px-3 text-right tabular-nums text-slate-700">
                      {it.requiresInstallation ? it.installedQty.toLocaleString('vi-VN') : '—'}
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums font-bold text-emerald-700">
                      {it.handedOverQty.toLocaleString('vi-VN')}
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums">
                      {it.shortageQty > 0 ? (
                        <span className="font-semibold text-amber-700">{it.shortageQty.toLocaleString('vi-VN')}</span>
                      ) : (
                        <span className="text-emerald-700 font-semibold">Đủ</span>
                      )}
                    </td>
                  </tr>
                ));
              })()}
            </tbody>
          </table>
        </div>
      </div>

      {/* Documents Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-800">Danh mục Hồ sơ Hợp đồng &amp; Bàn giao Nghiệm thu</span>
          <button
            type="button"
            onClick={() => setShowAddDoc((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm hồ sơ bổ sung
          </button>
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
                      {doc.note && (
                        <div className="inline-flex items-start gap-1 text-[11px] text-slate-600 mt-0.5">
                          <NotebookPen className="w-3 h-3 text-blue-600 shrink-0 mt-0.5" />
                          <span>{doc.note}</span>
                        </div>
                      )}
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
                                <SmartFileUploader
                                  buttonLabel="Tải file"
                                  folderButtonLabel="Thư mục"
                                  hint=""
                                  existingFiles={files}
                                  onUploadFile={(file, meta) => handleUploadSingle(doc.id, file, meta)}
                                />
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

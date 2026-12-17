import React, { useState } from 'react';
import { Plus, Upload, CheckCircle2, AlertTriangle, Users, FileText, Wrench, FileSpreadsheet, Eye } from 'lucide-react';
import { CONSTRUCTION_STATUSES } from '../../domain/fulfillment-construction.js';
import { IMPORT_ENTITY_TYPES } from '../../domain/excel-bulk-import.js';
import { getLeafLocations } from '../../domain/partners-locations.js';
import { formatVnd } from '../../utils/formatters.js';
import { useFileViewer } from '../../contexts/FileViewerContext.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import AttachmentChip from '../Common/AttachmentChip.jsx';
import { isDocumentApprovedLocked } from '../../domain/auth-rbac.js';
import { prepareUploadedFilePayload } from '../../utils/fileStorage.js';
import LocationTreeSelect from '../Common/LocationTreeSelect.jsx';
import ExcelImportModal from '../Common/ExcelImportModal.jsx';

const CONSTRUCTION_STATUS_META = {
  [CONSTRUCTION_STATUSES.DANG_NHAN_LAM]: { label: 'Đang nhận làm', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  [CONSTRUCTION_STATUSES.DA_XONG]: { label: 'Đã xong', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  [CONSTRUCTION_STATUSES.KHONG_LAM_DUOC]: { label: 'Không làm được', cls: 'bg-rose-50 text-rose-700 border-rose-200' }
};

export default function Step4ConstructionPanel({
  project,
  constructions,
  procurements = [],
  deliveries = [],
  partners,
  locations,
  users,
  onCreateConstruction,
  onBulkImportConstructions,
  onUpdateConstruction,
  onAddCommitmentFile
}) {
  const { openFileViewer } = useFileViewer();
  const { isLeader, canEditTask } = useAuth();
  const projectLocations = locations.filter((l) => l.projectId === project.id && l.active !== false);
  const leafLocations = getLeafLocations(project.id, locations);
  const locMap = new Map(projectLocations.map((l) => [l.id, l]));
  const installers = partners.filter((p) => p.type === 'INSTALLER');
  const installerMap = new Map(installers.map((i) => [i.id, i]));
  const userMap = new Map(users.map((u) => [u.id, u]));
  const delMap = new Map(deliveries.map((d) => [d.id, d]));
  const procMap = new Map(procurements.map((p) => [p.id, p]));

  // Only Có LĐ batches can be selected for Step 4
  const installableDeliveries = deliveries.filter((d) => d.requiresInstallation !== false);
  const installableProcs = procurements.filter(
    (p) => p.requiresInstallation !== false && !deliveries.some((d) => d.procurementBatchId === p.id)
  );

  const [showCreate, setShowCreate] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [failModalTask, setFailModalTask] = useState(null);
  const [failReason, setFailReason] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [form, setForm] = useState({
    code: `TC-${project.code}-${String(constructions.length + 1).padStart(2, '0')}`,
    selectedBatchRef: '', // "del:<id>" | "proc:<id>" | ""
    workTitle: '',
    assigneeId: users[0]?.id || '',
    locationNodeId: leafLocations[0]?.id || '',
    installerId: installers[0]?.id || '',
    promisedHandoverAt: '',
    usesExternalWorkers: false,
    workerName: '',
    workerPhone: '',
    laborCost: 0,
    allowanceName: '',
    allowanceAmount: 0,
    note: ''
  });

  const handleOpenCreate = () => {
    setErrorMsg('');
    const firstDel = installableDeliveries[0] || null;
    const firstProc = !firstDel ? (installableProcs[0] || null) : null;
    const defaultRef = firstDel ? `del:${firstDel.id}` : (firstProc ? `proc:${firstProc.id}` : '');
    const defaultTitle = firstDel?.batchName || firstProc?.batchName || '';
    const defaultLoc = firstDel?.locationNodeId || leafLocations[0]?.id || '';

    setForm((prev) => ({
      ...prev,
      code: `TC-${project.code}-${String(constructions.length + 1).padStart(2, '0')}`,
      assigneeId: prev.assigneeId || users[0]?.id || '',
      installerId: prev.installerId || installers[0]?.id || '',
      selectedBatchRef: defaultRef,
      workTitle: defaultTitle,
      locationNodeId: defaultLoc,
      usesExternalWorkers: false,
      workerName: '',
      workerPhone: '',
      laborCost: 0,
      allowanceName: '',
      allowanceAmount: 0,
      note: ''
    }));
    setShowCreate(true);
  };

  const handleSelectBatchRef = (refValue) => {
    if (refValue.startsWith('del:')) {
      const del = delMap.get(refValue.slice(4));
      setForm((prev) => ({
        ...prev,
        selectedBatchRef: refValue,
        workTitle: del?.batchName || prev.workTitle,
        locationNodeId: del?.locationNodeId || prev.locationNodeId
      }));
      return;
    }
    if (refValue.startsWith('proc:')) {
      const proc = procMap.get(refValue.slice(5));
      setForm((prev) => ({
        ...prev,
        selectedBatchRef: refValue,
        workTitle: proc?.batchName || prev.workTitle
      }));
      return;
    }
    setForm((prev) => ({ ...prev, selectedBatchRef: '' }));
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const allowanceExtraCosts = form.allowanceName.trim()
        ? [{ name: form.allowanceName.trim(), amount: Number(form.allowanceAmount || 0) }]
        : [];
      const externalWorkers = form.usesExternalWorkers
        ? [{ fullName: form.workerName, phone: form.workerPhone }]
        : [];

      let deliveryBatchId = null;
      let procurementBatchId = null;
      if (form.selectedBatchRef.startsWith('del:')) {
        deliveryBatchId = form.selectedBatchRef.slice(4);
        procurementBatchId = delMap.get(deliveryBatchId)?.procurementBatchId || null;
      } else if (form.selectedBatchRef.startsWith('proc:')) {
        procurementBatchId = form.selectedBatchRef.slice(5);
      }

      await onCreateConstruction({
        code: form.code,
        deliveryBatchId,
        procurementBatchId,
        workTitle: form.workTitle,
        assigneeId: form.assigneeId,
        locationNodeId: form.locationNodeId,
        installerId: form.installerId || null,
        usesExternalWorkers: form.usesExternalWorkers,
        externalWorkers,
        promisedHandoverAt: form.promisedHandoverAt || null,
        laborCost: Number(form.laborCost || 0),
        allowanceExtraCosts,
        note: form.note
      });
      setShowCreate(false);
    } catch (err) {
      setErrorMsg(err.message || 'Không thể tạo phiếu thi công.');
    }
  };

  const handleMarkDone = async (task) => {
    setErrorMsg('');
    try {
      await onUpdateConstruction(task.id, {
        constructionStatus: CONSTRUCTION_STATUSES.DA_XONG,
        completedAt: task.completedAt || new Date().toISOString().slice(0, 10),
        handoverConfirmed: true
      });
    } catch (err) {
      setErrorMsg(err.message || 'Không thể chốt hoàn thành thi công.');
    }
  };

  const handleSubmitFail = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await onUpdateConstruction(failModalTask.id, {
        constructionStatus: CONSTRUCTION_STATUSES.KHONG_LAM_DUOC,
        issueReason: failReason
      });
      setFailModalTask(null);
      setFailReason('');
    } catch (err) {
      setErrorMsg(err.message || 'Không thể cập nhật trạng thái.');
    }
  };

  const handleUploadCommitment = async (taskId, fileEvent) => {
    const file = fileEvent.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      const payload = await prepareUploadedFilePayload(file, {
        uploadedBy: users[0]?.id
      });
      await onAddCommitmentFile(taskId, payload);
      fileEvent.target.value = '';
    } catch (err) {
      setErrorMsg(err.message || 'Không thể tải văn bản cam kết.');
    }
  };

  const handleQuickCommitment = async (taskId) => {
    setErrorMsg('');
    try {
      await onAddCommitmentFile(taskId, {
        fileName: `Cam-ket-thanh-toan-NCTM-${taskId}.pdf`,
        sizeBytes: 245000,
        uploadedBy: users[0]?.id
      });
    } catch (err) {
      setErrorMsg(err.message || 'Không thể đính kèm văn bản cam kết.');
    }
  };

  const handleReassignAssignee = async (taskId, nextAssigneeId) => {
    if (!nextAssigneeId) return;
    setErrorMsg('');
    try {
      await onUpdateConstruction(taskId, { assigneeId: nextAssigneeId });
    } catch (err) {
      setErrorMsg(err.message || 'Không thể phân công lại người giám sát thi công.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Bước 4: Thi công / Lắp đặt (Chỉ áp dụng Lô Có LĐ), NCTM &amp; Chi phí</h3>
          <p className="text-xs text-slate-500">
            Theo dõi đúng 3 trạng thái: <strong>Đang nhận làm</strong> · <strong>Đã xong</strong> · <strong>Không làm được</strong>. Khi thuê Nhân công thuê ngoài (NCTM) bắt buộc có <strong>Họ tên + SĐT</strong> và <strong>Cam kết thanh toán</strong>.
          </p>
        </div>
        {isLeader && (
          <div className="flex flex-wrap items-center gap-2">
            {onBulkImportConstructions && (
              <button
                type="button"
                onClick={() => setShowImport(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Import Excel
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Tạo phiếu thi công
            </button>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {constructions.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-8 text-center text-xs text-slate-500">
          Chưa có phiếu thi công nào cho Lô Có lắp đặt.
        </div>
      ) : (
        <div className="space-y-3">
          {constructions.map((task) => {
            const st = CONSTRUCTION_STATUS_META[task.constructionStatus] || CONSTRUCTION_STATUS_META.dang_nhan_lam;
            const loc = locMap.get(task.locationNodeId);
            const installer = installerMap.get(task.installerId);
            const assignee = userMap.get(task.assigneeId);
            const linkedDel = task.deliveryBatchId ? delMap.get(task.deliveryBatchId) : null;
            const linkedProc = task.procurementBatchId ? procMap.get(task.procurementBatchId) : null;
            const allowanceSum = (task.allowanceExtraCosts || []).reduce((s, c) => s + (c.amount || 0), 0);
            const missingNctmDoc = task.usesExternalWorkers && (!task.paymentCommitmentFiles || task.paymentCommitmentFiles.length === 0);
            const editable = canEditTask(task);
            const latestCommitment = (task.paymentCommitmentFiles || []).length > 0
              ? task.paymentCommitmentFiles[task.paymentCommitmentFiles.length - 1]
              : null;
            const commitmentLocked = latestCommitment ? isDocumentApprovedLocked(latestCommitment) : false;

            return (
              <div key={task.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-500">{task.code}</span>
                      <span className="text-sm font-bold text-slate-900">
                        {task.workTitle || linkedDel?.batchName || linkedProc?.batchName || `Thi công ${task.code}`}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${st.cls}`}>
                        {st.label}
                      </span>
                      {!isLeader && (
                        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${editable ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
                          {editable ? 'Việc của bạn' : 'Chỉ xem'}
                        </span>
                      )}
                      {task.usesExternalWorkers && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 text-[11px] font-semibold">
                          <Users className="w-3 h-3" />
                          Có NCTM ({task.externalWorkers?.length || 0} thợ)
                        </span>
                      )}
                      {missingNctmDoc && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-semibold">
                          Thiếu Cam kết thanh toán NCTM
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-700">
                      <strong>Điểm thi công:</strong> {loc?.name || task.locationNodeId} •{' '}
                      <strong>Đối tác thi công:</strong> {installer?.name || 'Thuê NCTM trực tiếp'}
                      {(linkedDel || linkedProc) && (
                        <span className="ml-2 text-slate-500">
                          • Thuộc lô: <strong className="font-mono">{linkedDel?.code || linkedProc?.code}</strong>
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-600 flex flex-wrap items-center gap-1.5">
                      <strong>Giám sát phụ trách:</strong>
                      {isLeader ? (
                        <select
                          aria-label={`Giám sát phụ trách ${task.code}`}
                          value={task.assigneeId || ''}
                          onChange={(e) => handleReassignAssignee(task.id, e.target.value)}
                          className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-xs text-slate-800"
                        >
                          {users.filter((u) => u.active !== false).map((u) => (
                            <option key={u.id} value={u.id}>{u.fullName}</option>
                          ))}
                        </select>
                      ) : (
                        <span>{assignee?.fullName || task.assigneeId}</span>
                      )}
                      <span>• Cam kết bàn giao: <strong>{task.promisedHandoverAt || '—'}</strong></span>
                      {task.completedAt && <span className="ml-1 text-emerald-700">• Hoàn thành: <strong>{task.completedAt}</strong></span>}
                    </div>
                  </div>

                  {/* Cost Summary */}
                  <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs min-w-[220px] space-y-0.5">
                    <div className="flex justify-between text-slate-600">
                      <span>Chi phí thuê thợ:</span>
                      <span className="tabular-nums font-medium">{formatVnd(task.laborCost || 0)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Phụ cấp &amp; phát sinh ({(task.allowanceExtraCosts || []).length}):</span>
                      <span className="tabular-nums font-medium">{formatVnd(allowanceSum)}</span>
                    </div>
                    <div className="flex justify-between border-t border-slate-200 pt-1 font-bold text-slate-900">
                      <span>Tổng CP thi công:</span>
                      <span className="tabular-nums text-blue-700">{formatVnd(task.totalConstructionCost || 0)}</span>
                    </div>
                  </div>
                </div>

                {task.constructionStatus === CONSTRUCTION_STATUSES.KHONG_LAM_DUOC && task.issueReason && (
                  <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-900">
                    <strong>Lý do Không làm được (cần Leader điều phối):</strong> {task.issueReason}
                  </div>
                )}

                {/* Allowance tags */}
                {(task.allowanceExtraCosts || []).length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-50 border border-blue-200 text-[11px] text-blue-800 font-semibold">
                      <Wrench className="w-3 h-3" />
                      Nhóm Có LĐ
                    </span>
                    {(task.allowanceExtraCosts || []).map((c) => (
                      <span key={c.id} className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px]">
                        {c.name}: <strong>{formatVnd(c.amount)}</strong>
                      </span>
                    ))}
                  </div>
                )}

                {/* NCTM Section */}
                {task.usesExternalWorkers && (
                  <div className="rounded-lg bg-purple-50/50 border border-purple-200 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="space-y-1">
                      <div className="font-semibold text-purple-900">Danh sách Nhân công thuê ngoài (NCTM):</div>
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
                        <span className="text-rose-700 font-medium">Chưa có Cam kết thanh toán</span>
                      )}
                      {(isLeader || (editable && !commitmentLocked)) && (
                        <>
                          <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-purple-300 bg-white hover:bg-purple-50 text-xs font-medium text-purple-800 cursor-pointer">
                            <Upload className="w-3.5 h-3.5" />
                            Tải Cam kết
                            <input type="file" className="hidden" onChange={(e) => handleUploadCommitment(task.id, e)} />
                          </label>
                          {missingNctmDoc && (
                            <button
                              type="button"
                              onClick={() => handleQuickCommitment(task.id)}
                              className="px-2.5 py-1 rounded-lg bg-purple-700 text-white text-xs font-medium cursor-pointer"
                            >
                              +Cam kết mẫu
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                )}

                {/* 3 Status Actions */}
                <div className="border-t border-slate-100 pt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-slate-500">{task.note || 'Chuyển trạng thái thi công:'}</span>
                  {editable ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                    {task.constructionStatus !== CONSTRUCTION_STATUSES.DANG_NHAN_LAM && (
                      <button
                        type="button"
                        onClick={() => onUpdateConstruction(task.id, { constructionStatus: CONSTRUCTION_STATUSES.DANG_NHAN_LAM })}
                        className="px-2.5 py-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold cursor-pointer"
                      >
                        Đang nhận làm
                      </button>
                    )}
                    {task.constructionStatus !== CONSTRUCTION_STATUSES.KHONG_LAM_DUOC && (
                      <button
                        type="button"
                        onClick={() => {
                          setFailModalTask(task);
                          setFailReason(task.issueReason || '');
                        }}
                        className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
                      >
                        Không làm được
                      </button>
                    )}
                    {task.constructionStatus !== CONSTRUCTION_STATUSES.DA_XONG && (
                      <button
                        type="button"
                        onClick={() => handleMarkDone(task)}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Đã xong &amp; Xác nhận bàn giao
                      </button>
                    )}
                  </div>
                  ) : (
                    <span className="text-[11px] text-slate-400">Chỉ xem (phiếu giao cho người khác)</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Create Construction */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form onSubmit={handleCreate} className="w-full max-w-lg bg-white rounded-xl p-5 space-y-3 shadow-xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-slate-900">Tạo phiếu Thi công / Lắp đặt (Bước 4 — Chỉ Lô Có LĐ)</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mã phiếu *</label>
                <input type="text" required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Giám sát phụ trách (1 người) *</label>
                <select required value={form.assigneeId} onChange={(e) => setForm({ ...form, assigneeId: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white">
                  {users.map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Chọn Lô Có lắp đặt (từ Bước 2 / Bước 1)</label>
              <select
                value={form.selectedBatchRef}
                onChange={(e) => handleSelectBatchRef(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
              >
                <option value="">— Tự nhập tên hạng mục thi công —</option>
                {installableDeliveries.map((d) => (
                  <option key={`del-${d.id}`} value={`del:${d.id}`}>
                    [B2: {d.code}] {d.batchName || d.code}
                  </option>
                ))}
                {installableProcs.map((p) => (
                  <option key={`proc-${p.id}`} value={`proc:${p.id}`}>
                    [B1: {p.code}] {p.batchName || p.code}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tên hạng mục / lô thi công lắp đặt *</label>
              <input
                type="text"
                required
                value={form.workTitle}
                onChange={(e) => setForm({ ...form, workTitle: e.target.value })}
                placeholder="VD: Lắp đặt Lô Smart TV 65 inch tại MN Yên Bài..."
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Điểm thi công (Nút lá) *</label>
              <LocationTreeSelect locations={projectLocations} value={form.locationNodeId} onChange={(val) => setForm({ ...form, locationNodeId: val })} leafOnly ariaLabel="Điểm thi công" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Đối tác thi công</label>
                <select value={form.installerId} onChange={(e) => setForm({ ...form, installerId: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white">
                  <option value="">— Thuê NCTM trực tiếp —</option>
                  {installers.map((ins) => <option key={ins.id} value={ins.id}>{ins.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày thợ cam kết bàn giao</label>
                <input type="date" value={form.promisedHandoverAt} onChange={(e) => setForm({ ...form, promisedHandoverAt: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs" />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-purple-800 pt-1">
              <input type="checkbox" checked={form.usesExternalWorkers} onChange={(e) => setForm({ ...form, usesExternalWorkers: e.target.checked })} />
              Sử dụng Nhân công thuê ngoài (NCTM)
            </label>
            {form.usesExternalWorkers && (
              <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-purple-50 border border-purple-200">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Họ tên thợ NCTM *</label>
                  <input type="text" required value={form.workerName} onChange={(e) => setForm({ ...form, workerName: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">SĐT thợ NCTM *</label>
                  <input type="text" required value={form.workerPhone} onChange={(e) => setForm({ ...form, workerPhone: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white" />
                </div>
              </div>
            )}

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">CP Thi công / Thợ (đ)</label>
                <input type="number" min="0" value={form.laborCost} onChange={(e) => setForm({ ...form, laborCost: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs tabular-nums" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Khoản phụ cấp / phát sinh</label>
                <input type="text" value={form.allowanceName} onChange={(e) => setForm({ ...form, allowanceName: e.target.value })} placeholder="Đi lại, vật tư phụ..." className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Số tiền phụ cấp (đ)</label>
                <input type="number" min="0" value={form.allowanceAmount} onChange={(e) => setForm({ ...form, allowanceAmount: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs tabular-nums" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer">Hủy</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">Lưu phiếu thi công</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Issue Reason for Không làm được */}
      {failModalTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form onSubmit={handleSubmitFail} className="w-full max-w-md bg-white rounded-xl p-5 space-y-3 shadow-xl border border-slate-200">
            <h3 className="text-base font-bold text-rose-800">Báo trạng thái &quot;Không làm được&quot; — {failModalTask.code}</h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Lý do vướng mắc (bắt buộc để Leader điều phối) *</label>
              <textarea
                rows={3}
                required
                value={failReason}
                onChange={(e) => setFailReason(e.target.value)}
                placeholder="VD: Chưa có điện 3 pha, thiếu mặt bằng lắp đặt..."
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setFailModalTask(null)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer">Hủy</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer">Xác nhận Không làm được</button>
            </div>
          </form>
        </div>
      )}
      {onBulkImportConstructions && (
        <ExcelImportModal
          open={showImport}
          entityType={IMPORT_ENTITY_TYPES.CONSTRUCTION}
          title="Import Phiếu Thi công / Lắp đặt (Bước 4) từ Excel / CSV"
          subtitle="Chỉ áp dụng cho Lô Có LĐ. Tự động kiểm tra thợ NCTM (Họ tên + SĐT) và chi phí thuê thợ / phụ cấp."
          templateFilePrefix={`b4-thi-cong-${project.code}`}
          context={{ users, partners, locations: projectLocations, procurements, deliveries }}
          previewColumns={[
            { key: 'code', label: 'Mã phiếu' },
            { key: 'workTitle', label: 'Hạng mục thi công' },
            { key: 'locationLabel', label: 'Điểm thi công' },
            { key: 'usesExternalWorkers', label: 'NCTM', render: (r) => (r.usesExternalWorkers ? `Có (${r.externalWorkers?.[0]?.fullName || ''})` : 'Không') },
            { key: 'laborCost', label: 'CP Thi công', render: (r) => formatVnd(r.laborCost || 0) }
          ]}
          onConfirmImport={(rows) => onBulkImportConstructions(rows)}
          onClose={() => setShowImport(false)}
        />
      )}
    </div>
  );
}

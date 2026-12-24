import React, { useMemo, useState } from 'react';
import {
  Plus,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Users,
  Wrench,
  FileSpreadsheet,
  ChevronDown,
  ChevronRight,
  Save,
  Layers,
  ClipboardList
} from 'lucide-react';
import {
  CONSTRUCTION_STATUSES,
  buildConstructionDemandSummary,
  validateConstructionItemAssignments,
  applyPartialFailureToItems
} from '../../domain/fulfillment-construction.js';
import { IMPORT_ENTITY_TYPES } from '../../domain/excel-bulk-import.js';
import { getLeafLocations } from '../../domain/partners-locations.js';
import { formatVnd } from '../../utils/formatters.js';
import { useAuth } from '../../contexts/AuthContext.jsx';
import AttachmentChip from '../Common/AttachmentChip.jsx';
import { isDocumentApprovedLocked } from '../../domain/auth-rbac.js';
import { prepareUploadedFilePayload } from '../../utils/fileStorage.js';
import SmartFileUploader from '../Common/SmartFileUploader.jsx';
import LocationTreeSelect from '../Common/LocationTreeSelect.jsx';
import ExcelImportModal from '../Common/ExcelImportModal.jsx';

const CONSTRUCTION_STATUS_META = {
  [CONSTRUCTION_STATUSES.DANG_NHAN_LAM]: { label: 'Đang nhận làm', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  [CONSTRUCTION_STATUSES.DA_XONG]: { label: 'Đã xong', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  [CONSTRUCTION_STATUSES.KHONG_LAM_DUOC]: { label: 'Không làm được', cls: 'bg-rose-50 text-rose-700 border-rose-200' }
};

export default function Step4ConstructionPanel({
  project,
  constructions = [],
  procurements = [],
  deliveries = [],
  allocations = [],
  products = [],
  partners = [],
  locations = [],
  users = [],
  onCreateConstruction,
  onBulkImportConstructions,
  onUpdateConstruction,
  onAddCommitmentFile
}) {
  const { isLeader, canEditTask } = useAuth();
  const projectLocations = useMemo(
    () => locations.filter((l) => l.projectId === project.id && l.active !== false),
    [locations, project.id]
  );
  const leafLocations = useMemo(() => getLeafLocations(project.id, locations), [project.id, locations]);
  const locMap = useMemo(() => new Map(projectLocations.map((l) => [l.id, l])), [projectLocations]);
  const installers = useMemo(() => partners.filter((p) => p.type === 'INSTALLER'), [partners]);
  const installerMap = useMemo(() => new Map(installers.map((i) => [i.id, i])), [installers]);
  const userMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const delMap = useMemo(() => new Map(deliveries.map((d) => [d.id, d])), [deliveries]);
  const procMap = useMemo(() => new Map(procurements.map((p) => [p.id, p])), [procurements]);

  const installableDeliveries = useMemo(
    () => deliveries.filter((d) => d.requiresInstallation !== false),
    [deliveries]
  );
  const installableProcs = useMemo(
    () => procurements.filter((p) => p.requiresInstallation !== false && !deliveries.some((d) => d.procurementBatchId === p.id)),
    [procurements, deliveries]
  );

  const demandSummary = useMemo(
    () =>
      buildConstructionDemandSummary({
        deliveries,
        procurements,
        constructions,
        allocations,
        products,
        partners
      }),
    [deliveries, procurements, constructions, allocations, products, partners]
  );

  const [viewTab, setViewTab] = useState(demandSummary.groups.length > 0 ? 'products' : 'tickets');
  const [expandedGroupKeys, setExpandedGroupKeys] = useState(() => new Set(demandSummary.groups.map((g) => g.orderKey)));
  const [expandedKeys, setExpandedKeys] = useState(() => new Set());
  const [progressDrafts, setProgressDrafts] = useState({});
  const [showCreate, setShowCreate] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [failModalTask, setFailModalTask] = useState(null);
  const [failReason, setFailReason] = useState('');
  const [failCompletedMap, setFailCompletedMap] = useState({});
  const [selectedItemMap, setSelectedItemMap] = useState({});
  const [errorMsg, setErrorMsg] = useState('');

  const [form, setForm] = useState({
    code: `TC-${project.code}-${String(constructions.length + 1).padStart(2, '0')}`,
    selectedBatchRef: '',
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

  const toggleGroupExpand = (orderKey) => {
    setExpandedGroupKeys((prev) => {
      const next = new Set(prev);
      if (next.has(orderKey)) next.delete(orderKey);
      else next.add(orderKey);
      return next;
    });
  };

  const toggleExpand = (key) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleOpenCreate = (preselectRow = null) => {
    setErrorMsg('');
    const firstDel = installableDeliveries[0] || null;
    const firstProc = !firstDel ? (installableProcs[0] || null) : null;
    const defaultRef = preselectRow
      ? (preselectRow.deliveryBatchId ? `del:${preselectRow.deliveryBatchId}` : (preselectRow.procurementBatchId ? `proc:${preselectRow.procurementBatchId}` : ''))
      : (firstDel ? `del:${firstDel.id}` : (firstProc ? `proc:${firstProc.id}` : ''));
    const defaultTitle = preselectRow
      ? `Lắp đặt ${preselectRow.productName} (${preselectRow.orderCode})`
      : (firstDel?.batchName || firstProc?.batchName || '');
    const defaultLoc = preselectRow?.locationNodeIds?.[0] || firstDel?.locationNodeId || leafLocations[0]?.id || '';

    const initialSelection = {};
    if (preselectRow && preselectRow.unassignedQty > 0) {
      initialSelection[preselectRow.key] = {
        checked: true,
        qty: preselectRow.unassignedQty
      };
    }

    setSelectedItemMap(initialSelection);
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
      const pickedRows = demandSummary.rows
        .filter((row) => selectedItemMap[row.key]?.checked)
        .map((row) => ({
          key: row.key,
          orderKey: row.orderKey,
          allocationId: row.allocationId,
          productId: row.productId,
          productName: row.productName,
          qty: Number(selectedItemMap[row.key]?.qty || 0),
          completedQty: 0
        }));

      let validatedItems = [];
      if (pickedRows.length > 0) {
        validatedItems = validateConstructionItemAssignments(pickedRows, demandSummary.demandMap);
      } else if (demandSummary.rows.some((r) => r.unassignedQty > 0)) {
        setErrorMsg('Vui lòng tích chọn ít nhất 1 dòng sản phẩm và nhập SL giao cho đội thợ này.');
        return;
      }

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
        items: validatedItems,
        note: form.note
      });
      setShowCreate(false);
    } catch (err) {
      setErrorMsg(err.message || 'Không thể tạo phiếu thi công.');
    }
  };

  const handleSaveTaskProgress = async (task) => {
    setErrorMsg('');
    const drafts = progressDrafts[task.id] || {};
    const nextItems = (task.items || []).map((it, idx) => {
      const k = `${it.allocationId || it.productId || idx}`;
      const qty = Math.max(0, Number(it.qty || 0));
      const raw = drafts[k] !== undefined ? Number(drafts[k]) : Number(it.completedQty || 0);
      const completedQty = Math.min(qty, Math.max(0, Number.isFinite(raw) ? raw : 0));
      return { ...it, qty, completedQty };
    });
    try {
      await onUpdateConstruction(task.id, { items: nextItems });
    } catch (err) {
      setErrorMsg(err.message || 'Không thể cập nhật tiến độ lắp đặt.');
    }
  };

  const handleMarkDone = async (task) => {
    setErrorMsg('');
    try {
      const completedItems = (task.items || []).map((it) => ({
        ...it,
        completedQty: Number(it.qty || 0)
      }));
      await onUpdateConstruction(task.id, {
        constructionStatus: CONSTRUCTION_STATUSES.DA_XONG,
        completedAt: task.completedAt || new Date().toISOString().slice(0, 10),
        handoverConfirmed: true,
        ...(completedItems.length > 0 ? { items: completedItems } : {})
      });
    } catch (err) {
      setErrorMsg(err.message || 'Không thể chốt hoàn thành thi công.');
    }
  };

  const handleOpenFailModal = (task) => {
    const initialMap = {};
    for (const it of task.items || []) {
      const k = it.allocationId || it.productId || it.productName;
      initialMap[k] = Number(it.completedQty || 0);
    }
    setFailCompletedMap(initialMap);
    setFailReason(task.issueReason || '');
    setFailModalTask(task);
  };

  const handleSubmitFail = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const nextItems = applyPartialFailureToItems(failModalTask.items || [], failCompletedMap);
      await onUpdateConstruction(failModalTask.id, {
        constructionStatus: CONSTRUCTION_STATUSES.KHONG_LAM_DUOC,
        issueReason: failReason,
        ...(nextItems.length > 0 ? { items: nextItems } : {})
      });
      setFailModalTask(null);
      setFailReason('');
    } catch (err) {
      setErrorMsg(err.message || 'Không thể cập nhật trạng thái.');
    }
  };

  const handleUploadCommitmentFile = async (taskId, file, { relativePath } = {}) => {
    setErrorMsg('');
    try {
      const payload = await prepareUploadedFilePayload(file, {
        uploadedBy: users[0]?.id,
        relativePath: relativePath || ''
      });
      await onAddCommitmentFile(taskId, payload);
      return payload;
    } catch (err) {
      setErrorMsg(err.message || 'Không thể tải văn bản cam kết.');
      throw err;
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

  const { totals } = demandSummary;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Bước 4: Thi công / Lắp đặt (Chia theo Sản phẩm &amp; Nhiều đội thợ)</h3>
          <p className="text-xs text-slate-500">
            Tách từng dòng sản phẩm <strong>Có lắp đặt</strong> để giao cho nhiều đội thợ / NCTM cùng làm, theo dõi tiến độ từng SP và tự trả lại SL dở dang khi có đội <strong>Không làm được</strong>.
          </p>
        </div>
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
            onClick={() => handleOpenCreate(null)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Tạo phiếu thi công
          </button>
        </div>
      </div>

      {/* Compact Summary Cards */}
      {demandSummary.rows.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl bg-white border border-slate-200 px-3.5 py-2.5">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">Tổng cần lắp</div>
            <div className="text-lg font-bold text-slate-900 tabular-nums">{totals.totalRequiredQty} SP</div>
          </div>
          <div className="rounded-xl bg-white border border-blue-200 px-3.5 py-2.5">
            <div className="text-[11px] font-semibold text-blue-600 uppercase">Đã giao đội thợ</div>
            <div className="text-lg font-bold text-blue-700 tabular-nums">{totals.totalAssignedQty} SP</div>
          </div>
          <div className="rounded-xl bg-white border border-amber-200 px-3.5 py-2.5">
            <div className="text-[11px] font-semibold text-amber-700 uppercase">Chưa giao / Hoàn trả</div>
            <div className="text-lg font-bold text-amber-700 tabular-nums">{totals.totalUnassignedQty} SP</div>
          </div>
          <div className="rounded-xl bg-white border border-emerald-200 px-3.5 py-2.5">
            <div className="text-[11px] font-semibold text-emerald-700 uppercase">Đã lắp xong</div>
            <div className="text-lg font-bold text-emerald-700 tabular-nums">
              {totals.totalCompletedQty} SP ({totals.overallProgressPct}%)
            </div>
          </div>
        </div>
      )}

      {/* 2 View Tabs */}
      <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-semibold">
        <button
          type="button"
          onClick={() => setViewTab('products')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md cursor-pointer transition ${
            viewTab === 'products' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          Theo Đơn hàng &amp; Sản phẩm ({demandSummary.groups.length})
        </button>
        <button
          type="button"
          onClick={() => setViewTab('tickets')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md cursor-pointer transition ${
            viewTab === 'tickets' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ClipboardList className="w-3.5 h-3.5" />
          Theo Phiếu / Đội thợ ({constructions.length})
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* TAB 1: Grouped by Order -> Products -> Teams */}
      {viewTab === 'products' && (
        demandSummary.groups.length === 0 ? (
          <div className="bg-white border border-dashed border-slate-300 rounded-xl p-8 text-center text-xs text-slate-500">
            Chưa có đơn hàng nào có sản phẩm <strong>Có lắp đặt</strong> từ Bước 1 / Bước 2.
          </div>
        ) : (
          <div className="space-y-3">
            {demandSummary.groups.map((grp) => {
              const isGrpOpen = expandedGroupKeys.has(grp.orderKey);
              const grpLoc = grp.locationNodeId ? (locMap.get(grp.locationNodeId)?.name || grp.locationNodeId) : '—';
              return (
                <div key={grp.orderKey} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleGroupExpand(grp.orderKey)}
                    className="w-full px-4 py-3 bg-slate-50 hover:bg-slate-100/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {isGrpOpen ? <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" /> : <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />}
                      <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded shrink-0">
                        Đơn hàng {grp.orderCode}
                      </span>
                      <span className="text-sm font-bold text-slate-900 truncate">{grp.orderName}</span>
                      <span className="text-[11px] text-slate-500 shrink-0">· {grpLoc}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums shrink-0">
                      <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 font-semibold">
                        Cần lắp: {grp.totalRequiredQty} SP
                      </span>
                      <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-700 font-semibold">
                        Đã giao: {grp.totalAssignedQty}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold">
                        Đã xong: {grp.totalCompletedQty} ({grp.progressPct}%)
                      </span>
                      {grp.totalUnassignedQty > 0 ? (
                        <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-semibold">
                          Chưa giao: {grp.totalUnassignedQty}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold">
                          Đã giao đủ
                        </span>
                      )}
                    </div>
                  </button>

                  {isGrpOpen && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-white border-b border-slate-100 text-slate-500">
                          <tr>
                            <th className="py-2 px-3 font-semibold">Sản phẩm cần lắp</th>
                            <th className="py-2 px-3 font-semibold text-right">Cần lắp</th>
                            <th className="py-2 px-3 font-semibold text-right">Đã giao</th>
                            <th className="py-2 px-3 font-semibold text-right">Đã xong</th>
                            <th className="py-2 px-3 font-semibold text-right">Chưa giao</th>
                            <th className="py-2 px-3 font-semibold text-right">Thao tác</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {grp.items.map((row) => {
                            const isExpanded = expandedKeys.has(row.key);
                            return (
                              <React.Fragment key={row.key}>
                                <tr className="hover:bg-slate-50/70">
                                  <td className="py-2 px-3">
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        aria-label={`Xem đội thợ ${row.productName}`}
                                        onClick={() => toggleExpand(row.key)}
                                        className="inline-flex items-center justify-center w-6 h-6 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer shrink-0"
                                      >
                                        {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                                      </button>
                                      <div>
                                        <div className="font-semibold text-slate-900">{row.productName}</div>
                                        <div className="text-[11px] text-slate-500">
                                          {row.assignments.length} đội đang/đã nhận
                                        </div>
                                      </div>
                                    </div>
                                  </td>
                                  <td className="py-2 px-3 text-right font-bold tabular-nums text-slate-900">
                                    {row.requiredQty} {row.unit}
                                  </td>
                                  <td className="py-2 px-3 text-right font-semibold tabular-nums text-blue-700">
                                    {row.assignedQty}
                                  </td>
                                  <td className="py-2 px-3 text-right tabular-nums">
                                    <span className="font-semibold text-emerald-700">{row.completedQty}</span>
                                    <span className="text-slate-400 ml-1">({row.progressPct}%)</span>
                                  </td>
                                  <td className="py-2 px-3 text-right tabular-nums">
                                    {row.unassignedQty > 0 ? (
                                      <span className="inline-flex px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-semibold">
                                        {row.unassignedQty}
                                      </span>
                                    ) : (
                                      <span className="inline-flex px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                                        Đủ
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2 px-3 text-right">
                                    {row.unassignedQty > 0 ? (
                                      <button
                                        type="button"
                                        onClick={() => handleOpenCreate(row)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold cursor-pointer"
                                      >
                                        <Plus className="w-3 h-3" />
                                        Giao đội thợ
                                      </button>
                                    ) : (
                                      <span className="text-[11px] text-slate-400">
                                        Đã giao đủ
                                      </span>
                                    )}
                                  </td>
                                </tr>
                                {isExpanded && (
                                  <tr className="bg-slate-50/70">
                                    <td colSpan={6} className="px-6 py-2.5">
                                      {row.assignments.length === 0 ? (
                                        <div className="text-[11px] text-slate-500">Chưa có đội thợ nào được giao dòng sản phẩm này.</div>
                                      ) : (
                                        <div className="space-y-1.5">
                                          {row.assignments.map((a) => {
                                            const st = CONSTRUCTION_STATUS_META[a.constructionStatus] || CONSTRUCTION_STATUS_META.dang_nhan_lam;
                                            const returnedQty = a.constructionStatus === CONSTRUCTION_STATUSES.KHONG_LAM_DUOC
                                              ? Math.max(0, a.qty - a.completedQty)
                                              : 0;
                                            return (
                                              <div key={`${a.taskId}-${row.key}`} className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-[11px]">
                                                <div className="flex flex-wrap items-center gap-2">
                                                  <span className="font-mono font-bold text-slate-500">{a.code}</span>
                                                  <span className="font-semibold text-slate-900">{a.installerName}</span>
                                                  <span className={`px-2 py-0.5 rounded-full border font-semibold ${st.cls}`}>{st.label}</span>
                                                  {a.issueReason && (
                                                    <span className="text-rose-700">Lý do: {a.issueReason}</span>
                                                  )}
                                                </div>
                                                <div className="tabular-nums flex items-center gap-2">
                                                  <span>
                                                    Tiến độ: <strong className="text-emerald-700">{a.completedQty}/{a.qty}</strong> {row.unit}
                                                  </span>
                                                  {returnedQty > 0 && (
                                                    <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-semibold">
                                                      Đã trả lại {returnedQty} SP
                                                    </span>
                                                  )}
                                                </div>
                                              </div>
                                            );
                                          })}
                                        </div>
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
                  )}
                </div>
              );
            })}
          </div>
        )
      )}

      {/* TAB 2: Tickets / Teams */}
      {viewTab === 'tickets' && (
        constructions.length === 0 ? (
          <div className="bg-white border border-dashed border-slate-300 rounded-xl p-8 text-center text-xs text-slate-500">
            Chưa có phiếu thi công nào cho Đơn hàng Có lắp đặt.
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
              const taskItems = Array.isArray(task.items) ? task.items : [];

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
                            • Thuộc đơn hàng: <strong className="font-mono">{linkedDel?.code || linkedProc?.code}</strong>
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

                  {/* Per-product progress inside this ticket */}
                  {taskItems.length > 0 && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-800">
                          Hạng mục sản phẩm giao đội này ({taskItems.length} dòng)
                        </span>
                        {editable && task.constructionStatus === CONSTRUCTION_STATUSES.DANG_NHAN_LAM && (
                          <button
                            type="button"
                            onClick={() => handleSaveTaskProgress(task)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            <Save className="w-3 h-3" />
                            Lưu tiến độ
                          </button>
                        )}
                      </div>
                      <div className="space-y-1.5">
                        {taskItems.map((it, idx) => {
                          const k = `${it.allocationId || it.productId || idx}`;
                          const draftVal = progressDrafts[task.id]?.[k] ?? it.completedQty ?? 0;
                          const qty = Number(it.qty || 0);
                          return (
                            <div key={k} className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded px-2.5 py-1.5 text-xs">
                              <span className="font-medium text-slate-900">{it.productName || it.productId || it.allocationId}</span>
                              <div className="flex items-center gap-2 tabular-nums">
                                <span className="text-slate-500">Đã xong:</span>
                                {editable && task.constructionStatus === CONSTRUCTION_STATUSES.DANG_NHAN_LAM ? (
                                  <input
                                    type="number"
                                    min="0"
                                    max={qty}
                                    value={draftVal}
                                    onChange={(e) => {
                                      const val = Math.max(0, Math.min(qty, Number(e.target.value || 0)));
                                      setProgressDrafts((prev) => ({
                                        ...prev,
                                        [task.id]: { ...(prev[task.id] || {}), [k]: val }
                                      }));
                                    }}
                                    className="w-16 rounded border border-slate-300 px-1.5 py-0.5 text-xs text-right"
                                  />
                                ) : (
                                  <strong className="text-emerald-700">{it.completedQty ?? 0}</strong>
                                )}
                                <span className="text-slate-600">/ <strong>{qty}</strong> SP</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {task.constructionStatus === CONSTRUCTION_STATUSES.KHONG_LAM_DUOC && task.issueReason && (
                    <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-900">
                      <strong>Lý do Không làm được (phần chưa xong đã trả về Chưa giao):</strong> {task.issueReason}
                    </div>
                  )}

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
                          <SmartFileUploader
                            buttonLabel="Tải Cam kết"
                            folderButtonLabel="Thư mục"
                            hint=""
                            onUploadFile={(file, meta) => handleUploadCommitmentFile(task.id, file, meta)}
                          />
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
                            onClick={() => handleOpenFailModal(task)}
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
        )
      )}

      {/* Modal Create Construction */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form onSubmit={handleCreate} className="w-full max-w-xl bg-white rounded-xl p-5 space-y-3 shadow-xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-slate-900">Tạo phiếu Thi công / Giao đội thợ (Bước 4)</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mã phiếu <span className="text-rose-500">*</span></label>
                <input type="text" required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Giám sát phụ trách (1 người) <span className="text-rose-500">*</span></label>
                <select required value={form.assigneeId} onChange={(e) => setForm({ ...form, assigneeId: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white">
                  {users.map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}
                </select>
              </div>
            </div>

            {demandSummary.rows.some((r) => r.unassignedQty > 0) && (
              <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-3 space-y-2">
                <div className="text-xs font-bold text-slate-900">
                  Chọn dòng sản phẩm &amp; chia SL giao cho đội thợ này *
                </div>
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {demandSummary.rows
                    .filter((r) => r.unassignedQty > 0)
                    .map((row) => {
                      const entry = selectedItemMap[row.key] || { checked: false, qty: row.unassignedQty };
                      return (
                        <div key={row.key} className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded px-2.5 py-1.5 text-xs">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(entry.checked)}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setSelectedItemMap((prev) => ({
                                  ...prev,
                                  [row.key]: { checked, qty: prev[row.key]?.qty || row.unassignedQty }
                                }));
                              }}
                            />
                            <span className="font-semibold text-slate-900">{row.productName}</span>
                            <span className="text-[11px] text-blue-700 font-mono">[{row.orderCode}]</span>
                            <span className="text-[11px] text-amber-700">(Còn {row.unassignedQty}/{row.requiredQty})</span>
                          </label>
                          {entry.checked && (
                            <label className="flex items-center gap-1.5">
                              <span className="text-[11px] text-slate-600">SL giao:</span>
                              <input
                                type="number"
                                min="1"
                                max={row.unassignedQty}
                                value={entry.qty}
                                onChange={(e) => {
                                  const nextQty = Math.max(1, Math.min(row.unassignedQty, Number(e.target.value || 1)));
                                  setSelectedItemMap((prev) => ({
                                    ...prev,
                                    [row.key]: { ...entry, qty: nextQty }
                                  }));
                                }}
                                className="w-16 rounded border border-blue-300 px-1.5 py-0.5 text-xs text-right tabular-nums"
                              />
                            </label>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Liên kết Đơn hàng Có lắp đặt (tùy chọn)</label>
              <select
                value={form.selectedBatchRef}
                onChange={(e) => handleSelectBatchRef(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
              >
                <option value="">— Không gắn đơn hàng cố định —</option>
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tên phiếu / hạng mục thi công <span className="text-rose-500">*</span></label>
              <input
                type="text"
                required
                value={form.workTitle}
                onChange={(e) => setForm({ ...form, workTitle: e.target.value })}
                placeholder="VD: Lắp điều hòa khu A - Đội Lạnh 1..."
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Điểm thi công (Nút lá) <span className="text-rose-500">*</span></label>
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
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Họ tên thợ NCTM <span className="text-rose-500">*</span></label>
                  <input type="text" required value={form.workerName} onChange={(e) => setForm({ ...form, workerName: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">SĐT thợ NCTM <span className="text-rose-500">*</span></label>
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

      {/* Modal Issue Reason & Partial Completed Qty for Không làm được */}
      {failModalTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form onSubmit={handleSubmitFail} className="w-full max-w-md bg-white rounded-xl p-5 space-y-3 shadow-xl border border-slate-200">
            <h3 className="text-base font-bold text-rose-800">Báo trạng thái &quot;Không làm được&quot; — {failModalTask.code}</h3>
            {(failModalTask.items || []).length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3 space-y-2">
                <div className="text-xs font-semibold text-amber-900">
                  SL đã làm được trước khi dừng (phần còn lại tự trả về Chưa giao):
                </div>
                {failModalTask.items.map((it) => {
                  const k = it.allocationId || it.productId || it.productName;
                  const qty = Number(it.qty || 0);
                  return (
                    <div key={k} className="flex items-center justify-between gap-2 text-xs bg-white px-2.5 py-1.5 rounded border border-amber-200">
                      <span className="font-medium text-slate-900">{it.productName || k}</span>
                      <div className="flex items-center gap-1.5 tabular-nums">
                        <input
                          type="number"
                          min="0"
                          max={qty}
                          value={failCompletedMap[k] ?? 0}
                          onChange={(e) => {
                            const nextVal = Math.max(0, Math.min(qty, Number(e.target.value || 0)));
                            setFailCompletedMap((prev) => ({ ...prev, [k]: nextVal }));
                          }}
                          className="w-16 rounded border border-amber-300 px-1.5 py-0.5 text-xs text-right"
                        />
                        <span className="text-slate-600">/ {qty} SP</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Lý do vướng mắc (bắt buộc để Leader điều phối) <span className="text-rose-500">*</span></label>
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

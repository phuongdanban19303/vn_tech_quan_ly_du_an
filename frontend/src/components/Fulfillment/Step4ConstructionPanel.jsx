import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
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
  ClipboardList,
  NotebookPen,
  Search,
  Trash2,
  FileText,
  Eye,
  MapPin,
  X
} from 'lucide-react';
import { exportConstructionHandoverDocx } from '../../domain/handover-word-export.js';
import { formatConstructionTaskTitle } from '../../domain/fulfillment-procurement.js';
import { formatDateDdMmYyyy } from '../../utils/dateTimeDefaults.js';
import Step3ConstructionDetailModal from './Step3ConstructionDetailModal.jsx';
import PaginationBar from '../Common/PaginationBar.jsx';
import { DEFAULT_PAGE_SIZE, paginateItems } from '../../utils/pagination.js';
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
import { useConfirm } from '../../contexts/ConfirmContext.jsx';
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
  allProducts = [],
  partners = [],
  locations = [],
  users = [],
  onCreateConstruction,
  onBulkImportConstructions,
  onUpdateConstruction,
  onAddCommitmentFile,
  onDeleteConstruction,
  focusTarget = null,
  headerActionsNode = null
}) {
  const { isLeader, canEditTask, currentUser } = useAuth();
  const confirm = useConfirm();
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

  const [viewTab, setViewTab] = useState((demandSummary.mergedProducts || []).length > 0 ? 'products' : 'tickets');
  const [filterLocationId, setFilterLocationId] = useState('all');
  const [filterAssignState, setFilterAssignState] = useState('all');
  const [productSearch, setProductSearch] = useState('');
  const [headerSearch, setHeaderSearch] = useState('');
  const [expandedKeys, setExpandedKeys] = useState(() => new Set());
  const [expandedTicketIds, setExpandedTicketIds] = useState(() => new Set());
  const [expandedTicketItemIds, setExpandedTicketItemIds] = useState(() => new Set());
  const [progressDrafts, setProgressDrafts] = useState({});
  const [detailTaskId, setDetailTaskId] = useState(null);
  const [productsPage, setProductsPage] = useState(1);
  const [productsPageSize, setProductsPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [ticketsPage, setTicketsPage] = useState(1);
  const [ticketsPageSize, setTicketsPageSize] = useState(DEFAULT_PAGE_SIZE);

  const toggleExpandTicket = (taskId) => {
    setExpandedTicketIds((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
  };

  const toggleExpandTicketItems = (taskId) => {
    setExpandedTicketItemIds((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
  };

  const handleExportTaskHandover = async (task, linkedBatch) => {
    try {
      setExportingTaskId(task.id);
      setErrorMsg('');
      await exportConstructionHandoverDocx({
        project,
        task,
        linkedBatch: linkedBatch || null,
        locations,
        users,
        partners,
        products,
        allProducts,
        allocations
      });
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể xuất biên bản bàn giao.');
    } finally {
      setExportingTaskId(null);
    }
  };
  const [showCreate, setShowCreate] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [failModalTask, setFailModalTask] = useState(null);
  const [failReason, setFailReason] = useState('');
  const [failCompletedMap, setFailCompletedMap] = useState({});
  const [selectedItemMap, setSelectedItemMap] = useState({});
  const [exportingTaskId, setExportingTaskId] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const filteredMerged = useMemo(() => {
    const mergedList = demandSummary.mergedProducts || [];
    const q = headerSearch.trim().toLowerCase();
    return mergedList.filter((row) => {
      if (filterLocationId !== 'all' && !(row.locationNodeIds || []).includes(filterLocationId)) {
        return false;
      }
      if (filterAssignState === 'unassigned' && row.unassignedQty <= 0) return false;
      if (filterAssignState === 'assigned' && row.unassignedQty > 0) return false;
      if (q) {
        const locNames = (row.locationNodeIds || []).map((id) => locMap.get(id)?.name || '').join(' ');
        const haystack = [row.sku, row.productName, (row.orderCodes || []).join(' '), locNames]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [demandSummary.mergedProducts, headerSearch, filterLocationId, filterAssignState, locMap]);

  const visibleConstructions = useMemo(() => {
    const q = headerSearch.trim().toLowerCase();
    if (!q) return constructions;
    return constructions.filter((task) => {
      const locName = locMap.get(task.locationNodeId)?.name || '';
      const installerName = installerMap.get(task.installerId)?.name || '';
      const refDel = task.deliveryBatchId ? delMap.get(task.deliveryBatchId) : null;
      const refProc = task.procurementBatchId ? procMap.get(task.procurementBatchId) : null;
      const itemText = (Array.isArray(task.items) ? task.items : [])
        .map((it) => `${it.sku || ''} ${it.productName || ''} ${it.productId || ''} ${it.allocationId || ''}`)
        .join(' ');
      const extraText = (Array.isArray(task.allowanceExtraCosts) ? task.allowanceExtraCosts : [])
        .map((c) => c.name || '')
        .join(' ');
      const haystack = [
        task.code,
        task.workTitle,
        task.note,
        task.issueReason,
        locName,
        installerName,
        refDel?.code,
        refDel?.batchName,
        refProc?.code,
        refProc?.batchName,
        itemText,
        extraText
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [constructions, headerSearch, locMap, installerMap, delMap, procMap]);

  const paginatedMerged = useMemo(
    () => paginateItems(filteredMerged, productsPage, productsPageSize),
    [filteredMerged, productsPage, productsPageSize]
  );

  const paginatedTickets = useMemo(
    () => paginateItems(visibleConstructions, ticketsPage, ticketsPageSize),
    [visibleConstructions, ticketsPage, ticketsPageSize]
  );

  useEffect(() => {
    setProductsPage(1);
  }, [headerSearch, filterLocationId, filterAssignState]);

  useEffect(() => {
    setTicketsPage(1);
  }, [headerSearch]);

  useEffect(() => {
    if (!focusTarget?.targetId) return;
    setViewTab('tickets');
    const idx = visibleConstructions.findIndex((t) => t.id === focusTarget.targetId);
    if (idx >= 0) {
      setTicketsPage(Math.floor(idx / ticketsPageSize) + 1);
    }
    const timer = setTimeout(() => {
      const el = document.getElementById(`con-card-${focusTarget.targetId}`);
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 50);
    return () => clearTimeout(timer);
  }, [focusTarget?.targetId, focusTarget?.stamp, visibleConstructions, ticketsPageSize]);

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
    const mergedList = demandSummary.mergedProducts || [];
    const defaultRef = preselectRow?.deliveryBatchId
      ? `del:${preselectRow.deliveryBatchId}`
      : (preselectRow?.procurementBatchId ? `proc:${preselectRow.procurementBatchId}` : '');
    const defaultLoc = preselectRow?.locationNodeIds?.[0] || leafLocations[0]?.id || '';
    const defaultTitle = preselectRow
      ? formatConstructionTaskTitle({
        items: [preselectRow],
        locationName: locMap.get(defaultLoc)?.name || ''
      })
      : '';

    const initialSelection = {};
    if (preselectRow && preselectRow.unassignedQty > 0) {
      initialSelection[preselectRow.key] = {
        checked: true,
        qty: preselectRow.unassignedQty
      };
    } else if (!preselectRow) {
      const firstAvailable = mergedList.find((r) => r.unassignedQty > 0);
      if (firstAvailable) {
        initialSelection[firstAvailable.key] = {
          checked: true,
          qty: firstAvailable.unassignedQty
        };
      }
    }

    setProductSearch('');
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
      const nextLoc = del?.locationNodeId || '';
      setForm((prev) => {
        const resolvedLoc = nextLoc || prev.locationNodeId;
        return {
          ...prev,
          selectedBatchRef: refValue,
          locationNodeId: resolvedLoc,
          workTitle: formatConstructionTaskTitle({
            items: del?.items || [],
            locationName: locMap.get(resolvedLoc)?.name || ''
          }) || del?.batchName || prev.workTitle
        };
      });
      return;
    }
    if (refValue.startsWith('proc:')) {
      const proc = procMap.get(refValue.slice(5));
      setForm((prev) => ({
        ...prev,
        selectedBatchRef: refValue,
        workTitle: formatConstructionTaskTitle({
          items: proc?.items || [],
          locationName: locMap.get(prev.locationNodeId)?.name || ''
        }) || proc?.batchName || prev.workTitle
      }));
      return;
    }
    setForm((prev) => ({ ...prev, selectedBatchRef: '' }));
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const mergedList = demandSummary.mergedProducts || [];
      const pickedRows = mergedList
        .filter((row) => selectedItemMap[row.key]?.checked)
        .map((row) => ({
          key: row.key,
          allocationId: row.allocationId,
          productId: row.productId,
          productName: row.productName,
          qty: Number(selectedItemMap[row.key]?.qty || 0),
          completedQty: 0
        }));

      let validatedItems = [];
      if (pickedRows.length > 0) {
        validatedItems = validateConstructionItemAssignments(pickedRows, demandSummary.demandMap);
      } else if (mergedList.some((r) => r.unassignedQty > 0)) {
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

      const autoTitle = formatConstructionTaskTitle({
        items: validatedItems,
        locationName: locMap.get(form.locationNodeId)?.name || ''
      }) || `Thi công ${form.code}`;

      await onCreateConstruction({
        code: form.code,
        deliveryBatchId,
        procurementBatchId,
        workTitle: form.workTitle.trim() || autoTitle,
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

  const actionButtons = (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={headerSearch}
          onChange={(e) => setHeaderSearch(e.target.value)}
          placeholder="Tìm mã đơn, mã SP, tên, diễn giải..."
          aria-label="Tìm kiếm thi công"
          className="w-56 sm:w-64 rounded-lg border border-slate-300 bg-white pl-8 pr-7 py-1 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        {headerSearch && (
          <button
            type="button"
            onClick={() => setHeaderSearch('')}
            aria-label="Xóa tìm kiếm"
            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>
      {onBulkImportConstructions && (
        <button
          type="button"
          onClick={() => setShowImport(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          Import Excel
        </button>
      )}
      <button
        type="button"
        onClick={() => handleOpenCreate(null)}
        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" />
        Tạo phiếu thi công
      </button>
    </div>
  );

  return (
    <div className="space-y-4">
      {headerActionsNode
        ? createPortal(actionButtons, headerActionsNode)
        : <div className="flex flex-wrap items-center justify-end gap-2">{actionButtons}</div>}

      {/* 2 View Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setViewTab('products')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md cursor-pointer transition ${viewTab === 'products' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Tổng hợp Sản phẩm cần lắp ({(demandSummary.mergedProducts || []).length})
          </button>
          <button
            type="button"
            onClick={() => setViewTab('tickets')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md cursor-pointer transition ${viewTab === 'tickets' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            Phiếu lắp đặt ({constructions.length})
          </button>
        </div>

        {viewTab === 'products' && (demandSummary.mergedProducts || []).length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              aria-label="Lọc theo điểm lắp đặt"
              value={filterLocationId}
              onChange={(e) => setFilterLocationId(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            >
              <option value="all">Tất cả điểm lắp đặt</option>
              {leafLocations.map((loc) => (
                <option key={loc.id} value={loc.id}>{loc.name}</option>
              ))}
            </select>
            <select
              aria-label="Lọc trạng thái giao thợ"
              value={filterAssignState}
              onChange={(e) => setFilterAssignState(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            >
              <option value="all">Tất cả mặt hàng</option>
              <option value="unassigned">Còn chưa giao</option>
              <option value="assigned">Đã giao đủ</option>
            </select>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* TAB 1: Merged Products across all orders */}
      {viewTab === 'products' && (() => {
        const mergedList = demandSummary.mergedProducts || [];

        if (mergedList.length === 0) {
          return (
            <div className="bg-white border border-dashed border-slate-300 rounded-xl p-8 text-center text-xs text-slate-500">
              Chưa có sản phẩm <strong>Có lắp đặt</strong> nào đã bàn giao đến điểm lắp đặt từ Bước 2.
            </div>
          );
        }

        return (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Sản phẩm cần lắp (Gộp từ các đơn)</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Cần lắp</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Đã giao</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Đã xong</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Chưa giao</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredMerged.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500">
                        Không có mặt hàng nào khớp bộ lọc.
                      </td>
                    </tr>
                  ) : (() => {
                    const hasAnyExpandedRow = paginatedMerged.pageItems.some((r) => expandedKeys.has(r.key));
                    return paginatedMerged.pageItems.map((row) => {
                      const isExpanded = expandedKeys.has(row.key);
                      const isRowDimmed = hasAnyExpandedRow && !isExpanded;
                      return (
                        <React.Fragment key={row.key}>
                          <tr className={`transition-opacity duration-150 hover:bg-slate-50/70 ${isRowDimmed ? 'opacity-30 hover:opacity-100' : ''}`}>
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
                                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 mt-0.5">
                                  <span>{row.assignments.length} đội đang/đã nhận</span>
                                  {(row.orderCodes || []).map((oc) => (
                                    <span key={oc} className="px-1.5 py-0 rounded bg-slate-100 font-mono text-[10px] text-slate-600">
                                      {oc}
                                    </span>
                                  ))}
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
                  });
                })()}
                </tbody>
              </table>
            </div>
            <PaginationBar
              currentPage={paginatedMerged.currentPage}
              totalPages={paginatedMerged.totalPages}
              totalItems={paginatedMerged.totalItems}
              pageSize={paginatedMerged.pageSize}
              startItem={paginatedMerged.startItem}
              endItem={paginatedMerged.endItem}
              itemLabel="mặt hàng"
              className="rounded-none border-x-0 border-b-0"
              onPageChange={setProductsPage}
              onPageSizeChange={(size) => {
                setProductsPageSize(size);
                setProductsPage(1);
              }}
            />
          </div>
        );
      })()}

      {/* TAB 2: Tickets / Teams */}
      {viewTab === 'tickets' && (() => {
        return visibleConstructions.length === 0 ? (
          <div className="bg-white border border-dashed border-slate-300 rounded-xl p-8 text-center text-xs text-slate-500">
            {constructions.length === 0
              ? 'Chưa có phiếu thi công nào cho Đơn hàng Có lắp đặt.'
              : 'Không tìm thấy phiếu thi công nào khớp từ khóa tìm kiếm.'}
          </div>
        ) : (
          <div className="space-y-3">
            {paginatedTickets.pageItems.map((task) => {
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

              const isFocused = focusTarget?.targetId === task.id;
              const isCardExpanded = expandedTicketIds.has(task.id);
              const hasAnyExpandedTicket = paginatedTickets.pageItems.some((t) => expandedTicketIds.has(t.id));
              const isTicketDimmed = hasAnyExpandedTicket && !isCardExpanded;
              const promisedLabel = formatDateDdMmYyyy(task.promisedHandoverAt) || task.promisedHandoverAt || '—';
              const completedLabel = formatDateDdMmYyyy(task.completedAt) || task.completedAt || '';
              return (
                <div
                  key={task.id}
                  id={`con-card-${task.id}`}
                  className={`bg-white rounded-xl px-3.5 py-2.5 space-y-2 transition-all duration-150 ${
                    isFocused
                      ? 'border-2 border-indigo-500 ring-4 ring-indigo-100'
                      : isCardExpanded
                        ? 'border border-indigo-300 ring-2 ring-indigo-100/80 shadow-md'
                        : isTicketDimmed
                          ? 'border border-slate-200 opacity-30 hover:opacity-100'
                          : 'border border-slate-200'
                  }`}
                >
                  {/* Clean 2-Row Compact Header */}
                  <div className="space-y-1.5">
                    {/* Row 1: Title + Status Pill <-> Actions + Cost Chip */}
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
                        <button
                          type="button"
                          aria-expanded={isCardExpanded}
                          aria-label={`Mở chi tiết phiếu thi công ${task.code}`}
                          onClick={() => toggleExpandTicket(task.id)}
                          className="inline-flex items-center gap-1.5 text-left hover:text-blue-700 cursor-pointer"
                        >
                          {isCardExpanded ? (
                            <ChevronDown className="w-4 h-4 text-blue-600 shrink-0" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                          )}
                          <span className="px-2 py-0.5 rounded bg-slate-100 font-mono text-xs font-bold text-slate-700">
                            {task.code}
                          </span>
                          <span className="text-sm font-bold text-slate-900">
                            {task.workTitle || linkedDel?.batchName || linkedProc?.batchName || `Thi công ${task.code}`}
                          </span>
                        </button>
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold ${st.cls}`}>
                          <span aria-hidden="true" className="text-[9px]">●</span>
                          {st.label}
                        </span>
                        {!isLeader && (
                          <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${editable ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
                            {editable ? 'Việc của bạn' : 'Chỉ xem'}
                          </span>
                        )}
                        {task.usesExternalWorkers && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-semibold">
                            <Users className="w-3 h-3" />
                            Có NCTM ({task.externalWorkers?.length || 0} thợ)
                          </span>
                        )}
                        {missingNctmDoc && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-semibold">
                            Thiếu cam kết NCTM
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setDetailTaskId(task.id)}
                          aria-label={`Xem chi tiết phiếu thi công ${task.code}`}
                          title="Xem chi tiết phiếu thi công"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-300 text-slate-700 hover:text-blue-700 text-xs font-semibold cursor-pointer"
                        >
                          <Eye className="w-3 h-3" /> Xem chi tiết
                        </button>
                        <button
                          type="button"
                          disabled={exportingTaskId === task.id}
                          onClick={() => handleExportTaskHandover(task, linkedDel || linkedProc)}
                          aria-label={`Xuất biên bản bàn giao ${task.code}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold cursor-pointer disabled:opacity-60"
                        >
                          <FileText className="w-3 h-3" />
                          {exportingTaskId === task.id ? 'Đang xuất...' : 'Xuất biên bản'}
                        </button>
                        {onDeleteConstruction && (isLeader || (task.createdBy && task.createdBy === currentUser?.id)) && (
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await confirm({
                                title: 'Xác nhận xóa phiếu thi công',
                                message: `Bạn có chắc chắn muốn xóa phiếu thi công "${task.workTitle || task.code}"?`
                              });
                              if (ok) await onDeleteConstruction(task.id);
                            }}
                            aria-label={`Xóa phiếu thi công ${task.code}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" /> Xóa
                          </button>
                        )}
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-xs">
                          <span className="text-[10px] font-semibold uppercase tracking-wide text-blue-700">CP thi công:</span>
                          <span className="font-bold text-blue-900 tabular-nums">{formatVnd(task.totalConstructionCost || 0)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Row 2: Location Pill + Partner + Dates + Items <-> Supervisor */}
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 pl-5 text-xs">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0 flex-1">
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg border font-semibold bg-sky-50 text-sky-800 border-sky-200">
                          <MapPin className="w-3.5 h-3.5 shrink-0" />
                          <span>Điểm thi công: {loc?.name || task.locationNodeId}</span>
                        </span>
                        <span className="text-[11px] text-slate-600">
                          Đối tác: <strong className="text-slate-800">{installer?.name || 'Thuê NCTM trực tiếp'}</strong>
                        </span>
                        {(linkedDel || linkedProc) && (
                          <span className="text-[11px] text-slate-500">
                            Đơn: <strong className="font-mono text-slate-700">{linkedDel?.code || linkedProc?.code}</strong>
                          </span>
                        )}
                        <span className="text-[11px] text-slate-600">
                          Cam kết: <strong className="text-slate-800">{promisedLabel}</strong>
                        </span>
                        {completedLabel && (
                          <span className="text-[11px] text-emerald-700">
                            Hoàn thành: <strong>{completedLabel}</strong>
                          </span>
                        )}
                        {taskItems.length > 0 && (
                          <span className="px-1.5 py-0.5 rounded border border-slate-200 bg-slate-50 text-[10px] font-semibold text-slate-600 tabular-nums">
                            {taskItems.length} hạng mục
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-end shrink-0">
                        <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-600">
                          <strong>Giám sát phụ trách</strong>
                          {isLeader ? (
                            <select
                              aria-label={`Giám sát phụ trách ${task.code}`}
                              value={task.assigneeId || ''}
                              onChange={(e) => handleReassignAssignee(task.id, e.target.value)}
                              className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] text-slate-800"
                            >
                              {users.filter((u) => u.active !== false).map((u) => (
                                <option key={u.id} value={u.id}>{u.fullName}</option>
                              ))}
                            </select>
                          ) : (
                            <span className="font-semibold text-slate-800">{assignee?.fullName || task.assigneeId || '—'}</span>
                          )}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Collapsible Dropdown Details */}
                  {isCardExpanded && (
                    <div className="space-y-2.5 pt-2.5 border-t border-slate-100">
                      {/* Cost breakdown row */}
                      <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600">
                          <span>
                            Chi phí thuê thợ: <strong className="tabular-nums text-slate-900">{formatVnd(task.laborCost || 0)}</strong>
                          </span>
                          <span>
                            Phụ cấp &amp; phát sinh ({(task.allowanceExtraCosts || []).length}):{' '}
                            <strong className="tabular-nums text-slate-900">{formatVnd(allowanceSum)}</strong>
                          </span>
                        </div>
                        <span className="font-bold text-slate-900">
                          Tổng CP thi công: <span className="tabular-nums text-blue-700">{formatVnd(task.totalConstructionCost || 0)}</span>
                        </span>
                      </div>

                      {/* Per-product progress inside this ticket */}
                      {taskItems.length > 0 && (() => {
                        const isItemsExpanded = expandedTicketItemIds.has(task.id);
                        return (
                          <div className="rounded-lg border border-slate-200 bg-slate-50 overflow-hidden">
                            <div
                              onClick={() => toggleExpandTicketItems(task.id)}
                              className="px-3 py-2 flex items-center justify-between gap-2 cursor-pointer hover:bg-slate-100/70 transition-colors"
                            >
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                                {isItemsExpanded ? <ChevronDown className="w-3.5 h-3.5 text-slate-500" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-500" />}
                                Hạng mục sản phẩm giao đội này ({taskItems.length} dòng)
                              </span>
                              {editable && task.constructionStatus === CONSTRUCTION_STATUSES.DANG_NHAN_LAM && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSaveTaskProgress(task);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  <Save className="w-3 h-3" />
                                  Lưu tiến độ
                                </button>
                              )}
                            </div>
                            {isItemsExpanded && (
                              <div className="px-3 pb-3 pt-1 space-y-1.5 border-t border-slate-200/80">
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
                            )}
                          </div>
                        );
                      })()}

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

                      {/* Task note */}
                      {task.note && (
                        <div className="flex items-start gap-1.5 rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700">
                          <NotebookPen className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                          <div><strong>Ghi chú thi công:</strong> {task.note}</div>
                        </div>
                      )}

                      {/* Status Actions (hidden once ticket is DA_XONG) */}
                      {task.constructionStatus !== CONSTRUCTION_STATUSES.DA_XONG && (
                        <div className="border-t border-slate-100 pt-2.5 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs text-slate-500">Chuyển trạng thái thi công:</span>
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
                              <button
                                type="button"
                                onClick={() => handleMarkDone(task)}
                                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Đã xong &amp; Xác nhận bàn giao
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">Chỉ xem (phiếu giao cho người khác)</span>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            <PaginationBar
              currentPage={paginatedTickets.currentPage}
              totalPages={paginatedTickets.totalPages}
              totalItems={paginatedTickets.totalItems}
              pageSize={paginatedTickets.pageSize}
              startItem={paginatedTickets.startItem}
              endItem={paginatedTickets.endItem}
              itemLabel="phiếu thi công"
              onPageChange={setTicketsPage}
              onPageSizeChange={(size) => {
                setTicketsPageSize(size);
                setTicketsPage(1);
              }}
            />
          </div>
        );
      })()}

      {/* Modal Create Construction */}
      {showCreate && (() => {
        const availableRows = (demandSummary.mergedProducts || []).filter((r) => r.unassignedQty > 0);
        const hasAvailableRows = availableRows.length > 0;
        const q = productSearch.trim().toLowerCase();
        const visibleRows = q
          ? availableRows.filter((r) => (r.productName || '').toLowerCase().includes(q) || (r.orderCodes || []).join(',').toLowerCase().includes(q))
          : availableRows;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
            <form onSubmit={handleCreate} className={`w-full ${hasAvailableRows ? 'max-w-6xl' : 'max-w-3xl'} bg-white rounded-xl p-5 space-y-4 shadow-xl border border-slate-200 max-h-[92vh] overflow-y-auto`}>
              <h3 className="text-base font-bold text-slate-900">Tạo phiếu Thi công / Giao đội thợ (Bước 3)</h3>
              <div className={`grid grid-cols-1 ${hasAvailableRows ? 'lg:grid-cols-12 gap-5 items-start' : 'gap-3'}`}>
                <div className={hasAvailableRows ? 'lg:col-span-6 space-y-3' : 'space-y-3'}>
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

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Tên phiếu / hạng mục thi công</label>
                    <input
                      type="text"
                      value={form.workTitle}
                      onChange={(e) => setForm({ ...form, workTitle: e.target.value })}
                      placeholder="Để trống sẽ tự đặt: Lắp đặt <Tên SP> tại <Điểm lắp đặt>"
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
                </div>

                {hasAvailableRows && (
                  <div className="lg:col-span-6">
                    <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">
                          Chọn các sản phẩm &amp; chia SL giao cho đội thợ này <span className="text-rose-500">*</span>
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const allMap = {};
                              for (const r of availableRows) {
                                allMap[r.key] = { checked: true, qty: selectedItemMap[r.key]?.qty || r.unassignedQty };
                              }
                              setSelectedItemMap(allMap);
                            }}
                            className="px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Chọn tất cả ({availableRows.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedItemMap({})}
                            className="px-2 py-0.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold cursor-pointer"
                          >
                            Bỏ chọn
                          </button>
                        </div>
                      </div>
                      {availableRows.length > 5 && (
                        <input
                          type="text"
                          value={productSearch}
                          onChange={(e) => setProductSearch(e.target.value)}
                          placeholder="Tìm nhanh sản phẩm..."
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      )}
                      <div className="space-y-1.5 max-h-[400px] overflow-y-auto">
                        {visibleRows.map((row) => {
                          const entry = selectedItemMap[row.key] || { checked: false, qty: row.unassignedQty };
                          return (
                            <div key={row.key} className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded px-2.5 py-1.5 text-xs">
                              <label className="flex items-center gap-2 cursor-pointer min-w-0 flex-1">
                                <input
                                  type="checkbox"
                                  className="shrink-0"
                                  checked={Boolean(entry.checked)}
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    setSelectedItemMap((prev) => ({
                                      ...prev,
                                      [row.key]: { checked, qty: prev[row.key]?.qty || row.unassignedQty }
                                    }));
                                  }}
                                />
                                <span className="font-semibold text-slate-900 truncate">{row.productName}</span>
                                <span className="text-[11px] text-amber-700 shrink-0 whitespace-nowrap">(Còn {row.unassignedQty}/{row.requiredQty})</span>
                              </label>
                              {entry.checked && (
                                <label className="flex items-center gap-1.5 shrink-0">
                                  <span className="text-[11px] text-slate-600">SL giao:</span>
                                  <input
                                    type="number"
                                    min="1"
                                    max={row.unassignedQty}
                                    aria-label={`SL giao ${row.productName}`}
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
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setShowCreate(false)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer">Hủy</button>
                <button type="submit" className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">Lưu phiếu thi công</button>
              </div>
            </form>
          </div>
        );
      })()}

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

      {detailTaskId && (() => {
        const detailTask = constructions.find((c) => c.id === detailTaskId);
        if (!detailTask) return null;
        const linkedBatch = (detailTask.deliveryBatchId ? delMap.get(detailTask.deliveryBatchId) : null)
          || (detailTask.procurementBatchId ? procMap.get(detailTask.procurementBatchId) : null);
        return (
          <Step3ConstructionDetailModal
            task={detailTask}
            linkedBatch={linkedBatch}
            locations={projectLocations}
            partners={partners}
            users={users}
            exporting={exportingTaskId === detailTask.id}
            onExportHandover={() => handleExportTaskHandover(detailTask, linkedBatch)}
            onUploadCommitmentFile={(file, meta) => handleUploadCommitmentFile(detailTask.id, file, meta)}
            onClose={() => setDetailTaskId(null)}
          />
        );
      })()}
    </div>
  );
}

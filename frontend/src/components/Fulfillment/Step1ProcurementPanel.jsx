import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  GitFork,
  NotebookPen,
  FileText,
  Layers,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  Truck,
  Upload,
  Users,
  Warehouse,
  X
} from 'lucide-react';
import {
  DELIVERY_DESTINATION_TYPES,
  ORIGIN_SCOPES,
  PROCUREMENT_DOC_TYPES,
  PROCUREMENT_ROLES,
  PROCUREMENT_STATUSES,
  getRequiredProcurementDocTypes,
  summarizeProcurementInstallMeta,
  summarizeProcurementItemsMeta
} from '../../domain/fulfillment-procurement.js';
import {
  summarizeProcurementByAssignee,
  summarizeProjectProcurementByProduct
} from '../../domain/fulfillment-pull-through.js';
import { IMPORT_ENTITY_TYPES } from '../../domain/excel-bulk-import.js';
import {
  BOM_IMPORT_MODES,
  parseProjectBomRows,
  parseProjectBomText
} from '../../domain/project-bom-import.js';
import { formatVnd } from '../../utils/formatters.js';
import { formatDateDdMmYyyy } from '../../utils/dateTimeDefaults.js';
import { formatPartnerCoCqContacts } from '../../domain/partners-locations.js';
import PaginationBar from '../Common/PaginationBar.jsx';
import { DEFAULT_PAGE_SIZE, paginateItems } from '../../utils/pagination.js';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useConfirm } from '../../contexts/ConfirmContext.jsx';
import AttachmentChip from '../Common/AttachmentChip.jsx';
import { prepareUploadedFilePayload } from '../../utils/fileStorage.js';
import AttachmentFolderTree from '../Common/AttachmentFolderTree.jsx';
import { readXlsxRowsFromArrayBuffer } from '../../utils/xlsxReader.js';
import { downloadXlsxTemplate } from '../../utils/xlsxWriter.js';
import ExcelImportModal from '../Common/ExcelImportModal.jsx';
import Step1OrderFormModal from './Step1OrderFormModal.jsx';
import Step1OrderDetailModal from './Step1OrderDetailModal.jsx';
import Step1MandatoryDocsGrid, { STEP1_DOC_LABELS } from './Step1MandatoryDocsGrid.jsx';
import Step1OrderTreeModal from './Step1OrderTreeModal.jsx';

const ROLE_LABELS = {
  [PROCUREMENT_ROLES.NGUOI_MUA_HANG]: 'Người mua hàng',
  [PROCUREMENT_ROLES.KE_TOAN_MUA_HANG]: 'Kế toán mua hàng'
};

const ORIGIN_SCOPE_META = {
  [ORIGIN_SCOPES.IMPORTED]: { label: 'Nhập khẩu (CO-CQ)', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  [ORIGIN_SCOPES.DOMESTIC_VN]: { label: 'SX tại VN (GTCNXX)', cls: 'bg-teal-50 text-teal-700 border-teal-200' },
  [ORIGIN_SCOPES.MIXED]: { label: 'Hỗn hợp (CO-CQ + GTCNXX)', cls: 'bg-purple-50 text-purple-700 border-purple-200' }
};

const STATUS_META = {
  [PROCUREMENT_STATUSES.ORDERED]: { label: 'Đã đặt mua', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  [PROCUREMENT_STATUSES.IN_TRANSIT]: { label: 'Đang về từ NCC', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  [PROCUREMENT_STATUSES.RECEIVED]: { label: 'Đã bàn giao', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
};

function getDestinationMeta(batch, locMap) {
  if (batch.destinationLocationNodeId) {
    const loc = locMap.get(batch.destinationLocationNodeId);
    return {
      icon: MapPin,
      badgeCls: 'text-slate-800',
      label: `Địa điểm giao hàng: ${loc?.name || batch.hubLocationNote || batch.destinationLocationNodeId}`
    };
  }
  return {
    icon: MapPin,
    badgeCls: 'text-slate-700',
    label: batch.hubLocationNote ? `Địa điểm giao hàng: ${batch.hubLocationNote}` : 'Chưa chọn địa điểm giao hàng'
  };
}

export default function Step1ProcurementPanel({
  project,
  procurements = [],
  deliveries = [],
  constructions = [],
  acceptance = null,
  allocations = [],
  products = [],
  partners = [],
  locations = [],
  users = [],
  onCreateProcurement,
  onBulkImportProcurements,
  onUpdateProcurement,
  onAddProcurementFile,
  onDeleteProcurement,
  onImportBom,
  onJumpToStep,
  focusTarget = null,
  headerActionsNode = null
}) {
  const { isLeader, canEditTask, currentUser, onRemoveAttachment } = useAuth();
  const confirm = useConfirm();
  const [viewMode, setViewMode] = useState('orders'); // orders | by_product
  const [headerSearch, setHeaderSearch] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [productSearch, setProductSearch] = useState('');
  const [productStatusFilter, setProductStatusFilter] = useState('all'); // all | shortage | met
  const [ordersPage, setOrdersPage] = useState(1);
  const [ordersPageSize, setOrdersPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [productsPage, setProductsPage] = useState(1);
  const [productsPageSize, setProductsPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [expandedCardIds, setExpandedCardIds] = useState(() => new Set());
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const [expandedDocsIds, setExpandedDocsIds] = useState(() => new Set());
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [editingBatch, setEditingBatch] = useState(null);
  const [detailBatchId, setDetailBatchId] = useState(null);
  const [treeBatch, setTreeBatch] = useState(null);
  const [showImportOrders, setShowImportOrders] = useState(false);
  const [showQuotaModal, setShowQuotaModal] = useState(false);
  const [quotaPreview, setQuotaPreview] = useState(null);
  const [quotaMode, setQuotaMode] = useState(BOM_IMPORT_MODES.REPLACE);
  const [quotaError, setQuotaError] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const quotaFileRef = useRef(null);

  const userMap = useMemo(() => new Map((users || []).map((u) => [u.id, u])), [users]);
  const supplierMap = useMemo(() => new Map((partners || []).filter((p) => p.type === 'SUPPLIER').map((s) => [s.id, s])), [partners]);
  const productMap = useMemo(() => new Map((products || []).map((p) => [p.id, p])), [products]);
  const allocMap = useMemo(() => new Map((allocations || []).map((a) => [a.id, a])), [allocations]);
  const locMap = useMemo(() => new Map((locations || []).map((l) => [l.id, l])), [locations]);
  const detailBatch = useMemo(
    () => (detailBatchId ? procurements.find((p) => p.id === detailBatchId) || null : null),
    [procurements, detailBatchId]
  );

  const assigneeSummary = useMemo(
    () => summarizeProcurementByAssignee(procurements, users),
    [procurements, users]
  );

  const productSummary = useMemo(
    () => summarizeProjectProcurementByProduct(procurements, products, allocations, users),
    [procurements, products, allocations, users]
  );

  const shortageByProductId = useMemo(() => {
    const m = new Map();
    for (const row of productSummary) {
      if (row.shortageQty !== null && row.shortageQty > 0) {
        m.set(row.productId, row.shortageQty);
      }
    }
    return m;
  }, [productSummary]);

  const totalProjectOrderAmount = useMemo(
    () =>
      (procurements || []).reduce((sum, b) => {
        const amt = b.totalAmount !== undefined && b.totalAmount !== null
          ? Number(b.totalAmount) || 0
          : (b.items || []).reduce((s2, it) => s2 + (Number(it.lineTotal) || (Number(it.qty) || 0) * (Number(it.unitPrice) || 0)), 0);
        return sum + amt;
      }, 0),
    [procurements]
  );

  const quotaRowsWithTarget = productSummary.filter((r) => r.requiredQty !== null);
  const quotaMetCount = quotaRowsWithTarget.filter((r) => r.shortageQty === 0).length;

  const visibleOrders = useMemo(() => {
    const q = headerSearch.trim().toLowerCase();
    return procurements.filter((b) => {
      if (assigneeFilter !== 'all' && b.assigneeId !== assigneeFilter) return false;
      if (!q) return true;
      const supplierName = supplierMap.get(b.supplierId)?.name || '';
      const itemTexts = (Array.isArray(b.items) ? b.items : [])
        .map((it) => `${it.sku || ''} ${it.productName || ''} ${it.note || ''}`)
        .join(' ');
      const haystack = [
        b.code,
        b.batchName,
        b.note,
        b.routeNote,
        b.hubLocationNote,
        supplierName,
        itemTexts
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [procurements, assigneeFilter, headerSearch, supplierMap]);

  const filteredProductSummary = useMemo(() => {
    const combinedQuery = (headerSearch || productSearch).trim().toLowerCase();
    return productSummary.filter((row) => {
      if (productStatusFilter === 'shortage' && !(row.shortageQty !== null && row.shortageQty > 0)) return false;
      if (productStatusFilter === 'met' && !(row.requiredQty !== null && row.shortageQty === 0)) return false;
      if (combinedQuery) {
        if (!`${row.sku} ${row.productName}`.toLowerCase().includes(combinedQuery)) return false;
      }
      return true;
    });
  }, [productSummary, productStatusFilter, productSearch, headerSearch]);

  const paginatedOrders = useMemo(
    () => paginateItems(visibleOrders, ordersPage, ordersPageSize),
    [visibleOrders, ordersPage, ordersPageSize]
  );

  const paginatedProducts = useMemo(
    () => paginateItems(filteredProductSummary, productsPage, productsPageSize),
    [filteredProductSummary, productsPage, productsPageSize]
  );

  useEffect(() => {
    setOrdersPage(1);
  }, [headerSearch, assigneeFilter]);

  useEffect(() => {
    setProductsPage(1);
  }, [headerSearch, productSearch, productStatusFilter]);

  useEffect(() => {
    if (!focusTarget?.targetId) return;
    setViewMode('orders');
    const idx = visibleOrders.findIndex((b) => b.id === focusTarget.targetId);
    if (idx >= 0) {
      setOrdersPage(Math.floor(idx / ordersPageSize) + 1);
    }
    const timer = setTimeout(() => {
      const el = document.getElementById(`po-card-${focusTarget.targetId}`);
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 50);
    return () => clearTimeout(timer);
  }, [focusTarget?.targetId, focusTarget?.stamp, visibleOrders, ordersPageSize]);

  const toggleExpandCard = (batchId) => {
    setExpandedCardIds((prev) => {
      const next = new Set(prev);
      if (next.has(batchId)) next.delete(batchId);
      else next.add(batchId);
      return next;
    });
  };

  const toggleExpandItems = (batchId) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(batchId)) next.delete(batchId);
      else next.add(batchId);
      return next;
    });
  };

  const toggleExpandDocs = (batchId) => {
    setExpandedDocsIds((prev) => {
      const next = new Set(prev);
      if (next.has(batchId)) next.delete(batchId);
      else next.add(batchId);
      return next;
    });
  };

  const handleOpenCreate = () => {
    setEditingBatch(null);
    setShowOrderModal(true);
  };

  const handleOpenEdit = (batch) => {
    setEditingBatch(batch);
    setShowOrderModal(true);
  };

  const handleSubmitOrder = async (payload, editingId) => {
    if (editingId) {
      await onUpdateProcurement(editingId, payload);
    } else {
      await onCreateProcurement(payload);
    }
  };

  const handleUploadDocFile = async (batchId, docType, file, { relativePath } = {}) => {
    setErrorMsg('');
    try {
      const payload = await prepareUploadedFilePayload(file, {
        docType,
        uploadedBy: users[0]?.id,
        relativePath: relativePath || ''
      });
      await onAddProcurementFile(batchId, payload);
      return payload;
    } catch (err) {
      setErrorMsg(err.message || 'Không thể tải chứng từ.');
      throw err;
    }
  };

  const handleStatusChange = async (batch, nextStatus) => {
    setErrorMsg('');
    try {
      const patch = { status: nextStatus };
      if (nextStatus === PROCUREMENT_STATUSES.RECEIVED) {
        patch.receivedAt = batch.receivedAt || new Date().toISOString().slice(0, 10);
      }
      await onUpdateProcurement(batch.id, patch);
    } catch (err) {
      setErrorMsg(err.message || 'Không thể cập nhật trạng thái đơn nhập mua.');
    }
  };

  const handleReassignAssignee = async (batchId, nextAssigneeId) => {
    if (!nextAssigneeId) return;
    setErrorMsg('');
    try {
      await onUpdateProcurement(batchId, { assigneeId: nextAssigneeId });
    } catch (err) {
      setErrorMsg(err.message || 'Không thể phân công lại người phụ trách.');
    }
  };

  const handleDownloadQuotaTemplate = () => {
    const rows = [
      ['Mã SP (SKU)', 'Tên hàng hóa', 'ĐVT', 'Số lượng trúng thầu', 'Nguồn gốc', 'Phân loại LĐ'],
      ...(products || []).slice(0, 5).map((p) => [
        p.sku || '',
        p.name || '',
        p.unit || 'Chiếc',
        10,
        p.originType === 'IMPORTED' ? 'Nhập khẩu' : 'SX tại VN',
        p.defaultRequiresInstallation !== false ? 'Có LĐ' : 'Không LĐ'
      ])
    ];
    downloadXlsxTemplate(rows, `dinh-muc-hop-dong-${project.code || 'du-an'}.xlsx`, 'DINH_MUC_HD');
  };

  const handleUploadQuotaFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setQuotaError('');
    try {
      const projectLocs = locations.filter((l) => l.projectId === project.id);
      let parsed;
      if (file.name.toLowerCase().endsWith('.xlsx')) {
        const buf = await file.arrayBuffer();
        const rows = await readXlsxRowsFromArrayBuffer(buf);
        parsed = parseProjectBomRows(rows, { locations: projectLocs });
      } else {
        const text = await file.text();
        parsed = parseProjectBomText(text, { locations: projectLocs });
      }
      setQuotaPreview(parsed);
    } catch (err) {
      setQuotaPreview(null);
      setQuotaError(err?.message || 'Không thể đọc file Định mức Hợp đồng.');
    } finally {
      event.target.value = '';
    }
  };

  const handleConfirmQuotaImport = async () => {
    if (!quotaPreview?.items?.length || !onImportBom) return;
    setQuotaError('');
    try {
      await onImportBom(quotaPreview.items, { mode: quotaMode });
      setQuotaPreview(null);
      setShowQuotaModal(false);
    } catch (err) {
      setQuotaError(err?.message || 'Không thể lưu Định mức Hợp đồng.');
    }
  };

  const actionButtons = (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={headerSearch}
          onChange={(e) => setHeaderSearch(e.target.value)}
          placeholder="Tìm mã đơn, mã SP, tên, diễn giải..."
          aria-label="Tìm kiếm đơn nhập mua"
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
      {onBulkImportProcurements && (
        <button
          type="button"
          onClick={() => setShowImportOrders(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          Import Excel
        </button>
      )}
      <button
        type="button"
        onClick={handleOpenCreate}
        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" />
        Tạo đơn nhập mua
      </button>
    </div>
  );

  return (
    <div className="space-y-4 min-w-0">
      {headerActionsNode
        ? createPortal(actionButtons, headerActionsNode)
        : <div className="flex flex-wrap items-center justify-end gap-2">{actionButtons}</div>}

      {errorMsg && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 2 View Switcher Tabs + Assignee Chips on the same row */}
      <div className="bg-white border border-slate-200 rounded-xl p-2 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('orders')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${viewMode === 'orders'
              ? 'bg-blue-600 text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
          >
            <Users className="w-3.5 h-3.5" />
            Theo Người phụ trách &amp; Đơn ({procurements.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('by_product')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${viewMode === 'by_product'
              ? 'bg-blue-600 text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Tổng hợp theo Mặt hàng ({productSummary.length})
          </button>
        </div>

        {viewMode === 'orders' && assigneeSummary.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {assigneeSummary.map((row) => (
              <button
                key={row.assigneeId}
                type="button"
                onClick={() => setAssigneeFilter((prev) => (prev === row.assigneeId ? 'all' : row.assigneeId))}
                className={`px-2.5 py-1 rounded-lg border font-medium cursor-pointer ${assigneeFilter === row.assigneeId
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50'
                  }`}
              >
                <strong>{row.assigneeName}</strong>: {row.orderCount} đơn · {row.totalUnits} SP ·{' '}
                <span className="tabular-nums">{formatVnd(row.totalAmount)}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* VIEW 1: BY ASSIGNEE & PURCHASE ORDERS */}
      {viewMode === 'orders' && (
        <div className="space-y-2">

          {visibleOrders.length === 0 ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-xl p-8 text-center text-xs text-slate-500">
              Chưa có Đơn nhập mua nào. Hãy bấm <strong>Tạo đơn nhập mua</strong> để chọn mặt hàng từ Danh mục SP ({products.length} SP).
            </div>
          ) : (() => {
            const hasAnyExpandedOrder = paginatedOrders.pageItems.some((b) => expandedCardIds.has(b.id));
            return paginatedOrders.pageItems.map((batch) => {
              const st = STATUS_META[batch.status] || STATUS_META.ordered;
              const scopeMeta = ORIGIN_SCOPE_META[batch.originScope] || ORIGIN_SCOPE_META.DOMESTIC_VN;
              const destMeta = getDestinationMeta(batch, locMap);
              const DestIcon = destMeta.icon;
              const supplier = supplierMap.get(batch.supplierId);
              const assignee = userMap.get(batch.assigneeId);
              const requiredDocTypes = getRequiredProcurementDocTypes(batch.items || [], batch.originScope);
              const docsByType = new Map();
              (batch.documents || []).forEach((d) => {
                const list = docsByType.get(d.docType) || [];
                list.push(d);
                docsByType.set(d.docType, list);
              });
              const isLate =
                batch.supplierPromisedAt &&
                batch.status !== PROCUREMENT_STATUSES.RECEIVED &&
                new Date(batch.supplierPromisedAt).getTime() < Date.now();
              const editable = canEditTask(batch);
              const batchItems = Array.isArray(batch.items) ? batch.items : [];
              const batchAmount = batch.totalAmount !== undefined && batch.totalAmount !== null
                ? Number(batch.totalAmount) || 0
                : batchItems.reduce((s, it) => s + (Number(it.lineTotal) || (Number(it.qty) || 0) * (Number(it.unitPrice) || 0)), 0);
              const isCardExpanded = expandedCardIds.has(batch.id);
              const isItemsExpanded = expandedIds.has(batch.id);
              const isDocsExpanded = expandedDocsIds.has(batch.id);
              const itemMetaSummary = summarizeProcurementItemsMeta(batchItems, batch, allocMap, productMap);
              const installMetaSummary = summarizeProcurementInstallMeta(batchItems, batch, allocMap, productMap);
              const uploadedDocCount = requiredDocTypes.filter((dt) => (docsByType.get(dt) || []).length > 0).length;
              const orderedDateLabel = formatDateDdMmYyyy(batch.orderedAt) || batch.orderedAt;
              const promisedDateLabel = formatDateDdMmYyyy(batch.supplierPromisedAt) || batch.supplierPromisedAt || '—';
              const receivedDateLabel = formatDateDdMmYyyy(batch.receivedAt) || batch.receivedAt;

              const isFocused = focusTarget?.targetId === batch.id;
              const isOrderDimmed = hasAnyExpandedOrder && !isCardExpanded;
              return (
                <div
                  key={batch.id}
                  id={`po-card-${batch.id}`}
                  className={`bg-white rounded-xl px-3.5 py-2.5 space-y-2 shadow-xs transition-all duration-150 ${
                    isFocused
                      ? 'border-2 border-blue-500 ring-4 ring-blue-100'
                      : isCardExpanded
                        ? 'border border-blue-300 ring-2 ring-blue-100/80 shadow-md'
                        : isOrderDimmed
                          ? 'border border-slate-200 opacity-30 hover:opacity-100'
                          : 'border border-slate-200'
                  }`}
                >
                  {/* Top Summary Header (Compact single-band horizontal layout when collapsed) */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          aria-expanded={isCardExpanded}
                          aria-label={`Mở chi tiết đơn ${batch.code}`}
                          onClick={() => toggleExpandCard(batch.id)}
                          className="inline-flex items-center gap-1.5 text-left hover:text-blue-700 cursor-pointer"
                        >
                          {isCardExpanded ? (
                            <ChevronDown className="w-4 h-4 text-blue-600 shrink-0" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                          )}
                          <span className="px-2 py-0.5 rounded bg-slate-100 font-mono text-xs font-bold text-slate-700">
                            {batch.code}
                          </span>
                          <span className="text-sm font-bold text-slate-900">
                            {batch.batchName || `Đơn nhập mua ${batch.code}`}
                          </span>
                        </button>
                        {batch.status === PROCUREMENT_STATUSES.RECEIVED && (
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold ${st.cls}`}>
                            <span aria-hidden="true" className="text-[9px]">●</span>
                            {st.label}
                          </span>
                        )}
                        {!isLeader && (
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${editable
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                              }`}
                          >
                            {editable ? 'Việc của bạn' : 'Chỉ xem'}
                          </span>
                        )}
                      </div>

                      {/* Destination Label + Promised Date (Visible even when collapsed) */}
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs pl-5">
                        <span className={`inline-flex items-center gap-1.5 font-medium ${destMeta.badgeCls}`}>
                          <DestIcon className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                          <span>{destMeta.label}</span>
                        </span>
                        <span className="text-[11px] text-slate-500">
                          NCC hẹn giao:{' '}
                          <strong className={isLate ? 'text-rose-700' : 'text-slate-700'}>{promisedDateLabel}</strong>
                        </span>
                      </div>
                    </div>

                    {/* Right: Actions + Top-aligned Total Amount & Assignee stack */}
                    <div className="flex flex-wrap lg:flex-nowrap items-center lg:items-start justify-end gap-2.5 shrink-0">
                      <div className="flex flex-wrap items-center justify-end gap-1.5 lg:pt-1">
                      <button
                        type="button"
                        onClick={() => setDetailBatchId(batch.id)}
                        aria-label={`Xem chi tiết đơn ${batch.code}`}
                        title="Xem chi tiết đơn hàng"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-300 text-slate-700 hover:text-blue-700 text-xs font-semibold cursor-pointer"
                      >
                        <Eye className="w-3 h-3" /> Xem chi tiết
                      </button>
                      <button
                        type="button"
                        onClick={() => setTreeBatch(batch)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold cursor-pointer"
                      >
                        <GitFork className="w-3 h-3" /> Mở sơ đồ
                      </button>
                      {isLeader && (
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(batch)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" /> Sửa đơn
                        </button>
                      )}
                      {onDeleteProcurement && (isLeader || (batch.createdBy && batch.createdBy === currentUser?.id)) && (
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await confirm({
                              title: 'Xác nhận xóa đơn nhập mua',
                              message: `Bạn có chắc chắn muốn xóa đơn "${batch.batchName || batch.code}"?`
                            });
                            if (ok) await onDeleteProcurement(batch.id);
                          }}
                          aria-label={`Xóa đơn ${batch.code}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" /> Xóa
                        </button>
                      )}
                      {(() => {
                        const deliveredMatches = (deliveries || []).filter(
                          (del) => del && del.procurementBatchId === batch.id && del.status === 'delivered'
                        );
                        const deliveredInStep2 = deliveredMatches.length > 0;
                        if (deliveredInStep2 || batch.status === PROCUREMENT_STATUSES.RECEIVED) {
                          return null;
                        }
                        let label = 'Đang về';
                        let cls = 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200';
                        if (batch.supplierPromisedAt) {
                          const dateStr = String(batch.supplierPromisedAt).slice(0, 10);
                          const [y, m, d] = dateStr.split('-').map(Number);
                          if (y && m && d) {
                            const nowVn = new Date(Date.now() + 7 * 3600 * 1000);
                            const todayUtc = Date.UTC(nowVn.getUTCFullYear(), nowVn.getUTCMonth(), nowVn.getUTCDate());
                            const targetUtc = Date.UTC(y, m - 1, d);
                            const diffDays = Math.round((targetUtc - todayUtc) / 86400000);
                            if (diffDays === 0) {
                              label = 'Hàng sẽ về hôm nay';
                              cls = 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200';
                            } else if (diffDays > 0) {
                              label = `Hàng sẽ về sau ${diffDays} ngày`;
                              cls = 'bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200';
                            } else {
                              label = `Quá hẹn ${Math.abs(diffDays)} ngày`;
                              cls = 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200';
                            }
                          }
                        }
                        if (!editable) {
                          return (
                            <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold ${cls}`}>
                              <Truck className="w-3.5 h-3.5" /> {label}
                            </span>
                          );
                        }
                        return (
                          <button
                            type="button"
                            onClick={() => batch.status === PROCUREMENT_STATUSES.ORDERED && handleStatusChange(batch, PROCUREMENT_STATUSES.IN_TRANSIT)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${cls}`}
                          >
                            <Truck className="w-3.5 h-3.5" /> {label}
                          </button>
                        );
                      })()}
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <div className="rounded-lg bg-blue-50 border border-blue-200 px-2.5 py-1 text-right">
                          <div className="text-[9px] font-semibold uppercase tracking-wide text-blue-700 leading-tight">Tổng thành tiền đơn</div>
                          <div className="text-xs sm:text-sm font-bold text-blue-900 tabular-nums leading-tight">{formatVnd(batchAmount)}</div>
                        </div>
                        <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-600">
                          <strong>Phụ trách mua hàng</strong>
                          {isLeader ? (
                            <select
                              aria-label={`Phụ trách đơn ${batch.code}`}
                              value={batch.assigneeId || ''}
                              onChange={(e) => handleReassignAssignee(batch.id, e.target.value)}
                              className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] text-slate-800"
                            >
                              {users.filter((u) => u.active !== false).map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.fullName}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="font-semibold text-slate-800">{assignee?.fullName || batch.assigneeId}</span>
                          )}
                        </span>
                        {(() => {
                          const deliveredMatches = (deliveries || []).filter(
                            (del) => del && del.procurementBatchId === batch.id && del.status === 'delivered'
                          );
                          if (deliveredMatches.length === 0 && batch.status !== PROCUREMENT_STATUSES.RECEIVED) {
                            return null;
                          }
                          const receiverNames = Array.from(
                            new Set(
                              deliveredMatches
                                .map((del) => userMap.get(del.assigneeId)?.fullName || '')
                                .filter(Boolean)
                            )
                          );
                          return (
                            <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-600">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                              <strong>Người nhận hàng</strong>
                              <span className="font-semibold text-slate-800">
                                {receiverNames.length > 0 ? receiverNames.join(', ') : 'Đã nhận'}
                              </span>
                            </span>
                          );
                        })()}
                      </div>
                    </div>
                  </div>

                  {/* Collapsible Card Body (Sub-accordions stay inside card dropdown) */}
                  {isCardExpanded && (
                    <div className="space-y-2.5 pt-2.5 border-t border-slate-100">
                      <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-4 gap-y-1">
                        <span>
                          <strong>NCC:</strong> {supplier?.name || batch.supplierId}{' '}
                          <span className="text-slate-500">
                            ({batch.supplierContactName || '—'} · {batch.supplierContactPhone || '—'})
                          </span>
                        </span>
                        {formatPartnerCoCqContacts(supplier) && (
                          <span>
                            SĐT CO, CQ (NCC):{' '}
                            <strong className="text-slate-800">{formatPartnerCoCqContacts(supplier)}</strong>
                          </span>
                        )}
                        <span>Đặt mua: <strong className="text-slate-700">{orderedDateLabel}</strong></span>
                        <span>NCC hẹn giao: <strong className={isLate ? 'text-rose-700' : 'text-slate-700'}>{promisedDateLabel}</strong></span>
                        {batch.receivedAt && <span>Đã bàn giao: <strong className="text-emerald-700">{receivedDateLabel}</strong></span>}
                      </div>

                      {(batch.routeNote || batch.note) && (
                        <div className="flex items-start gap-1.5 rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700">
                          <NotebookPen className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                          <div className="space-y-0.5">
                            {batch.routeNote && (
                              <div><strong>Ghi chú địa điểm:</strong> {batch.routeNote}</div>
                            )}
                            {batch.note && (
                              <div><strong>Ghi chú đơn:</strong> {batch.note}</div>
                            )}
                          </div>
                        </div>
                      )}
                  {/* Line Items Table + Explicit Tax/Docs Summary Breakdown */}
                  {batchItems.length > 0 && (
                    <div className="border border-slate-200 rounded-lg overflow-hidden">
                      <button
                        type="button"
                        onClick={() => toggleExpandItems(batch.id)}
                        className="w-full px-3 py-1.5 bg-slate-50 hover:bg-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-700 cursor-pointer text-left"
                      >
                        <span className="inline-flex items-center gap-1">
                          {isItemsExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                          Chi tiết mặt hàng trong đơn ({batchItems.length} mặt hàng)
                        </span>
                        {(itemMetaSummary.length > 0 || installMetaSummary.length > 0) && (
                          <span className="flex flex-wrap items-center gap-1 text-[10px]">
                            {installMetaSummary.map((part) => (
                              <span key={part.label} className={`px-1.5 py-0.5 rounded border font-semibold ${part.cls}`}>
                                {part.label}
                              </span>
                            ))}
                            {itemMetaSummary.map((part) => (
                              <span key={part.label} className={`px-1.5 py-0.5 rounded border font-semibold ${part.cls}`}>
                                {part.label}
                              </span>
                            ))}
                          </span>
                        )}
                      </button>
                      {isItemsExpanded && (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead className="bg-slate-50/70 border-y border-slate-200 text-[11px] text-slate-500">
                              <tr>
                                <th className="py-1.5 px-2.5 font-semibold">Mã SP</th>
                                <th className="py-1.5 px-2.5 font-semibold">Tên sản phẩm</th>
                                <th className="py-1.5 px-2.5 font-semibold">Thuế · Hồ sơ · BH</th>
                                <th className="py-1.5 px-2.5 font-semibold">ĐVT</th>
                                <th className="py-1.5 px-2.5 font-semibold text-right">SL</th>
                                <th className="py-1.5 px-2.5 font-semibold text-right">Đơn giá</th>
                                <th className="py-1.5 px-2.5 font-semibold text-right">Thành tiền</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {batchItems.map((it, idx) => {
                                const alloc = it.allocationId ? allocMap.get(it.allocationId) : null;
                                const prod = productMap.get(it.productId || alloc?.productId);
                                const unitPrice = Number(it.unitPrice ?? prod?.unitPriceVat ?? alloc?.unitPriceVat ?? 0);
                                const lineTotal = Number(it.lineTotal ?? (Number(it.qty) || 0) * unitPrice);
                                const itemTax = it.taxType || batch.taxType || 'VAT';
                                const itemDocs = Array.isArray(it.expectedDocTypes)
                                  ? it.expectedDocTypes
                                  : (Array.isArray(batch.expectedDocTypes) ? batch.expectedDocTypes : []);
                                const itemWarranty = it.hasWarranty !== undefined ? Boolean(it.hasWarranty) : Boolean(batch.hasWarranty);
                                const taxLabel = itemTax === 'TRUC_TIEP' ? 'Thu trực tiếp' : (itemTax === 'KHONG_CO' ? 'Không có thuế' : 'VAT');
                                return (
                                  <tr key={`${it.productId || it.allocationId || idx}`} className="hover:bg-slate-50/50">
                                    <td className="py-1.5 px-2.5 font-mono text-slate-600">{it.sku || prod?.sku || '—'}</td>
                                    <td className="py-1.5 px-2.5 font-medium text-slate-900">{it.productName || prod?.name || it.allocationId}</td>
                                    <td className="py-1.5 px-2.5">
                                      <div className="flex flex-wrap gap-1 text-[10px]">
                                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-semibold">
                                          {taxLabel}
                                        </span>
                                        {Array.from(
                                          new Set(
                                            itemDocs
                                              .filter((d) => d && d !== 'KHAC')
                                              .map((d) => (d === 'CO' || d === 'CQ' || d === 'CO_CQ' ? 'CO-CQ' : d))
                                          )
                                        ).map((docCode) => (
                                          <span key={docCode} className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-medium">
                                            {docCode === 'HD_VAO' ? 'HĐ vào' : (docCode === 'GTCNXX' ? 'CN xuất xưởng' : docCode)}
                                          </span>
                                        ))}
                                        {itemWarranty && (
                                          <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
                                            Có BH
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                    <td className="py-1.5 px-2.5 text-slate-500">{it.unit || prod?.unit || 'Chiếc'}</td>
                                    <td className="py-1.5 px-2.5 text-right font-semibold tabular-nums">{it.qty}</td>
                                    <td className="py-1.5 px-2.5 text-right tabular-nums text-slate-700">{formatVnd(unitPrice)}</td>
                                    <td className="py-1.5 px-2.5 text-right font-semibold tabular-nums text-blue-700">{formatVnd(lineTotal)}</td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Mandatory Certificates Dropdown (Collapsed by default) */}
                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleExpandDocs(batch.id)}
                      className="w-full px-3 py-1.5 bg-slate-50 hover:bg-slate-100 flex items-center justify-between text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        {isDocsExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                        <FileText className="w-3.5 h-3.5 text-blue-600" />
                        Chứng từ bắt buộc của Đơn ({requiredDocTypes.map((t) => STEP1_DOC_LABELS[t]).join(' + ')})
                      </span>
                      <span className={`text-[11px] font-bold tabular-nums ${uploadedDocCount === requiredDocTypes.length ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {uploadedDocCount}/{requiredDocTypes.length} đã tải
                      </span>
                    </button>
                    {isDocsExpanded && (
                      <Step1MandatoryDocsGrid
                        batch={batch}
                        requiredDocTypes={requiredDocTypes}
                        docsByType={docsByType}
                        editable={editable}
                        onUploadDocFile={handleUploadDocFile}
                      />
                    )}
                  </div>
                    </div>
                  )}
                </div>
              );
            });
          })()}
          <PaginationBar
            currentPage={paginatedOrders.currentPage}
            totalPages={paginatedOrders.totalPages}
            totalItems={paginatedOrders.totalItems}
            pageSize={paginatedOrders.pageSize}
            startItem={paginatedOrders.startItem}
            endItem={paginatedOrders.endItem}
            itemLabel="đơn nhập mua"
            onPageChange={setOrdersPage}
            onPageSizeChange={(size) => {
              setOrdersPageSize(size);
              setOrdersPage(1);
            }}
          />
        </div>
      )}

      {/* VIEW 2: AGGREGATED BY PRODUCT ACROSS ALL ORDERS */}
      {viewMode === 'by_product' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden space-y-0">
          <div className="p-3 border-b border-slate-200 flex flex-wrap items-center gap-2 text-xs">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Tìm theo Mã SP hoặc Tên sản phẩm..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white"
              />
            </div>
            <div className="flex flex-wrap gap-1">
              {[
                { id: 'all', label: `Tất cả (${productSummary.length})` },
                { id: 'shortage', label: `Còn thiếu (${productSummary.filter((r) => r.shortageQty > 0).length})` },
                { id: 'met', label: `Đã đủ HĐ (${quotaMetCount})` }
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setProductStatusFilter(f.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${productStatusFilter === f.id
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">Mã SP</th>
                  <th className="py-2.5 px-3 font-semibold">Tên sản phẩm</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Định mức HĐ</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Đã chia mua</th>
                  <th className="py-2.5 px-3 font-semibold">Thiếu / Đủ</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Đơn giá TB</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Tổng Thành tiền</th>
                  <th className="py-2.5 px-3 font-semibold">Người phụ trách &amp; Đơn đang ôm</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProductSummary.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      Chưa có mặt hàng nào được đặt mua trong dự án.
                    </td>
                  </tr>
                ) : (
                  paginatedProducts.pageItems.map((row) => (
                    <tr key={row.productId} className="hover:bg-slate-50/70 align-top">
                      <td className="py-2.5 px-3 font-mono font-semibold text-slate-700">{row.sku}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{row.productName}</div>
                        <div className="text-[11px] text-slate-500">ĐVT: {row.unit}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-slate-700">
                        {row.requiredQty !== null ? row.requiredQty : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold tabular-nums text-slate-900">
                        {row.orderedQty}
                      </td>
                      <td className="py-2.5 px-3">
                        {row.requiredQty === null ? (
                          <span className="text-slate-400">Không đặt định mức</span>
                        ) : row.shortageQty > 0 ? (
                          <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-semibold">
                            Thiếu {row.shortageQty}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                            Đủ {row.orderedQty}/{row.requiredQty}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-slate-700">
                        {row.minUnitPrice !== null && row.minUnitPrice !== row.maxUnitPrice
                          ? `${formatVnd(row.minUnitPrice)} – ${formatVnd(row.maxUnitPrice)}`
                          : formatVnd(row.avgUnitPrice)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold tabular-nums text-blue-700">
                        {formatVnd(row.totalAmount)}
                      </td>
                      <td className="py-2.5 px-3">
                        {row.assignments.length === 0 ? (
                          <span className="text-rose-600 italic">Chưa giao ai mua</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {row.assignments.map((asg, idx) => (
                              <span
                                key={`${asg.batchId}-${idx}`}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] text-slate-700"
                              >
                                <strong>{asg.assigneeName}</strong>: {asg.qty}
                                <span className="font-mono text-[10px] text-slate-500">({asg.batchCode})</span>
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            currentPage={paginatedProducts.currentPage}
            totalPages={paginatedProducts.totalPages}
            totalItems={paginatedProducts.totalItems}
            pageSize={paginatedProducts.pageSize}
            startItem={paginatedProducts.startItem}
            endItem={paginatedProducts.endItem}
            itemLabel="mặt hàng"
            className="rounded-none border-x-0 border-b-0"
            onPageChange={setProductsPage}
            onPageSizeChange={(size) => {
              setProductsPageSize(size);
              setProductsPage(1);
            }}
          />
        </div>
      )}

      {/* Create / Edit Purchase Order Modal */}
      {showOrderModal && (
        <Step1OrderFormModal
          open={showOrderModal}
          editingBatch={editingBatch}
          project={project}
          procurements={procurements}
          products={products}
          allocations={allocations}
          partners={partners}
          locations={locations}
          users={users}
          shortageByProductId={shortageByProductId}
          onSubmitOrder={handleSubmitOrder}
          onClose={() => {
            setShowOrderModal(false);
            setEditingBatch(null);
          }}
        />
      )}

      {/* Optional Contract Quota Modal (Way B) */}
      {showQuotaModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-2xl bg-white rounded-xl shadow-2xl border border-slate-200 p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Nạp Định mức SP Hợp đồng dự án (Tùy chọn)</h3>
                <p className="text-xs text-slate-500">
                  Import danh sách hàng trúng thầu của dự án (VD: 100 SP) để hệ thống tự đối chiếu báo còn thiếu bao nhiêu khi chia đơn cho nhiều người.
                </p>
              </div>
              <button type="button" onClick={() => setShowQuotaModal(false)} className="p-1 rounded hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            {quotaError && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800">{quotaError}</div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadQuotaTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Tải file mẫu Định mức (.xlsx)
              </button>
              <button
                type="button"
                onClick={() => quotaFileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" /> Chọn file Excel (.xlsx / .csv)
              </button>
              <input
                ref={quotaFileRef}
                type="file"
                accept=".xlsx,.csv,.txt"
                className="hidden"
                onChange={handleUploadQuotaFile}
              />
              <select
                value={quotaMode}
                onChange={(e) => setQuotaMode(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
              >
                <option value={BOM_IMPORT_MODES.REPLACE}>Thay thế định mức cũ</option>
                <option value={BOM_IMPORT_MODES.APPEND}>Cộng thêm vào định mức hiện có</option>
              </select>
            </div>

            {quotaPreview && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 space-y-2">
                <div className="font-semibold text-emerald-800">
                  Đọc thành công {quotaPreview.items?.length || 0} mặt hàng định mức hợp đồng.
                </div>
                <div className="max-h-40 overflow-y-auto bg-white rounded border border-slate-200">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-slate-50 border-b border-slate-200">
                      <tr>
                        <th className="py-1.5 px-2">Mã SP</th>
                        <th className="py-1.5 px-2">Tên mặt hàng</th>
                        <th className="py-1.5 px-2 text-right">SL Hợp đồng</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(quotaPreview.items || []).slice(0, 15).map((r, i) => (
                        <tr key={i}>
                          <td className="py-1 px-2 font-mono">{r.sku}</td>
                          <td className="py-1 px-2">{r.name}</td>
                          <td className="py-1 px-2 text-right font-semibold">{r.totalQty}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowQuotaModal(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={!quotaPreview?.items?.length}
                onClick={handleConfirmQuotaImport}
                className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold cursor-pointer"
              >
                Lưu Định mức Hợp đồng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Orders Excel Import Modal */}
      {onBulkImportProcurements && (
        <ExcelImportModal
          open={showImportOrders}
          entityType={IMPORT_ENTITY_TYPES.PROCUREMENT}
          title="Import hàng loạt Đơn nhập mua từ Excel (.xlsx)"
          subtitle="Tải file Excel mẫu chuẩn để nạp nhiều Đơn nhập mua cùng lúc."
          templateFilePrefix={`don-nhap-mua-${project.code || 'du-an'}`}
          context={{ project, users, partners, allocations, products, procurements }}
          previewColumns={[
            { key: 'code', label: 'Mã đơn' },
            { key: 'batchName', label: 'Tên đơn' },
            { key: 'hubLocationNote', label: 'Nơi bàn giao' },
            { key: 'orderedAt', label: 'Ngày đặt' }
          ]}
          onConfirmImport={(rows) => onBulkImportProcurements(rows)}
          onClose={() => setShowImportOrders(false)}
        />
      )}

      {/* Order Detail Modal (Icon mắt) */}
      {detailBatch && (
        <Step1OrderDetailModal
          batch={detailBatch}
          deliveries={deliveries}
          products={products}
          allocations={allocations}
          partners={partners}
          locations={locations}
          users={users}
          isLeader={isLeader}
          onUploadDocFile={handleUploadDocFile}
          onOpenTree={(target) => setTreeBatch(target)}
          onEdit={(target) => handleOpenEdit(target)}
          onClose={() => setDetailBatchId(null)}
        />
      )}

      {/* Order Lifecycle Tree Modal (SPEC-020) */}
      {treeBatch && (
        <Step1OrderTreeModal
          batch={treeBatch}
          deliveries={deliveries}
          constructions={constructions}
          acceptance={acceptance}
          locations={locations}
          partners={partners}
          users={users}
          onJumpToStep={onJumpToStep}
          onClose={() => setTreeBatch(null)}
        />
      )}
    </div>
  );
}

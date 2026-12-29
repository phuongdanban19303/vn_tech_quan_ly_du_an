import React from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Clock,
  FileText,
  GitFork,
  MapPin,
  Pencil,
  PackageCheck,
  UserCheck,
  X
} from 'lucide-react';
import {
  DELIVERY_DESTINATION_TYPES,
  PROCUREMENT_DOC_TYPES,
  PROCUREMENT_STATUSES,
  getRequiredProcurementDocTypes,
  summarizeProcurementInstallMeta,
  summarizeProcurementItemsMeta
} from '../../domain/fulfillment-procurement.js';
import { formatDateDdMmYyyy } from '../../utils/dateTimeDefaults.js';
import { formatPartnerCoCqContacts } from '../../domain/partners-locations.js';
import { formatVnd } from '../../utils/formatters.js';
import { useAuth } from '../../contexts/AuthContext.jsx';
import AttachmentChip from '../Common/AttachmentChip.jsx';
import Step1MandatoryDocsGrid, { STEP1_DOC_LABELS } from './Step1MandatoryDocsGrid.jsx';

const DEST_LABELS = {
  [DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE]: 'TH1: Chở thẳng Điểm lắp đặt',
  [DELIVERY_DESTINATION_TYPES.COMPANY_WAREHOUSE]: 'TH2: Về Kho Công ty',
  [DELIVERY_DESTINATION_TYPES.OTHER_HUB]: 'TH3: Điểm tập kết khác'
};

const STATUS_LABELS = {
  [PROCUREMENT_STATUSES.ORDERED]: { label: 'Đã đặt mua', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  [PROCUREMENT_STATUSES.IN_TRANSIT]: { label: 'Đang về từ NCC', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  [PROCUREMENT_STATUSES.RECEIVED]: { label: 'Đã bàn giao', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
};

const TAX_LABELS = {
  VAT: 'VAT',
  TRUC_TIEP: 'Thu trực tiếp',
  KHONG_CO: 'Không có thuế'
};

function normalizeExpectedDocSet(rawDocs) {
  const list = Array.isArray(rawDocs) ? rawDocs : [];
  const normalized = new Set();
  for (const code of list) {
    if (code === 'CO' || code === 'CQ' || code === 'CO_CQ') {
      normalized.add(PROCUREMENT_DOC_TYPES.CO_CQ);
    } else if (code) {
      normalized.add(code);
    }
  }
  return normalized;
}

function StatusCell({ enabled }) {
  if (enabled) {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
        Có
      </span>
    );
  }
  return <span className="text-slate-400 text-[11px]">Không</span>;
}

export default function Step1OrderDetailModal({
  batch,
  deliveries = [],
  products = [],
  allocations = [],
  partners = [],
  locations = [],
  users = [],
  isLeader = false,
  onUploadDocFile,
  onOpenTree,
  onEdit,
  onClose
}) {
  const { canEditTask } = useAuth();
  if (!batch) return null;

  const userMap = new Map((users || []).map((u) => [u.id, u]));
  const supplierMap = new Map((partners || []).filter((p) => p.type === 'SUPPLIER').map((s) => [s.id, s]));
  const productMap = new Map((products || []).map((p) => [p.id, p]));
  const allocMap = new Map((allocations || []).map((a) => [a.id, a]));
  const locMap = new Map((locations || []).map((l) => [l.id, l]));

  const supplier = supplierMap.get(batch.supplierId);
  const assignee = userMap.get(batch.assigneeId);
  const statusMeta = STATUS_LABELS[batch.status] || STATUS_LABELS.ordered;
  const batchItems = Array.isArray(batch.items) ? batch.items : [];
  const itemMetaSummary = summarizeProcurementItemsMeta(batchItems, batch, allocMap, productMap);
  const installMetaSummary = summarizeProcurementInstallMeta(batchItems, batch, allocMap, productMap);
  const totalUnits = batchItems.reduce((sum, it) => sum + (Number(it.qty) || 0), 0);
  const totalAmount = batch.totalAmount !== undefined && batch.totalAmount !== null
    ? Number(batch.totalAmount) || 0
    : batchItems.reduce((s, it) => s + (Number(it.lineTotal) || (Number(it.qty) || 0) * (Number(it.unitPrice) || 0)), 0);

  const isLate = Boolean(
    batch.supplierPromisedAt &&
    batch.status !== PROCUREMENT_STATUSES.RECEIVED &&
    new Date(batch.supplierPromisedAt).getTime() < Date.now()
  );

  const destLoc = batch.destinationLocationNodeId ? locMap.get(batch.destinationLocationNodeId) : null;
  const destinationText = destLoc?.name || batch.hubLocationNote || batch.destinationLocationNodeId || 'Chưa chọn địa điểm giao hàng';

  const deliveredReceivers = Array.from(
    new Set(
      (deliveries || [])
        .filter((del) => del && del.procurementBatchId === batch.id && del.status === 'delivered')
        .map((del) => userMap.get(del.assigneeId)?.fullName || '')
        .filter(Boolean)
    )
  );

  const requiredDocTypes = getRequiredProcurementDocTypes(batchItems, batch.originScope);
  const editable = canEditTask(batch);
  const docsByType = new Map();
  (batch.documents || []).forEach((d) => {
    const list = docsByType.get(d.docType) || [];
    list.push(d);
    docsByType.set(d.docType, list);
  });
  const uploadedDocCount = requiredDocTypes.filter((dt) => (docsByType.get(dt) || []).length > 0).length;

  const modalContent = (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Chi tiết Đơn nhập mua ${batch.code}`}
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/80 flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-slate-200/80 font-mono text-xs font-bold text-slate-800">
                {batch.code}
              </span>
              <h3 className="text-base font-bold text-slate-900">
                Chi tiết Đơn nhập mua — {batch.code}
              </h3>
              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${statusMeta.cls}`}>
                {statusMeta.label}
              </span>
              {isLate && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-semibold">
                  <Clock className="w-3 h-3" /> NCC Trễ hẹn
                </span>
              )}
            </div>
            <div className="text-xs font-medium text-slate-600 truncate">
              {batch.batchName || `Đơn nhập mua ${batch.code}`}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng popup chi tiết"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {/* 3-card overview grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                <PackageCheck className="w-3.5 h-3.5 text-blue-600" /> Thông tin chung
              </div>
              <div className="text-lg font-extrabold text-blue-900 tabular-nums">{formatVnd(totalAmount)}</div>
              <div className="text-slate-700 flex flex-wrap items-center gap-1.5">
                <span>Quy mô: <strong>{batchItems.length} mặt hàng · {totalUnits} SP</strong></span>
                {installMetaSummary.map((part) => (
                  <span key={part.label} className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${part.cls}`}>
                    {part.label}
                  </span>
                ))}
              </div>
              <div className="flex flex-wrap gap-1 pt-0.5">
                {itemMetaSummary.map((part) => (
                  <span key={part.label} className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${part.cls}`}>
                    {part.label}
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-indigo-600" /> Thời gian & Nhân sự
              </div>
              <div className="text-slate-700">
                Đặt mua: <strong>{formatDateDdMmYyyy(batch.orderedAt) || batch.orderedAt || '—'}</strong>
              </div>
              <div className="text-slate-700">
                NCC hẹn giao:{' '}
                <strong className={isLate ? 'text-rose-700' : 'text-slate-900'}>
                  {formatDateDdMmYyyy(batch.supplierPromisedAt) || batch.supplierPromisedAt || '—'}
                </strong>
              </div>
              {batch.receivedAt && (
                <div className="text-emerald-700">
                  Đã bàn giao: <strong>{formatDateDdMmYyyy(batch.receivedAt) || batch.receivedAt}</strong>
                </div>
              )}
              <div className="text-slate-700">
                Phụ trách mua hàng: <strong>{assignee?.fullName || batch.assigneeId || '—'}</strong>
              </div>
              {deliveredReceivers.length > 0 && (
                <div className="text-emerald-700 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Đã nhận hàng B2: <strong>{deliveredReceivers.join(', ')}</strong></span>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-sky-600" /> Nhà cung cấp & Giao nhận
              </div>
              <div className="text-slate-800 font-semibold">{supplier?.name || batch.supplierId || '—'}</div>
              <div className="text-slate-600">
                Liên hệ NCC: {batch.supplierContactName || '—'} · {batch.supplierContactPhone || '—'}
              </div>
              <div className="text-slate-600">
                SĐT CO, CQ (NCC):{' '}
                <strong className="text-slate-900">{formatPartnerCoCqContacts(supplier) || '—'}</strong>
              </div>
              <div className="text-slate-700">
                Hình thức: <strong>{DEST_LABELS[batch.deliveryDestinationType] || batch.deliveryDestinationType || '—'}</strong>
              </div>
              <div className="text-sky-800 font-semibold">
                Địa điểm giao hàng: {destinationText}
              </div>
            </div>
          </div>

          {(batch.routeNote || batch.note) && (
            <div className="rounded-xl border border-slate-200 bg-amber-50/40 px-3.5 py-2.5 space-y-1 text-slate-700">
              {batch.routeNote && <div><strong>Ghi chú địa điểm:</strong> {batch.routeNote}</div>}
              {batch.note && <div><strong>Ghi chú đơn:</strong> {batch.note}</div>}
            </div>
          )}

          {/* Full Item Breakdown Table (explicit Tax, HD vao, CO-CQ, CN xuat xuong, Bao hanh columns) */}
          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-100/80 border-b border-slate-200 font-bold text-slate-800">
              Danh sách mặt hàng chi tiết ({batchItems.length} mặt hàng)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600">
                  <tr>
                    <th className="py-2 px-2.5 font-semibold text-center">#</th>
                    <th className="py-2 px-2.5 font-semibold">Mã SP</th>
                    <th className="py-2 px-2.5 font-semibold">Tên sản phẩm</th>
                    <th className="py-2 px-2.5 font-semibold">ĐVT</th>
                    <th className="py-2 px-2.5 font-semibold text-right">SL</th>
                    <th className="py-2 px-2.5 font-semibold text-right">Đơn giá</th>
                    <th className="py-2 px-2.5 font-semibold text-right">Thành tiền</th>
                    <th className="py-2 px-2.5 font-semibold text-center">Thuế</th>
                    <th className="py-2 px-2.5 font-semibold text-center">HĐ đầu vào</th>
                    <th className="py-2 px-2.5 font-semibold text-center">CO - CQ</th>
                    <th className="py-2 px-2.5 font-semibold text-center">CN xuất xưởng</th>
                    <th className="py-2 px-2.5 font-semibold text-center">Bảo hành</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {batchItems.map((it, idx) => {
                    const alloc = it.allocationId ? allocMap.get(it.allocationId) : null;
                    const prod = productMap.get(it.productId || alloc?.productId);
                    const unitPrice = Number(it.unitPrice ?? prod?.unitPriceVat ?? alloc?.unitPriceVat ?? 0);
                    const lineTotal = Number(it.lineTotal ?? (Number(it.qty) || 0) * unitPrice);
                    const itemTax = it.taxType || batch.taxType || 'VAT';
                    const docSet = normalizeExpectedDocSet(
                      Array.isArray(it.expectedDocTypes) ? it.expectedDocTypes : batch.expectedDocTypes
                    );
                    const hasWarranty = it.hasWarranty !== undefined ? Boolean(it.hasWarranty) : Boolean(batch.hasWarranty);

                    return (
                      <tr key={`${it.productId || it.allocationId || idx}`} className="hover:bg-slate-50/70">
                        <td className="py-2 px-2.5 text-center text-slate-400 tabular-nums">{idx + 1}</td>
                        <td className="py-2 px-2.5 font-mono text-slate-600 whitespace-nowrap">{it.sku || prod?.sku || '—'}</td>
                        <td className="py-2 px-2.5 font-medium text-slate-900 min-w-[180px]">{it.productName || prod?.name || it.allocationId}</td>
                        <td className="py-2 px-2.5 text-slate-500 whitespace-nowrap">{it.unit || prod?.unit || 'Chiếc'}</td>
                        <td className="py-2 px-2.5 text-right font-semibold tabular-nums">{it.qty}</td>
                        <td className="py-2 px-2.5 text-right tabular-nums text-slate-700 whitespace-nowrap">{formatVnd(unitPrice)}</td>
                        <td className="py-2 px-2.5 text-right font-semibold tabular-nums text-blue-700 whitespace-nowrap">{formatVnd(lineTotal)}</td>
                        <td className="py-2 px-2.5 text-center whitespace-nowrap">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-semibold">
                            {TAX_LABELS[itemTax] || itemTax}
                          </span>
                        </td>
                        <td className="py-2 px-2.5 text-center whitespace-nowrap">
                          <StatusCell enabled={docSet.has(PROCUREMENT_DOC_TYPES.HD_VAO)} />
                        </td>
                        <td className="py-2 px-2.5 text-center whitespace-nowrap">
                          <StatusCell enabled={docSet.has(PROCUREMENT_DOC_TYPES.CO_CQ)} />
                        </td>
                        <td className="py-2 px-2.5 text-center whitespace-nowrap">
                          <StatusCell enabled={docSet.has(PROCUREMENT_DOC_TYPES.GTCNXX)} />
                        </td>
                        <td className="py-2 px-2.5 text-center whitespace-nowrap">
                          <StatusCell enabled={hasWarranty} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mandatory Documents & Interactive Uploaders (Tải file / Thư mục / Đã nhận) */}
          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-100/80 font-bold text-slate-800 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-blue-600" />
                Chứng từ bắt buộc của Đơn ({requiredDocTypes.map((t) => STEP1_DOC_LABELS[t]).join(' + ')})
              </span>
              <span className={`text-[11px] font-bold tabular-nums ${uploadedDocCount === requiredDocTypes.length ? 'text-emerald-700' : 'text-amber-700'}`}>
                {uploadedDocCount}/{requiredDocTypes.length} đã tải
              </span>
            </div>
            <Step1MandatoryDocsGrid
              batch={batch}
              requiredDocTypes={requiredDocTypes}
              docsByType={docsByType}
              editable={editable}
              onUploadDocFile={onUploadDocFile}
            />
            {batch.itemListFile && (
              <div className="px-3.5 py-2.5 border-t border-slate-100 bg-white flex items-center gap-2 text-xs">
                <span className="font-semibold text-slate-700">Bảng kê đính kèm:</span>
                <AttachmentChip
                  file={batch.itemListFile}
                  scope="procurement"
                  entityId={batch.id}
                  ownerAssigneeId={batch.assigneeId}
                  hideApproval
                />
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-end gap-2">
          {onOpenTree && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenTree(batch);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold cursor-pointer"
            >
              <GitFork className="w-3.5 h-3.5" /> Mở sơ đồ
            </button>
          )}
          {isLeader && onEdit && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(batch);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" /> Sửa đơn
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}

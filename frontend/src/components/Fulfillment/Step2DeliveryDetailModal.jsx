import React from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRightCircle,
  CheckCircle2,
  FileText,
  MapPin,
  PackageCheck,
  Pencil,
  Truck,
  UserCheck,
  Warehouse,
  X
} from 'lucide-react';
import { DELIVERY_STATUSES, TEMP_TRANSFER_STATUSES } from '../../domain/fulfillment-delivery.js';
import { DELIVERY_DESTINATION_TYPES } from '../../domain/fulfillment-procurement.js';
import { formatDateDdMmYyyy } from '../../utils/dateTimeDefaults.js';
import { formatVnd } from '../../utils/formatters.js';
import { useAuth } from '../../contexts/AuthContext.jsx';
import Step2HandoverReceiptBox from './Step2HandoverReceiptBox.jsx';

const FORWARD_STATUS_LABELS = {
  pending: { label: 'Chờ chuyển đến điểm lắp đặt', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  in_transit: { label: 'Đang chuyển đến điểm lắp đặt', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  delivered: { label: 'Đã bàn giao', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
};

export default function Step2DeliveryDetailModal({
  delivery,
  linkedProc = null,
  locations = [],
  products = [],
  allocations = [],
  users = [],
  onUploadReceiptFile,
  onMarkItemTransferredToSite,
  onOpenForwardModal,
  onMarkForwardDelivered,
  onEdit,
  onClose
}) {
  const { currentUser, isLeader, canEditTask } = useAuth();
  if (!delivery) return null;

  const userMap = new Map((users || []).map((u) => [u.id, u]));
  const locMap = new Map((locations || []).map((l) => [l.id, l]));
  const productMap = new Map((products || []).map((p) => [p.id, p]));
  const allocMap = new Map((allocations || []).map((a) => [a.id, a]));

  const loc = delivery.locationNodeId ? locMap.get(delivery.locationNodeId) : null;
  const assignee = userMap.get(delivery.assigneeId);
  const editable = canEditTask(delivery);
  const delItems = Array.isArray(delivery.items) ? delivery.items : [];
  const totalQty = delItems.reduce((s, it) => s + Number(it.totalDeliveredQty || 0), 0);
  const inTempQty = delItems.reduce(
    (s, it) => s + (it.tempTransferStatus === TEMP_TRANSFER_STATUSES.TRANSFERRED_TO_SITE ? 0 : Number(it.offsiteStoredQty || 0)),
    0
  );
  const atSiteQty = Math.max(0, totalQty - inTempQty);
  const sitePct = totalQty > 0 ? Math.round((atSiteQty * 100) / totalQty) : (delivery.siteReceivedPercent ?? 100);
  const offsitePct = totalQty > 0 ? Math.max(0, 100 - sitePct) : (delivery.offsiteStoredPercent ?? 0);
  const extraCosts = Array.isArray(delivery.extraCosts) ? delivery.extraCosts : [];
  const extraSum = extraCosts.reduce((s, c) => s + Number(c.amount || 0), 0);
  const needsInstall = delivery.requiresInstallation !== false;

  const isHubDestination = delivery.deliveryDestinationType !== DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE;
  const hasTempItems = inTempQty > 0 || (delItems.length === 0 && offsitePct > 0);
  const requiresWarehouseReceiveStep = isHubDestination || hasTempItems;
  const isDelivered = delivery.status === DELIVERY_STATUSES.DELIVERED;
  const deliveredBadgeLabel = requiresWarehouseReceiveStep && delivery.forwardStatus !== 'delivered'
    ? 'Đã nhận'
    : 'Đã bàn giao';

  const destinationLabel = delivery.deliveryDestinationType === DELIVERY_DESTINATION_TYPES.COMPANY_WAREHOUSE
    ? `TH2 · Về Kho Công ty: ${delivery.hubLocationNote || 'Kho chính Công ty'}`
    : delivery.deliveryDestinationType === DELIVERY_DESTINATION_TYPES.OTHER_HUB
      ? `TH3 · Điểm tập kết khác: ${delivery.hubLocationNote || 'Kho tập kết'}`
      : `TH1 · Điểm lắp đặt: ${loc?.name || delivery.locationNodeId || 'Điểm trường'}`;

  const deliveryDateStr = formatDateDdMmYyyy(delivery.deliveredAt || delivery.plannedDeliveryAt)
    || delivery.deliveredAt
    || delivery.plannedDeliveryAt
    || '—';
  const forwardDateStr = formatDateDdMmYyyy(delivery.forwardPlannedAt) || delivery.forwardPlannedAt || '';

  const showForwardBlock = isDelivered && (
    isHubDestination ||
    hasTempItems ||
    Boolean(delivery.forwardLocationNodeId || delivery.forwardCarrierName)
  );
  const fwdMeta = FORWARD_STATUS_LABELS[delivery.forwardStatus || 'pending'] || FORWARD_STATUS_LABELS.pending;
  const fwdLoc = (delivery.forwardLocationNodeId || (!isHubDestination ? delivery.locationNodeId : null))
    ? locMap.get(delivery.forwardLocationNodeId || delivery.locationNodeId)
    : null;
  const fwdUser = delivery.forwardAssigneeId ? userMap.get(delivery.forwardAssigneeId) : null;
  const canEditForward = isLeader || editable || (currentUser?.id && currentUser.id === delivery.forwardAssigneeId);

  const modalContent = (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Chi tiết Đợt Giao nhận ${delivery.code}`}
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/80 flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-slate-200/80 font-mono text-xs font-bold text-slate-800">
                {delivery.code}
              </span>
              <h3 className="text-base font-bold text-slate-900">
                Chi tiết Đợt Giao nhận — {delivery.code}
              </h3>
              {isDelivered && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold bg-emerald-50 text-emerald-700 border-emerald-200">
                  <CheckCircle2 className="w-3 h-3" /> {deliveredBadgeLabel}
                </span>
              )}
              {offsitePct > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold">
                  <Warehouse className="w-3 h-3" /> Gửi kho tạm: {offsitePct}%
                </span>
              )}
            </div>
            <div className="text-xs font-medium text-slate-600 truncate">
              {delivery.batchName || linkedProc?.batchName || `Đợt giao nhận ${delivery.code}`}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng popup chi tiết đợt giao nhận"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Tổng quan & Chi phí */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                <PackageCheck className="w-3.5 h-3.5 text-blue-600" /> Tổng quan &amp; Chi phí
              </div>
              <div className="text-lg font-extrabold text-blue-900 tabular-nums">
                {formatVnd(delivery.totalDeliveryCost || 0)}
              </div>
              <div className="text-slate-600 space-y-0.5">
                <div>Vận chuyển: <strong className="text-slate-800">{formatVnd(delivery.shippingCost || 0)}</strong></div>
                <div>Phát sinh ({extraCosts.length} khoản): <strong className="text-slate-800">{formatVnd(extraSum)}</strong></div>
              </div>
              <div className="flex flex-wrap gap-1 pt-0.5">
                <span className="px-2 py-0.5 rounded border border-emerald-200 bg-emerald-50 text-emerald-800 text-[11px] font-semibold">
                  Tại điểm nhận: {totalQty > 0 ? `${atSiteQty}/${totalQty} SP (${sitePct}%)` : `${sitePct}%`}
                </span>
                <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${needsInstall ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                  {needsInstall ? 'Có lắp đặt' : 'Không lắp đặt'}
                </span>
              </div>
            </div>

            {/* Nguồn B1, Thời gian & Nhân sự */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-indigo-600" /> Nguồn đơn &amp; Nhân sự
              </div>
              <div className="text-slate-700">
                Từ đơn B1: <strong>{linkedProc ? `${linkedProc.code} — ${linkedProc.batchName}` : '—'}</strong>
              </div>
              <div className="text-slate-700">
                Ngày giao: <strong>{deliveryDateStr}</strong>
              </div>
              <div className="text-slate-700">
                Phụ trách nhận: <strong>{assignee?.fullName || delivery.assigneeId || '—'}</strong>
              </div>
              <div className="text-slate-600">
                Người giao: <strong>{delivery.senderContactName || 'Chưa có'}</strong>
                {delivery.senderContactPhone && ` (${delivery.senderContactPhone})`}
              </div>
              <div className="text-slate-600">
                Người nhận tại điểm: <strong>{delivery.receiverContactName || 'Chưa có'}</strong>
                {delivery.receiverContactPhone && ` (${delivery.receiverContactPhone})`}
              </div>
            </div>

            {/* Địa điểm & Chuyển tiếp */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-sky-600" /> Địa điểm giao nhận
              </div>
              <div className="text-sky-900 font-semibold">{destinationLabel}</div>
              {delivery.offsiteWarehouseNote && (
                <div className="text-amber-800">
                  Kho tạm: <strong>{delivery.offsiteWarehouseNote}</strong>
                </div>
              )}
              {delivery.deliveryTermsNote && (
                <div className="text-slate-600">Ghi chú giao nhận: {delivery.deliveryTermsNote}</div>
              )}
              {delivery.incidentNote && (
                <div className="text-rose-700">Sự cố / lưu ý: {delivery.incidentNote}</div>
              )}
            </div>
          </div>

          {showForwardBlock && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-indigo-900 inline-flex items-center gap-1.5">
                    <Truck className="w-4 h-4 text-indigo-600" />
                    Chuyển tiếp đến Điểm lắp đặt
                  </span>
                  <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${fwdMeta.cls}`}>
                    {fwdMeta.label}
                  </span>
                </div>
                {canEditForward && (
                  <div className="flex flex-wrap gap-1.5">
                    {onOpenForwardModal && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenForwardModal(delivery);
                        }}
                        className="px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        {delivery.forwardCarrierName || delivery.forwardLocationNodeId ? 'Cập nhật chuyển hàng' : 'Điền thông tin chuyển hàng'}
                      </button>
                    )}
                    {delivery.forwardStatus !== 'delivered' && onMarkForwardDelivered && (
                      <button
                        type="button"
                        onClick={() => onMarkForwardDelivered(delivery)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        <CheckCircle2 className="w-3 h-3" /> Đã bàn giao
                      </button>
                    )}
                  </div>
                )}
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-700">
                <span><strong>Điểm đích:</strong> {fwdLoc?.name || delivery.forwardLocationNodeId || 'Chưa chọn'}</span>
                <span>
                  <strong>Đơn vị vận chuyển:</strong> {delivery.forwardCarrierName || 'Chưa điền'}
                  {delivery.forwardCarrierPhone && ` (${delivery.forwardCarrierPhone})`}
                </span>
                <span><strong>Phụ trách chuyển hàng:</strong> {fwdUser?.fullName || delivery.forwardAssigneeId || 'Chưa gán'}</span>
                {forwardDateStr && <span><strong>Ngày chuyển:</strong> {forwardDateStr}</span>}
              </div>
              {delivery.forwardNote && (
                <div className="text-slate-700"><strong>Ghi chú chuyển tiếp:</strong> {delivery.forwardNote}</div>
              )}
            </div>
          )}

          {/* Items table */}
          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-100/80 border-b border-slate-200 font-bold text-slate-800">
              Danh sách sản phẩm giao nhận ({delItems.length} mặt hàng)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600">
                  <tr>
                    <th className="py-2 px-3 font-semibold">Tên sản phẩm</th>
                    <th className="py-2 px-3 font-semibold text-right">Tổng SL giao</th>
                    <th className="py-2 px-3 font-semibold text-right">Nhận tại điểm</th>
                    <th className="py-2 px-3 font-semibold text-right">Gửi kho tạm</th>
                    <th className="py-2 px-3 font-semibold">Kho tạm &amp; Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {delItems.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-4 px-3 text-center text-slate-400">
                        Chưa có dòng sản phẩm chi tiết.
                      </td>
                    </tr>
                  ) : (
                    delItems.map((it, idx) => {
                      const alloc = allocMap.get(it.allocationId);
                      const prod = productMap.get(it.productId || alloc?.productId);
                      const offQty = Number(it.offsiteStoredQty || 0);
                      const isTransferred = it.tempTransferStatus === TEMP_TRANSFER_STATUSES.TRANSFERRED_TO_SITE;
                      return (
                        <tr key={idx} className="hover:bg-slate-50/70">
                          <td className="py-2 px-3 font-medium text-slate-900">{it.productName || prod?.name || it.allocationId}</td>
                          <td className="py-2 px-3 text-right font-bold tabular-nums">{it.totalDeliveredQty}</td>
                          <td className="py-2 px-3 text-right text-emerald-700 font-semibold tabular-nums">{it.siteReceivedQty}</td>
                          <td className="py-2 px-3 text-right text-amber-700 font-semibold tabular-nums">{offQty}</td>
                          <td className="py-2 px-3">
                            {offQty === 0 ? (
                              <span className="text-[11px] text-emerald-700 font-medium">Đủ tại điểm nhận</span>
                            ) : isTransferred ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                                <CheckCircle2 className="w-3 h-3" />
                                Đã chuyển về điểm lắp đặt ({it.offsiteWarehouseNote || delivery.offsiteWarehouseNote || 'Kho tạm'})
                              </span>
                            ) : (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold">
                                  <Warehouse className="w-3 h-3" />
                                  Đang ở kho tạm: {it.offsiteWarehouseNote || delivery.offsiteWarehouseNote || 'Chưa ghi tên'}
                                </span>
                                {editable && onMarkItemTransferredToSite && (
                                  <button
                                    type="button"
                                    onClick={() => onMarkItemTransferredToSite(delivery, idx)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-semibold cursor-pointer"
                                  >
                                    <ArrowRightCircle className="w-3 h-3" />
                                    Đã chuyển về điểm lắp đặt
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Interactive Biên bản bàn giao */}
          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-100/80 border-b border-slate-200 font-bold text-slate-800 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-blue-600" />
              Biên bản bàn giao / giao nhận
            </div>
            <div className="p-2.5 bg-white">
              <Step2HandoverReceiptBox
                delivery={delivery}
                editable={editable}
                onUploadReceiptFile={onUploadReceiptFile}
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-end gap-2">
          {(isLeader || editable) && onEdit && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(delivery);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" /> Sửa đợt giao nhận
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

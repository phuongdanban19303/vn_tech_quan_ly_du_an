import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  GitFork,
  MapPin,
  ShoppingCart,
  Truck,
  UserCheck,
  Wrench,
  X
} from 'lucide-react';
import { buildProcurementOrderTree } from '../../domain/procurement-order-tree.js';
import { useFileViewer } from '../../contexts/FileViewerContext.jsx';
import { formatVnd } from '../../utils/formatters.js';

const DEST_LABELS = {
  DIRECT_TO_SITE: 'TH1: Chở thẳng Điểm lắp đặt',
  COMPANY_WAREHOUSE: 'TH2: Về Kho Công ty',
  OTHER_HUB: 'TH3: Điểm tập kết khác'
};

const TAX_LABELS = {
  VAT: 'Có thuế (VAT)',
  TRUC_TIEP: 'Thu trực tiếp',
  KHONG_CO: 'Không có thuế'
};

const PROC_STATUS = {
  ordered: { label: 'Đã đặt mua', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  in_transit: { label: 'Đang về từ NCC', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  received: { label: 'Đã nhận hàng', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
};

const DEL_STATUS = {
  scheduled: { label: 'Lên lịch giao', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  in_delivery: { label: 'Đang giao hàng', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  delivered: { label: 'Đã bàn giao', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
};

const CON_STATUS = {
  dang_nhan_lam: { label: 'Đang thi công', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  da_xong: { label: 'Đã lắp xong', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  khong_lam_duoc: { label: 'Không làm được', cls: 'bg-rose-50 text-rose-700 border-rose-200' }
};

const ACC_STATUS = {
  chua_nop: { cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  chua_duoc_duyet: { cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  da_duoc_duyet: { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
};

export default function Step1OrderTreeModal({
  batch,
  deliveries = [],
  constructions = [],
  acceptance = null,
  locations = [],
  partners = [],
  users = [],
  onJumpToStep,
  onClose
}) {
  const tree = useMemo(
    () =>
      buildProcurementOrderTree(batch, {
        deliveries,
        constructions,
        acceptance,
        locations,
        partners,
        users
      }),
    [batch, deliveries, constructions, acceptance, locations, partners, users]
  );

  const { openFileViewer } = useFileViewer();
  const [selectedRef, setSelectedRef] = useState(() =>
    batch?.id ? { kind: 'procurement', id: batch.id } : null
  );

  if (!tree) return null;

  const { procurement, deliveries: deliveryNodes, directConstructions, acceptance: accNode, summary } = tree;
  const procBadge = PROC_STATUS[procurement.status] || PROC_STATUS.ordered;
  const accBadge = ACC_STATUS[accNode.status] || ACC_STATUS.chua_nop;

  const handleJump = (stepNum, targetId = null) => {
    if (onJumpToStep) onJumpToStep(stepNum, targetId);
    if (onClose) onClose();
  };

  // Resolve currently inspected node detail
  const selectedDetail = (() => {
    if (!selectedRef || selectedRef.kind === 'procurement') {
      const destText = DEST_LABELS[procurement.deliveryDestinationType] || procurement.deliveryDestinationType || '—';
      const placeDetail = procurement.destinationLocationName || procurement.hubLocationNote || '';
      return {
        kind: 'procurement',
        stepNum: 1,
        stepLabel: 'Bước 1 · Nhập mua',
        targetId: procurement.id,
        code: procurement.code,
        title: procurement.title,
        statusLabel: procBadge.label,
        statusCls: procBadge.cls,
        fields: [
          { label: 'Nhà cung cấp', value: `${procurement.supplierName}${procurement.supplierContactName ? ` (${procurement.supplierContactName}${procurement.supplierContactPhone ? ` · ${procurement.supplierContactPhone}` : ''})` : ''}` },
          { label: 'Phụ trách mua', value: procurement.assigneeName },
          { label: 'Hình thức bàn giao', value: `${destText}${placeDetail ? ` — ${placeDetail}` : ''}` },
          { label: 'Người nhận tại điểm', value: procurement.destinationContactName ? `${procurement.destinationContactName}${procurement.destinationContactPhone ? ` · ${procurement.destinationContactPhone}` : ''}` : '—' },
          { label: 'Ngày đặt / Hẹn giao', value: `${procurement.orderedAt ? String(procurement.orderedAt).slice(0, 10) : '—'} / ${procurement.supplierPromisedAt ? String(procurement.supplierPromisedAt).slice(0, 10) : '—'}` },
          { label: 'Ngày nhận thực tế', value: procurement.receivedAt ? String(procurement.receivedAt).slice(0, 10) : 'Chưa nhận' },
          { label: 'Thuế & Bảo hành', value: `${TAX_LABELS[procurement.taxType] || procurement.taxType} · ${procurement.hasWarranty ? 'Có bảo hành' : 'Không bảo hành'}` },
          { label: 'Tổng giá trị đơn', value: formatVnd(procurement.totalAmount), highlight: true }
        ],
        badges: procurement.expectedDocTypes.length > 0 ? [`Hồ sơ NCC: ${procurement.expectedDocTypes.join(', ')}`] : [],
        notes: [
          procurement.routeNote ? `Ghi chú địa điểm: ${procurement.routeNote}` : '',
          procurement.note ? `Ghi chú đơn: ${procurement.note}` : ''
        ].filter(Boolean),
        files: procurement.files,
        items: procurement.items.map((it) => ({
          name: it.productName || it.sku || it.productId || it.allocationId || 'Sản phẩm',
          sub: it.sku || '',
          cols: [
            `${Number(it.qty || 0)} ${it.unit || 'SP'}`,
            it.unitPrice ? formatVnd(it.unitPrice) : '—',
            it.lineTotal ? formatVnd(it.lineTotal) : '—'
          ]
        })),
        itemHeaders: ['Sản phẩm', 'Số lượng', 'Đơn giá', 'Thành tiền']
      };
    }
    if (selectedRef.kind === 'delivery') {
      const del = deliveryNodes.find((d) => d.id === selectedRef.id);
      if (del) {
        const badge = DEL_STATUS[del.status] || DEL_STATUS.scheduled;
        const extraSummary = del.extraCosts.length > 0
          ? ` (${del.extraCosts.map((c) => `${c.name}: ${formatVnd(c.amount || 0)}`).join(', ')})`
          : '';
        return {
          kind: 'delivery',
          stepNum: 2,
          stepLabel: 'Bước 2 · Giao nhận',
          targetId: del.id,
          code: del.code,
          title: del.title,
          statusLabel: badge.label,
          statusCls: badge.cls,
          fields: [
            { label: 'Phụ trách giao nhận', value: del.assigneeName },
            { label: 'Điểm nhận / Tập kết', value: del.locationName !== '—' ? del.locationName : (del.hubLocationNote || '—') },
            { label: 'Người giao hàng', value: del.senderContactName ? `${del.senderContactName}${del.senderContactPhone ? ` · ${del.senderContactPhone}` : ''}` : '—' },
            { label: 'Người nhận tại điểm', value: del.receiverContactName ? `${del.receiverContactName}${del.receiverContactPhone ? ` · ${del.receiverContactPhone}` : ''}` : '—' },
            { label: 'Dự kiến / Thực tế giao', value: `${del.plannedDeliveryAt ? String(del.plannedDeliveryAt).slice(0, 10) : '—'} / ${del.deliveredAt ? String(del.deliveredAt).slice(0, 10) : 'Chưa xong'}` },
            { label: 'Tỷ lệ nhận / Kho tạm', value: `Tại điểm ${del.siteReceivedPercent}% · Kho tạm ${del.offsiteStoredPercent}%` },
            { label: 'CP vận chuyển + Phát sinh', value: `${formatVnd(del.shippingCost)} + ${formatVnd(del.totalDeliveryCost - del.shippingCost)}${extraSummary}` },
            { label: 'Tổng CP giao nhận', value: formatVnd(del.totalDeliveryCost), highlight: true }
          ],
          badges: [
            del.deliveryDestinationType ? (DEST_LABELS[del.deliveryDestinationType] || del.deliveryDestinationType) : '',
            del.forwardCarrierName ? `Chuyển tiếp: ${del.forwardCarrierName} (${del.forwardCarrierPhone || '—'})` : ''
          ].filter(Boolean),
          notes: [
            del.offsiteWarehouseNote ? `Kho tạm: ${del.offsiteWarehouseNote}` : '',
            del.incidentNote ? `Ghi chú phát sinh: ${del.incidentNote}` : '',
            del.forwardNote ? `Ghi chú chuyển tiếp: ${del.forwardNote}` : ''
          ].filter(Boolean),
          files: del.files,
          items: del.items.map((it) => ({
            name: it.productName || it.productId || it.allocationId || 'Hạng mục',
            sub: it.offsiteWarehouseNote || '',
            cols: [
              `${Number(it.totalDeliveredQty ?? it.qty ?? 0)} SP`,
              `${Number(it.siteReceivedQty ?? it.totalDeliveredQty ?? 0)} SP`,
              `${Number(it.offsiteStoredQty || 0)} SP`
            ]
          })),
          itemHeaders: ['Hạng mục', 'Tổng giao', 'Tại điểm', 'Kho tạm']
        };
      }
    }
    if (selectedRef.kind === 'construction') {
      const allCons = [...deliveryNodes.flatMap((d) => d.constructions), ...directConstructions];
      const con = allCons.find((c) => c.id === selectedRef.id);
      if (con) {
        const badge = CON_STATUS[con.status] || CON_STATUS.dang_nhan_lam;
        const workerText = con.usesExternalWorkers && con.externalWorkers.length > 0
          ? con.externalWorkers.map((w) => `${w.fullName} (${w.phone})`).join(', ')
          : con.installerName;
        const allowanceText = con.allowanceExtraCosts.length > 0
          ? ` (${con.allowanceExtraCosts.map((c) => `${c.name}: ${formatVnd(c.amount || 0)}`).join(', ')})`
          : '';
        return {
          kind: 'construction',
          stepNum: 4,
          stepLabel: 'Bước 3/4 · Thi công lắp đặt',
          targetId: con.id,
          code: con.code,
          title: con.title,
          statusLabel: badge.label,
          statusCls: badge.cls,
          fields: [
            { label: 'Điểm thi công', value: con.locationName },
            { label: 'Giám sát phụ trách', value: con.assigneeName },
            { label: 'Đội thi công / Thợ', value: workerText },
            { label: 'Hẹn bàn giao / Hoàn thành', value: `${con.promisedHandoverAt ? String(con.promisedHandoverAt).slice(0, 10) : '—'} / ${con.completedAt ? String(con.completedAt).slice(0, 10) : 'Chưa xong'}` },
            { label: 'Xác nhận bàn giao', value: con.handoverConfirmed ? 'Đã xác nhận bàn giao' : 'Chưa xác nhận' },
            { label: 'CP thuê thợ + Phụ cấp', value: `${formatVnd(con.laborCost)} + ${formatVnd(con.totalConstructionCost - con.laborCost)}${allowanceText}` },
            { label: 'Tổng CP thi công', value: formatVnd(con.totalConstructionCost), highlight: true }
          ],
          badges: con.usesExternalWorkers ? ['Nhân công thuê ngoài (NCTM)'] : ['Đội nội bộ / Đối tác'],
          notes: [
            con.issueReason ? `Lý do vướng mắc: ${con.issueReason}` : '',
            con.note ? `Ghi chú thi công: ${con.note}` : ''
          ].filter(Boolean),
          files: con.files,
          items: con.items.map((it) => ({
            name: it.productName || it.productId || it.allocationId || 'Hạng mục',
            sub: '',
            cols: [
              `${Number(it.completedQty ?? 0)} / ${Number(it.qty || 0)} SP`
            ]
          })),
          itemHeaders: ['Hạng mục', 'Tiến độ hoàn thành']
        };
      }
    }
    return {
      kind: 'acceptance',
      stepNum: 5,
      stepLabel: 'Bước 4/5 · Bàn giao Nghiệm thu',
      targetId: null,
      code: 'NGHIỆM THU',
      title: 'Hồ sơ Bàn giao Nghiệm thu Dự án',
      statusLabel: accNode.label,
      statusCls: accBadge.cls,
      fields: [
        { label: 'Phụ trách nghiệm thu', value: accNode.assigneeName || '—' },
        { label: 'Điều kiện chuỗi đơn', value: accNode.readyForAcceptance ? 'Chuỗi đơn hàng đã sẵn sàng nghiệm thu' : 'Chờ hoàn tất các chặng trước' },
        { label: 'Ngày hoàn tất', value: accNode.completedAt ? String(accNode.completedAt).slice(0, 10) : 'Chưa hoàn tất' },
        { label: 'Số hồ sơ đính kèm', value: `${accNode.documentCount} tệp` }
      ],
      badges: [],
      notes: accNode.stakeholderNotes ? [`Ghi chú các bên: ${accNode.stakeholderNotes}`] : [],
      files: accNode.documents || [],
      items: [],
      itemHeaders: []
    };
  })();

  // Build Tier 2 branches (Deliveries + Direct Constructions wrapper if any)
  const topBranches = [
    ...deliveryNodes.map((del) => ({ type: 'delivery', del })),
    ...(directConstructions.length > 0 ? [{ type: 'direct', constructions: directConstructions }] : [])
  ];

  const renderConstructionCard = (con) => {
    const conBadge = CON_STATUS[con.status] || CON_STATUS.dang_nhan_lam;
    const isSelected = selectedRef?.kind === 'construction' && selectedRef?.id === con.id;
    return (
      <div key={con.id} className="flex flex-col items-center">
        {/* Vertical connector from parent */}
        <div className="w-0.5 h-4 bg-indigo-300" />
        <button
          type="button"
          onClick={() => setSelectedRef({ kind: 'construction', id: con.id })}
          className={`w-52 text-left rounded-xl border p-2.5 transition cursor-pointer shadow-xs ${
            isSelected
              ? 'border-indigo-600 ring-2 ring-indigo-200 bg-indigo-50/70'
              : 'border-indigo-200 bg-white hover:border-indigo-400'
          }`}
        >
          <div className="flex items-center justify-between gap-1 mb-1">
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-mono text-[10px] font-bold">
              <Wrench className="w-2.5 h-2.5" />
              {con.code}
            </span>
            <span className={`px-1.5 py-0.5 rounded-full border text-[10px] font-semibold ${conBadge.cls}`}>
              {conBadge.label}
            </span>
          </div>
          <div className="text-xs font-bold text-slate-900 line-clamp-2">{con.title}</div>
          <div className="text-[10px] text-slate-500 mt-1 truncate">{con.locationName}</div>
        </button>

        {/* Connector down to Acceptance */}
        <div className="w-0.5 h-4 bg-emerald-300" />
        <button
          type="button"
          onClick={() => setSelectedRef({ kind: 'acceptance', id: 'acc' })}
          className={`px-2.5 py-1 rounded-full border text-[10px] font-semibold cursor-pointer transition ${
            selectedRef?.kind === 'acceptance'
              ? 'border-emerald-600 ring-2 ring-emerald-200 bg-emerald-100 text-emerald-900'
              : `${accBadge.cls} hover:border-emerald-400`
          }`}
        >
          Nghiệm thu: {accNode.label}
        </button>
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Sơ đồ cây đơn hàng ${procurement.code}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-4 overflow-y-auto"
    >
      <div className="w-full max-w-6xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
              <GitFork className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 truncate">
                Sơ đồ cây đơn hàng: {procurement.code} — {procurement.title}
              </h3>
              <p className="text-[11px] text-slate-500">
                Bấm vào từng nút trên cây để xem chi tiết sản phẩm và bấm <strong>Đi đến vị trí</strong> để nhảy thẳng tới đơn đó.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng sơ đồ"
            className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary Strip */}
        <div className="px-5 py-2 bg-white border-b border-slate-100 flex flex-wrap items-center gap-2 text-[11px]">
          <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 font-semibold">
            1. Nhập mua: {procBadge.label}
          </span>
          <ArrowRight className="w-3 h-3 text-slate-400" />
          <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200 font-semibold">
            2. Giao nhận: {summary.deliveredCount}/{summary.deliveryCount} đợt
          </span>
          <ArrowRight className="w-3 h-3 text-slate-400" />
          <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-semibold">
            3. Thi công: {procurement.requiresInstallation ? `${summary.constructionDoneCount}/${summary.constructionCount} phiếu xong` : 'Không yêu cầu LĐ'}
          </span>
          <ArrowRight className="w-3 h-3 text-slate-400" />
          <span className={`px-2 py-0.5 rounded border font-semibold ${accBadge.cls}`}>
            4. Nghiệm thu: {accNode.label}
          </span>
        </div>

        {/* Top-Down Visual Tree Canvas */}
        <div className="p-5 overflow-auto bg-slate-50/70 border-b border-slate-200 flex-1 min-h-[260px]">
          <div className="min-w-max flex flex-col items-center">
            {/* LEVEL 1: Root Procurement Node */}
            <button
              type="button"
              onClick={() => setSelectedRef({ kind: 'procurement', id: procurement.id })}
              className={`w-72 text-left rounded-xl border-2 p-3 transition cursor-pointer shadow-sm ${
                selectedRef?.kind === 'procurement'
                  ? 'border-blue-600 ring-2 ring-blue-200 bg-blue-50/80'
                  : 'border-blue-300 bg-white hover:border-blue-500'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 mb-1">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[10px] font-bold">
                  <ShoppingCart className="w-3 h-3" />
                  {procurement.code}
                </span>
                <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${procBadge.cls}`}>
                  {procBadge.label}
                </span>
              </div>
              <div className="text-xs font-bold text-slate-900 line-clamp-2">{procurement.title}</div>
              <div className="text-[11px] text-slate-500 mt-1">
                {procurement.itemCount} mặt hàng • {formatVnd(procurement.totalAmount)}
              </div>
            </button>

            {/* Stem down from Level 1 */}
            <div className="w-0.5 h-5 bg-blue-400" />

            {/* LEVEL 2: Branches */}
            {topBranches.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-3 text-xs text-slate-500 flex items-center gap-3">
                <span>Chưa có đợt giao nhận nào từ đơn này.</span>
                {onJumpToStep && (
                  <button
                    type="button"
                    onClick={() => handleJump(2, null)}
                    className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    Tạo đợt giao nhận →
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-start justify-center">
                {topBranches.map((branch, bIdx) => {
                  const isFirst = bIdx === 0;
                  const isLast = bIdx === topBranches.length - 1;
                  const isSingle = topBranches.length === 1;

                  return (
                    <div key={branch.type === 'delivery' ? branch.del.id : 'direct-cons'} className="flex flex-col items-center px-2.5">
                      {/* Horizontal branch bar + vertical drop */}
                      <div className="relative w-full flex justify-center h-4">
                        {!isSingle && (
                          <div
                            className={`absolute top-0 h-0.5 bg-blue-300 ${
                              isFirst ? 'left-1/2 right-0' : (isLast ? 'left-0 right-1/2' : 'left-0 right-0')
                            }`}
                          />
                        )}
                        <div className="w-0.5 h-4 bg-blue-300" />
                      </div>

                      {branch.type === 'delivery' ? (() => {
                        const del = branch.del;
                        const delBadge = DEL_STATUS[del.status] || DEL_STATUS.scheduled;
                        const isSelected = selectedRef?.kind === 'delivery' && selectedRef?.id === del.id;
                        return (
                          <div className="flex flex-col items-center">
                            <button
                              type="button"
                              onClick={() => setSelectedRef({ kind: 'delivery', id: del.id })}
                              className={`w-60 text-left rounded-xl border p-2.5 transition cursor-pointer shadow-xs ${
                                isSelected
                                  ? 'border-sky-600 ring-2 ring-sky-200 bg-sky-50/80'
                                  : 'border-sky-200 bg-white hover:border-sky-400'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1 mb-1">
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200 font-mono text-[10px] font-bold">
                                  <Truck className="w-2.5 h-2.5" />
                                  {del.code}
                                </span>
                                <span className={`px-1.5 py-0.5 rounded-full border text-[10px] font-semibold ${delBadge.cls}`}>
                                  {delBadge.label}
                                </span>
                              </div>
                              <div className="text-xs font-bold text-slate-900 line-clamp-2">{del.title}</div>
                              <div className="text-[10px] text-slate-500 mt-1 truncate">
                                {del.locationName} • {del.itemCount} hạng mục
                              </div>
                            </button>

                            {/* Stem down to Level 3 (Constructions) */}
                            <div className="w-0.5 h-4 bg-sky-300" />

                            {!procurement.requiresInstallation ? (
                              <div className="flex flex-col items-center">
                                <button
                                  type="button"
                                  onClick={() => setSelectedRef({ kind: 'acceptance', id: 'acc' })}
                                  className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-semibold cursor-pointer inline-flex items-center gap-1"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  Không LĐ → Nghiệm thu
                                </button>
                              </div>
                            ) : del.constructions.length === 0 ? (
                              <div className="px-3 py-1.5 rounded-lg border border-dashed border-slate-300 bg-white text-[10px] text-slate-500">
                                Chưa có phiếu lắp đặt
                              </div>
                            ) : (
                              <div className="flex items-start justify-center">
                                {del.constructions.map((con, cIdx) => {
                                  const cFirst = cIdx === 0;
                                  const cLast = cIdx === del.constructions.length - 1;
                                  const cSingle = del.constructions.length === 1;
                                  return (
                                    <div key={con.id} className="flex flex-col items-center px-1.5">
                                      <div className="relative w-full flex justify-center h-3">
                                        {!cSingle && (
                                          <div
                                            className={`absolute top-0 h-0.5 bg-indigo-300 ${
                                              cFirst ? 'left-1/2 right-0' : (cLast ? 'left-0 right-1/2' : 'left-0 right-0')
                                            }`}
                                          />
                                        )}
                                      </div>
                                      {renderConstructionCard(con)}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })() : (
                        <div className="flex items-start justify-center">
                          {branch.constructions.map((con) => (
                            <div key={con.id} className="px-1.5">
                              {renderConstructionCard(con)}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Selected Node Detail Inspector + Jump to Step/Item */}
        <div
          data-testid="tree-node-detail"
          className="px-5 py-3.5 bg-white text-xs max-h-[38vh] overflow-y-auto space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="text-[11px] font-bold uppercase tracking-wide text-indigo-700">
                {selectedDetail.stepLabel}
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[11px] font-bold">
                {selectedDetail.code}
              </span>
              <span className="text-sm font-bold text-slate-900 truncate">{selectedDetail.title}</span>
              <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${selectedDetail.statusCls}`}>
                {selectedDetail.statusLabel}
              </span>
            </div>

            {onJumpToStep && (
              <button
                type="button"
                onClick={() => handleJump(selectedDetail.stepNum, selectedDetail.targetId)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer shrink-0"
              >
                Đi đến vị trí
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {selectedDetail.fields.map((f, idx) => (
              <div key={idx} className="rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5">
                <div className="text-[10px] font-semibold text-slate-500">{f.label}</div>
                <div className={`text-[11px] mt-0.5 break-words ${f.highlight ? 'font-bold text-blue-700' : 'font-medium text-slate-900'}`}>
                  {f.value || '—'}
                </div>
              </div>
            ))}
          </div>

          {selectedDetail.badges.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {selectedDetail.badges.map((b, i) => (
                <span key={i} className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-medium">
                  {b}
                </span>
              ))}
            </div>
          )}

          {selectedDetail.notes.length > 0 && (
            <div className="space-y-1">
              {selectedDetail.notes.map((n, i) => (
                <div key={i} className="text-[11px] text-slate-700 bg-amber-50/60 border border-amber-200 rounded px-2.5 py-1">
                  {n}
                </div>
              ))}
            </div>
          )}

          {selectedDetail.items.length > 0 && (
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    {selectedDetail.itemHeaders.map((h, i) => (
                      <th key={i} className={`py-1.5 px-2.5 font-semibold ${i > 0 ? 'text-right' : ''}`}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedDetail.items.map((it, idx) => (
                    <tr key={idx}>
                      <td className="py-1.5 px-2.5">
                        <div className="font-medium text-slate-900">{it.name}</div>
                        {it.sub && <div className="text-[10px] text-slate-400">{it.sub}</div>}
                      </td>
                      {it.cols.map((c, ci) => (
                        <td key={ci} className="py-1.5 px-2.5 text-right tabular-nums font-medium text-slate-700">{c}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {selectedDetail.files.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-600 inline-flex items-center gap-1">
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                Tệp đính kèm ({selectedDetail.files.length}):
              </span>
              {selectedDetail.files.map((f, idx) => (
                <button
                  key={f.id || idx}
                  type="button"
                  onClick={() => openFileViewer && openFileViewer(f)}
                  className="px-2 py-0.5 rounded bg-white border border-slate-200 hover:border-blue-300 text-[11px] text-blue-700 font-medium cursor-pointer"
                >
                  📎 {f.fileName || f.title || `Tệp #${idx + 1}`}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

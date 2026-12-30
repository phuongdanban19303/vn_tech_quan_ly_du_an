import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileText,
  GitFork,
  MapPin,
  Package,
  Phone,
  Search,
  ShoppingCart,
  Truck,
  User,
  Warehouse,
  Wrench,
  X
} from 'lucide-react';
import {
  ORDER_TRACKING_STAGE_FILTERS,
  buildProjectOrderTrackingReport
} from '../domain/order-tracking.js';
import { formatDateDdMmYyyy } from '../utils/dateTimeDefaults.js';
import { DEFAULT_PAGE_SIZE, paginateItems } from '../utils/pagination.js';
import PaginationBar from '../components/Common/PaginationBar.jsx';
import AttachmentChip from '../components/Common/AttachmentChip.jsx';
import { useFileViewer } from '../contexts/FileViewerContext.jsx';

const STATION_TONE_STYLES = Object.freeze({
  indigo: {
    card: 'border-indigo-200 bg-indigo-50/50 hover:border-indigo-400',
    activeRing: 'ring-2 ring-indigo-500 border-indigo-500',
    badge: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    dot: 'bg-indigo-600'
  },
  amber: {
    card: 'border-amber-300 bg-amber-50/70 hover:border-amber-500',
    activeRing: 'ring-2 ring-amber-500 border-amber-500',
    badge: 'bg-amber-100 text-amber-900 border-amber-300',
    dot: 'bg-amber-500'
  },
  blue: {
    card: 'border-blue-200 bg-blue-50/50 hover:border-blue-400',
    activeRing: 'ring-2 ring-blue-500 border-blue-500',
    badge: 'bg-blue-100 text-blue-800 border-blue-200',
    dot: 'bg-blue-600'
  },
  emerald: {
    card: 'border-emerald-200 bg-emerald-50/50 hover:border-emerald-400',
    activeRing: 'ring-2 ring-emerald-500 border-emerald-500',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    dot: 'bg-emerald-600'
  },
  rose: {
    card: 'border-rose-200 bg-rose-50/60 hover:border-rose-400',
    activeRing: 'ring-2 ring-rose-500 border-rose-500',
    badge: 'bg-rose-100 text-rose-800 border-rose-200',
    dot: 'bg-rose-600'
  },
  slate: {
    card: 'border-slate-200 bg-slate-50/70 hover:border-slate-400',
    activeRing: 'ring-2 ring-slate-500 border-slate-500',
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-400'
  }
});

const STATION_KIND_ICONS = Object.freeze({
  procurement: ShoppingCart,
  hub: Warehouse,
  temp_hub: Warehouse,
  forward: Truck,
  site: MapPin,
  installation: Wrench,
  supplier: Building2
});

function formatDisplayDate(rawDate) {
  if (!rawDate) return '—';
  return formatDateDdMmYyyy(rawDate) || String(rawDate);
}

export default function OrderTrackingPage({
  project,
  procurements = [],
  deliveries = [],
  constructions = [],
  locations = [],
  partners = [],
  users = [],
  products = [],
  allocations = [],
  searchQuery = '',
  onJumpToFulfillmentStep = null
}) {
  const { openFileViewer } = useFileViewer();
  const [viewMode, setViewMode] = useState('orders'); // 'orders' | 'hubs'
  const [stageFilter, setStageFilter] = useState(ORDER_TRACKING_STAGE_FILTERS.ALL);
  const [localSearch, setLocalSearch] = useState('');
  const [managerFilter, setManagerFilter] = useState('ALL');
  const [expandedOrderIds, setExpandedOrderIds] = useState(() => new Set());
  const [selectedStationsByOrder, setSelectedStationsByOrder] = useState({});
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  const report = useMemo(
    () =>
      buildProjectOrderTrackingReport({
        procurements,
        deliveries,
        constructions,
        locations,
        partners,
        users,
        products,
        allocations
      }),
    [procurements, deliveries, constructions, locations, partners, users, products, allocations]
  );

  const activeUsers = useMemo(
    () => (Array.isArray(users) ? users.filter((u) => u && u.active !== false) : []),
    [users]
  );

  const combinedSearch = `${searchQuery || ''} ${localSearch || ''}`.trim().toLowerCase();

  const filteredOrders = useMemo(() => {
    return report.orders.filter((order) => {
      if (stageFilter !== ORDER_TRACKING_STAGE_FILTERS.ALL && !order.stageFlags[stageFilter]) {
        return false;
      }
      if (managerFilter !== 'ALL' && !order.managerIds.includes(managerFilter)) {
        return false;
      }
      if (combinedSearch && !order.searchHaystack.includes(combinedSearch)) {
        return false;
      }
      return true;
    });
  }, [report.orders, stageFilter, managerFilter, combinedSearch]);

  const filteredHubGroups = useMemo(() => {
    if (!combinedSearch) return report.hubGroups;
    return report.hubGroups
      .map((group) => {
        const groupMatch = `${group.hubName} ${group.hubTypeLabel}`.toLowerCase().includes(combinedSearch);
        if (groupMatch) return group;
        const matchedEntries = group.entries.filter((entry) => {
          const text = [
            entry.orderCode,
            entry.orderTitle,
            entry.deliveryCode,
            entry.receiverName,
            entry.targetSiteName,
            ...entry.items.map((it) => `${it.sku} ${it.productName}`)
          ]
            .join(' ')
            .toLowerCase();
          return text.includes(combinedSearch);
        });
        if (matchedEntries.length === 0) return null;
        return {
          ...group,
          entries: matchedEntries
        };
      })
      .filter(Boolean);
  }, [report.hubGroups, combinedSearch]);

  useEffect(() => {
    setPage(1);
  }, [stageFilter, managerFilter, combinedSearch, viewMode]);

  const paginatedOrders = useMemo(
    () => paginateItems(filteredOrders, page, pageSize),
    [filteredOrders, page, pageSize]
  );

  const hasAnyExpandedOrder = useMemo(
    () => paginatedOrders.pageItems.some((order) => expandedOrderIds.has(order.id)),
    [paginatedOrders.pageItems, expandedOrderIds]
  );

  const toggleExpandOrder = (orderId) => {
    setExpandedOrderIds((prev) => {
      const next = new Set(prev);
      if (next.has(orderId)) {
        next.delete(orderId);
      } else {
        next.add(orderId);
      }
      return next;
    });
  };

  const handleSelectStation = (orderId, station) => {
    setSelectedStationsByOrder((prev) => {
      const current = prev[orderId];
      if (current && current.id === station.id) {
        const copy = { ...prev };
        delete copy[orderId];
        return copy;
      }
      return { ...prev, [orderId]: station };
    });
  };

  const kpiCards = [
    {
      id: ORDER_TRACKING_STAGE_FILTERS.ALL,
      label: 'Tất cả đơn nhập mua',
      orderCount: report.summary.totalOrders,
      qtyCount: report.summary.totalOrderedQty,
      activeCls: 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-100',
      badgeCls: 'text-slate-900'
    },
    {
      id: ORDER_TRACKING_STAGE_FILTERS.AT_SUPPLIER,
      label: 'Chờ NCC giao về',
      orderCount: report.summary.atSupplierOrders,
      qtyCount: report.summary.totalAtSupplierQty,
      activeCls: 'border-slate-600 bg-slate-100/80 ring-2 ring-slate-200',
      badgeCls: 'text-slate-800'
    },
    {
      id: ORDER_TRACKING_STAGE_FILTERS.AT_HUB,
      label: 'Đang lưu Kho / Tập kết',
      orderCount: report.summary.atHubOrders,
      qtyCount: report.summary.totalAtHubQty,
      activeCls: 'border-amber-500 bg-amber-50 ring-2 ring-amber-100',
      badgeCls: 'text-amber-700'
    },
    {
      id: ORDER_TRACKING_STAGE_FILTERS.IN_TRANSIT,
      label: 'Đang vận chuyển',
      orderCount: report.summary.inTransitOrders,
      qtyCount: report.summary.totalInTransitQty,
      activeCls: 'border-blue-500 bg-blue-50 ring-2 ring-blue-100',
      badgeCls: 'text-blue-700'
    },
    {
      id: ORDER_TRACKING_STAGE_FILTERS.AT_SITE,
      label: 'Đã tới Điểm LĐ / Hoàn tất',
      orderCount: report.summary.atSiteOrders,
      qtyCount: report.summary.totalAtSiteQty,
      activeCls: 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-100',
      badgeCls: 'text-emerald-700'
    }
  ];

  const renderStationCard = (orderId, station) => {
    const toneStyle = STATION_TONE_STYLES[station.tone] || STATION_TONE_STYLES.slate;
    const Icon = STATION_KIND_ICONS[station.kind] || Package;
    const isSelected = selectedStationsByOrder[orderId]?.id === station.id;

    return (
      <button
        key={station.id}
        type="button"
        aria-label={station.ariaLabel || `Xem trạm ${station.title} ${station.code}`}
        onClick={() => handleSelectStation(orderId, station)}
        className={`w-60 shrink-0 text-left rounded-xl border p-2.5 transition-all cursor-pointer shadow-2xs ${toneStyle.card} ${
          isSelected ? toneStyle.activeRing : ''
        }`}
      >
        <div className="flex items-center justify-between gap-1.5 mb-1">
          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-slate-600 truncate">
            <Icon className="w-3.5 h-3.5 shrink-0 text-slate-700" />
            <span className="truncate">{station.title}</span>
          </span>
          <span className={`px-1.5 py-0.5 rounded-full border text-[10px] font-semibold shrink-0 ${toneStyle.badge}`}>
            {station.qty.toLocaleString('vi-VN')} SP
          </span>
        </div>

        <div className="text-xs font-bold text-slate-900 line-clamp-2 leading-snug mb-1" title={station.locationName}>
          {station.locationName}
        </div>

        <div className="flex items-center gap-1.5 mb-1.5">
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${toneStyle.dot}`} />
          <span className="text-[11px] font-semibold text-slate-700 truncate">{station.statusLabel}</span>
        </div>

        <div className="pt-1.5 border-t border-slate-200/70 space-y-0.5 text-[11px] text-slate-600">
          <div className="flex items-center justify-between gap-1">
            <span className="inline-flex items-center gap-1 truncate">
              <User className="w-3 h-3 text-slate-400 shrink-0" />
              <strong className="text-slate-800 truncate">{station.managerName}</strong>
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] text-slate-500 shrink-0 tabular-nums">
              <Calendar className="w-3 h-3 text-slate-400" />
              {formatDisplayDate(station.dateLabel)}
            </span>
          </div>
          {station.subLabel && (
            <div className="text-[10px] text-slate-500 truncate" title={station.subLabel}>
              {station.subLabel}
            </div>
          )}
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-3">
      {/* Header & View Switcher */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div>
            <div className="flex items-center gap-2">
              <GitFork className="w-4 h-4 text-blue-600" />
              <h1 className="text-sm sm:text-base font-bold text-slate-900">
                Sơ đồ Hành trình Đơn hàng &amp; Tồn Kho Tập kết
              </h1>
              {project?.code && (
                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[11px] font-semibold">
                  {project.code}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Theo dõi trực quan từng đơn nhập mua đang ở Nhà cung cấp, đang gửi tại Kho / Điểm tập kết hay đã tới Điểm lắp đặt, ai phụ trách và giao nhận ngày nào.
            </p>
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 self-start lg:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('orders')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                viewMode === 'orders'
                  ? 'bg-white text-blue-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GitFork className="w-3.5 h-3.5" />
              Sơ đồ theo Đơn hàng ({report.summary.totalOrders})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('hubs')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                viewMode === 'hubs'
                  ? 'bg-white text-amber-800 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Warehouse className="w-3.5 h-3.5" />
              Tồn theo Kho &amp; Điểm tập kết ({report.summary.totalAtHubQty.toLocaleString('vi-VN')} SP)
            </button>
          </div>
        </div>

        {/* 5 Clickable Physical Location KPI Filter Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {kpiCards.map((card) => {
            const isActive = viewMode === 'orders' && stageFilter === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => {
                  setViewMode('orders');
                  setStageFilter(card.id);
                }}
                className={`text-left rounded-xl border px-3 py-2 transition cursor-pointer ${
                  isActive
                    ? card.activeCls
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                }`}
              >
                <div className="text-[11px] font-semibold text-slate-600 truncate">{card.label}</div>
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <span className={`text-base font-extrabold tabular-nums ${card.badgeCls}`}>
                    {card.orderCount} đơn
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                    {card.qtyCount.toLocaleString('vi-VN')} SP
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Search & Manager Filter Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-1">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Tìm mã đơn (NM-...), tên thiết bị, tên Kho tập kết, tên Trường, người phụ trách..."
              className="w-full pl-8 pr-8 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
            />
            {localSearch && (
              <button
                type="button"
                onClick={() => setLocalSearch('')}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {viewMode === 'orders' && (
            <div className="flex items-center gap-2 shrink-0">
              <select
                aria-label="Lọc theo nhân sự phụ trách"
                value={managerFilter}
                onChange={(e) => setManagerFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
              >
                <option value="ALL">Tất cả người phụ trách</option>
                {activeUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    Phụ trách: {u.fullName}
                  </option>
                ))}
              </select>

              {expandedOrderIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => setExpandedOrderIds(new Set())}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  Thu gọn tất cả
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* VIEW MODE 1: VISUAL ORDER JOURNEY CARDS */}
      {viewMode === 'orders' && (
        <div className="space-y-2.5">
          {paginatedOrders.pageItems.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-1.5">
              <div className="text-sm font-bold text-slate-800">Không có đơn hàng nào khớp bộ lọc hiện tại</div>
              <p className="text-xs text-slate-500">
                Thử chọn thẻ &ldquo;Tất cả đơn nhập mua&rdquo; hoặc xóa từ khóa tìm kiếm để xem toàn bộ hành trình đơn hàng.
              </p>
            </div>
          ) : (
            paginatedOrders.pageItems.map((order) => {
              const isExpanded = expandedOrderIds.has(order.id);
              const isDimmed = hasAnyExpandedOrder && !isExpanded;
              const selectedStation = selectedStationsByOrder[order.id] || null;
              const q = order.quantities;

              return (
                <div
                  key={order.id}
                  className={`bg-white rounded-xl transition-all duration-150 ${
                    isExpanded
                      ? 'border border-blue-300 ring-2 ring-blue-100/80 shadow-sm'
                      : isDimmed
                        ? 'border border-slate-200 opacity-30 hover:opacity-100'
                        : 'border border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {/* Outer Compact Summary Header */}
                  <div className="px-3.5 py-2.5 space-y-2">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          aria-label={`Mở sơ đồ hành trình ${order.code}`}
                          onClick={() => toggleExpandOrder(order.id)}
                          className="inline-flex items-center gap-1.5 text-left hover:text-blue-700 cursor-pointer min-w-0"
                        >
                          {isExpanded ? (
                            <ChevronDown className="w-4 h-4 text-blue-600 shrink-0" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-mono text-[11px] font-bold shrink-0">
                            {order.code}
                          </span>
                          <span className="font-bold text-slate-900 text-xs sm:text-sm truncate">
                            {order.title}
                          </span>
                        </button>

                        <span className="px-2 py-0.5 rounded-full border border-indigo-200 bg-indigo-50 text-indigo-700 text-[10px] font-semibold">
                          {order.waveCount > 0 ? `${order.waveCount} đợt giao nhận` : 'Chưa lập phiếu nhận'}
                        </span>
                      </div>

                      {/* Location Distribution Pills */}
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {q.atHubQty > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-amber-300 bg-amber-50 text-amber-900 text-[11px] font-semibold">
                            <Warehouse className="w-3 h-3 text-amber-600" />
                            Lưu kho: {q.atHubQty.toLocaleString('vi-VN')} SP
                          </span>
                        )}
                        {q.inTransitQty > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-blue-200 bg-blue-50 text-blue-800 text-[11px] font-semibold">
                            <Truck className="w-3 h-3 text-blue-600" />
                            Đang chuyển: {q.inTransitQty.toLocaleString('vi-VN')} SP
                          </span>
                        )}
                        {q.atSiteQty > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-emerald-200 bg-emerald-50 text-emerald-800 text-[11px] font-semibold">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            Tới điểm LĐ: {q.atSiteQty.toLocaleString('vi-VN')}/{q.orderedQty.toLocaleString('vi-VN')} SP
                          </span>
                        )}
                        {q.atSupplierQty > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-slate-200 bg-slate-100 text-slate-700 text-[11px] font-semibold">
                            Chờ NCC: {q.atSupplierQty.toLocaleString('vi-VN')} SP
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Row 2: Buyer, Supplier, Dates & Stacked Progress Bar */}
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 pl-5 text-xs text-slate-600">
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                        <span>
                          NCC: <strong className="text-slate-800">{order.supplierName}</strong>
                        </span>
                        <span>
                          Người mua: <strong className="text-slate-800">{order.buyerName}</strong>
                        </span>
                        <span>
                          Ngày đặt: <strong className="text-slate-800">{formatDisplayDate(order.orderedAt)}</strong>
                        </span>
                        {order.expectedReadyAt && (
                          <span>
                            Hẹn giao: <strong className="text-slate-800">{formatDisplayDate(order.expectedReadyAt)}</strong>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0 min-w-44">
                        <div
                          className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden flex"
                          title={`Tới điểm LĐ: ${q.atSiteQty} SP | Lưu kho: ${q.atHubQty} SP | Đang chuyển: ${q.inTransitQty} SP | Chờ NCC: ${q.atSupplierQty} SP`}
                        >
                          {q.atSitePct > 0 && (
                            <div className="bg-emerald-500 h-full" style={{ width: `${q.atSitePct}%` }} />
                          )}
                          {q.inTransitPct > 0 && (
                            <div className="bg-blue-500 h-full" style={{ width: `${q.inTransitPct}%` }} />
                          )}
                          {q.atHubPct > 0 && (
                            <div className="bg-amber-400 h-full" style={{ width: `${q.atHubPct}%` }} />
                          )}
                        </div>
                        <span className="text-[11px] font-bold text-slate-700 tabular-nums">
                          {q.orderedQty.toLocaleString('vi-VN')} SP
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Expanded Left-to-Right Visual Branching Journey Map */}
                  {isExpanded && (
                    <div className="border-t border-slate-100 bg-slate-50/40 px-3.5 py-3.5 space-y-3 rounded-b-xl">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span>
                          Bấm vào bất kỳ <strong>Trạm</strong> nào trên sơ đồ để xem danh sách thiết bị, số điện thoại liên hệ, biên bản và nhảy tới bước xử lý.
                        </span>
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="inline-flex items-center gap-1">
                            <span className="w-2 h-2 rounded-full bg-amber-500" /> Đang lưu Kho / Tập kết
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span className="w-2 h-2 rounded-full bg-blue-600" /> Đang vận chuyển
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span className="w-2 h-2 rounded-full bg-emerald-600" /> Đã tới Điểm LĐ / Xong
                          </span>
                        </div>
                      </div>

                      {/* Horizontal Scrollable Branching Tree */}
                      <div className="overflow-x-auto pb-1">
                        <div className="inline-flex items-start gap-0 min-w-full py-1">
                          {/* Root Station: Step 1 Procurement */}
                          <div className="flex items-center">
                            {renderStationCard(order.id, order.rootStation)}
                            <div className="w-6 h-0.5 bg-slate-300 shrink-0" />
                          </div>

                          {/* Branching Spine & Parallel Delivery / Supplier Branches */}
                          <div className="relative flex flex-col gap-3">
                            {order.branches.map((branch, branchIdx) => {
                              const isFirst = branchIdx === 0;
                              const isLast = branchIdx === order.branches.length - 1;
                              const hasMultiple = order.branches.length > 1;

                              return (
                                <div key={branch.id} className="relative flex items-center">
                                  {/* Vertical Spine Connector for Multi-Branch Orders */}
                                  {hasMultiple && (
                                    <div
                                      aria-hidden="true"
                                      className="absolute left-0 w-0.5 bg-slate-300"
                                      style={{
                                        top: isFirst ? '50%' : '-0.75rem',
                                        bottom: isLast ? '50%' : '-0.75rem'
                                      }}
                                    />
                                  )}

                                  {/* Horizontal Branch Arm + Wave Tag */}
                                  <div className="flex items-center">
                                    <div className="w-5 h-0.5 bg-slate-300 shrink-0" />
                                    <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-bold text-slate-700 shadow-2xs shrink-0 mr-2">
                                      {branch.label}
                                    </span>
                                  </div>

                                  {/* Sequential Stations Along This Branch */}
                                  <div className="flex items-center">
                                    {branch.stations.map((station, stIdx) => (
                                      <React.Fragment key={station.id}>
                                        {stIdx > 0 && (
                                          <div className="flex items-center px-1.5 text-slate-400 shrink-0">
                                            <div className="w-4 h-0.5 bg-slate-300" />
                                            <ArrowRight className="w-3.5 h-3.5 -ml-1 text-slate-400" />
                                          </div>
                                        )}
                                        {renderStationCard(order.id, station)}
                                      </React.Fragment>
                                    ))}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* Station Detail Inspector Drawer (opens when user clicks a station card) */}
                      {selectedStation && (
                        <div className="rounded-xl border border-blue-200 bg-white p-3.5 space-y-2.5 shadow-xs">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-100">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 font-mono text-[11px] font-bold">
                                  {selectedStation.code}
                                </span>
                                <span className="text-xs sm:text-sm font-bold text-slate-900">
                                  {selectedStation.title} — {selectedStation.locationName}
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-semibold">
                                  {selectedStation.statusLabel}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 mt-1">
                                <span>
                                  Người quản lý / Phụ trách: <strong className="text-slate-900">{selectedStation.managerName}</strong>
                                </span>
                                <span>
                                  Ngày ghi nhận: <strong className="text-slate-900">{formatDisplayDate(selectedStation.dateLabel)}</strong>
                                </span>
                                {(selectedStation.contactName || selectedStation.contactPhone) && (
                                  <span className="inline-flex items-center gap-1">
                                    <Phone className="w-3 h-3 text-slate-400" />
                                    Liên hệ: <strong className="text-slate-900">{selectedStation.contactName || '—'}</strong>
                                    {selectedStation.contactPhone ? ` (${selectedStation.contactPhone})` : ''}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {onJumpToFulfillmentStep && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onJumpToFulfillmentStep(selectedStation.stepNum, selectedStation.targetId || order.id)
                                  }
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                  Mở xử lý tại Bước {selectedStation.stepNum}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleSelectStation(order.id, selectedStation)}
                                aria-label="Đóng chi tiết trạm"
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Items at this station */}
                          {Array.isArray(selectedStation.items) && selectedStation.items.length > 0 && (
                            <div className="overflow-x-auto">
                              <table className="w-full text-xs border-collapse">
                                <thead>
                                  <tr className="border-b border-slate-200 text-left text-[11px] text-slate-500">
                                    <th className="py-1.5 pr-3 font-semibold">Mã SP</th>
                                    <th className="py-1.5 pr-3 font-semibold">Tên thiết bị / Hàng hóa</th>
                                    <th className="py-1.5 pr-3 font-semibold">ĐVT</th>
                                    <th className="py-1.5 text-right font-semibold">Số lượng tại trạm</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {selectedStation.items.map((it, idx) => (
                                    <tr key={`${it.sku}-${idx}`}>
                                      <td className="py-1.5 pr-3 font-mono text-[11px] text-slate-600">{it.sku}</td>
                                      <td className="py-1.5 pr-3 font-medium text-slate-900">{it.productName}</td>
                                      <td className="py-1.5 pr-3 text-slate-600">{it.unit}</td>
                                      <td className="py-1.5 text-right font-bold text-slate-900 tabular-nums">
                                        {Number(it.qty || 0).toLocaleString('vi-VN')}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}

                          {/* Attached Files / Handover Receipts */}
                          {Array.isArray(selectedStation.files) && selectedStation.files.length > 0 && (
                            <div className="pt-1.5 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 mr-1">
                                <FileText className="w-3.5 h-3.5 text-slate-400" />
                                Chứng từ / Biên bản ({selectedStation.files.length}):
                              </span>
                              {selectedStation.files.map((file, fIdx) => (
                                <AttachmentChip
                                  key={file.id || `${file.fileName}-${fIdx}`}
                                  file={file}
                                  onPreview={() => openFileViewer(file)}
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}

          {filteredOrders.length > 0 && (
            <PaginationBar
              currentPage={paginatedOrders.currentPage}
              pageSize={paginatedOrders.pageSize}
              totalItems={paginatedOrders.totalItems}
              totalPages={paginatedOrders.totalPages}
              startItem={paginatedOrders.startItem}
              endItem={paginatedOrders.endItem}
              itemLabel="đơn hàng"
              onPageChange={setPage}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize);
                setPage(1);
              }}
            />
          )}
        </div>
      )}

      {/* VIEW MODE 2: WAREHOUSE & HUB INVENTORY AGGREGATION */}
      {viewMode === 'hubs' && (
        <div className="space-y-3">
          {filteredHubGroups.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-1.5">
              <Warehouse className="w-7 h-7 text-emerald-500 mx-auto" />
              <div className="text-sm font-bold text-slate-800">
                Hiện không có lô hàng nào đang nằm tồn tại Kho Công ty / Điểm tập kết / Kho tạm
              </div>
              <p className="text-xs text-slate-500">
                Tất cả các đợt hàng về kho đều đã được điều chuyển tới Điểm lắp đặt hoặc chưa nhập kho.
              </p>
            </div>
          ) : (
            filteredHubGroups.map((group, gIdx) => (
              <div
                key={group.hubKey}
                data-testid={`hub-group-card-${gIdx}`}
                className="bg-white border border-amber-200 rounded-xl overflow-hidden shadow-2xs"
              >
                <div className="bg-amber-50/70 border-b border-amber-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Warehouse className="w-4 h-4 text-amber-700 shrink-0" />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-sm font-bold text-slate-900">{group.hubName}</h2>
                        <span className="px-2 py-0.5 rounded-full bg-white border border-amber-200 text-[10px] font-semibold text-amber-800">
                          {group.hubTypeLabel}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 font-bold tabular-nums">
                      Đang lưu kho: {group.totalStoredQty.toLocaleString('vi-VN')} SP · {group.receiptCount} phiếu nhận
                    </span>
                  </div>
                </div>

                <div className="divide-y divide-slate-100">
                  {group.entries.map((entry) => (
                    <div
                      key={`${group.hubKey}-${entry.deliveryId}`}
                      className="px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-mono text-[11px] font-bold">
                            {entry.orderCode}
                          </span>
                          <span className="text-xs font-bold text-slate-900">{entry.orderTitle}</span>
                          <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-mono text-[10px] font-semibold">
                            Phiếu: {entry.deliveryCode}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                          <span>
                            Người nhận nhập kho: <strong className="text-slate-900">{entry.receiverName}</strong>
                          </span>
                          <span>
                            Ngày nhập kho: <strong className="text-slate-900">{formatDisplayDate(entry.receivedDate)}</strong>
                          </span>
                          <span>
                            Điểm LĐ dự kiến: <strong className="text-slate-900">{entry.targetSiteName}</strong>
                          </span>
                        </div>

                        {entry.items.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {entry.items.map((it, idx) => (
                              <span
                                key={`${it.sku}-${idx}`}
                                className="px-2 py-0.5 rounded bg-slate-50 border border-slate-200 text-[11px] text-slate-700"
                              >
                                {it.productName}: <strong>{Number(it.qty || 0).toLocaleString('vi-VN')} {it.unit}</strong>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-bold text-amber-800 tabular-nums">
                          {entry.storedQty.toLocaleString('vi-VN')} SP chờ chuyển
                        </span>
                        {onJumpToFulfillmentStep && (
                          <button
                            type="button"
                            onClick={() => onJumpToFulfillmentStep(2, entry.deliveryId)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            Điều phối ở Bước 2
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

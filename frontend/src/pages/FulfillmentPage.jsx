import React, { useEffect, useState } from 'react';
import { ShoppingCart, Truck, Wrench, FileCheck2 } from 'lucide-react';
import { formatVnd } from '../utils/formatters.js';
import {
  evaluateBatchClassificationGate
} from '../domain/fulfillment-delivery.js';
import { summarizeProjectProcurementByProduct } from '../domain/fulfillment-pull-through.js';
import {
  buildConstructionDemandSummary,
  summarizeStep2DeliveryQuantities,
  summarizeStep4AcceptanceGoods
} from '../domain/fulfillment-construction.js';
import { ACCEPTANCE_APPROVAL_STATUSES } from '../domain/fulfillment-acceptance.js';
import Step1ProcurementPanel from '../components/Fulfillment/Step1ProcurementPanel.jsx';
import Step2DeliveryPanel from '../components/Fulfillment/Step2DeliveryPanel.jsx';
import Step4ConstructionPanel from '../components/Fulfillment/Step4ConstructionPanel.jsx';
import Step5AcceptancePanel from '../components/Fulfillment/Step5AcceptancePanel.jsx';

export default function FulfillmentPage({
  project,
  allocations = [],
  products = [],
  partners,
  locations,
  users,
  procurements,
  deliveries,
  constructions,
  acceptance,
  onCreateProcurement,
  onBulkImportProcurements,
  onUpdateProcurement,
  onAddProcurementFile,
  onDeleteProcurement,
  onCreateDelivery,
  onBulkImportDeliveries,
  onUpdateDelivery,
  onAddDeliveryFile,
  onDeleteDelivery,
  onCreateConstruction,
  onBulkImportConstructions,
  onUpdateConstruction,
  onAddCommitmentFile,
  onDeleteConstruction,
  onUpdateAcceptanceMeta,
  onAddAcceptanceDoc,
  onUploadAcceptanceFile,
  onUpdateAcceptanceDocStatus,
  onCompleteAcceptance,
  onImportBom
}) {
  const [activeStep, setActiveStep] = useState(1);

  useEffect(() => {
    if (project?.__jumpStep >= 1 && project?.__jumpStep <= 5) {
      const mappedStep = project.__jumpStep === 5 ? 4 : project.__jumpStep;
      setActiveStep(mappedStep);
    }
  }, [project?.__jumpStep, project?.__jumpStamp]);

  const batchGate = evaluateBatchClassificationGate(procurements, deliveries, constructions);
  const receivedProcs = procurements.filter((p) => p.status === 'received').length;
  const deliveredBatches = deliveries.filter((d) => d.status === 'delivered').length;
  const doneConstructions = constructions.filter((c) => c.constructionStatus === 'da_xong' && c.handoverConfirmed).length;
  const approvedAccDocs = (acceptance?.documents || []).filter((d) => d.isRequired && d.approvalStatus === 'da_duoc_duyet').length;
  const totalReqAccDocs = (acceptance?.documents || []).filter((d) => d.isRequired).length;

  const totalOrderAmountB1 = procurements.reduce((sum, batch) => {
    const items = Array.isArray(batch?.items) ? batch.items : [];
    if (items.length === 0) return sum + Number(batch?.totalAmount || 0);
    return sum + items.reduce((s, it) => {
      const lineTotal = it.lineTotal !== undefined && it.lineTotal !== null
        ? Number(it.lineTotal)
        : (Number(it.qty || 0) * Number(it.unitPrice || 0));
      return s + lineTotal;
    }, 0);
  }, 0);
  const totalOrderedQtyB1 = procurements.reduce(
    (sum, p) => sum + (Array.isArray(p?.items) ? p.items.reduce((s, it) => s + Math.max(0, Number(it?.qty || 0)), 0) : 0),
    0
  );
  const orderedProductCountB1 = summarizeProjectProcurementByProduct(procurements, products, allocations, users)
    .filter((r) => r.orderedQty > 0).length;

  const step2Stats = activeStep === 2 ? summarizeStep2DeliveryQuantities(procurements, deliveries) : null;
  const step3Demand = activeStep === 3
    ? buildConstructionDemandSummary({ deliveries, procurements, constructions, allocations, products, partners })
    : null;
  const step4Goods = activeStep === 4
    ? summarizeStep4AcceptanceGoods({ procurements, deliveries, constructions, allocations, products })
    : null;
  const step4Docs = acceptance?.documents || [];
  const step4RequiredDocs = step4Docs.filter((d) => d.isRequired);
  const step4ApprovedRequired = step4RequiredDocs.filter(
    (d) => d.approvalStatus === ACCEPTANCE_APPROVAL_STATUSES.DA_DUOC_DUYET
  ).length;
  const step4UnfinishedConstructions = constructions.filter(
    (c) => c.constructionStatus !== 'da_xong' || !c.handoverConfirmed
  ).length;
  const step4TotalStep1Docs = procurements.reduce((s, p) => s + (p.documents?.length || 0), 0);

  const stepsMeta = [
    {
      num: 1,
      title: 'B1. Đơn nhập mua',
      sub: `${receivedProcs}/${procurements.length} đơn nhập`,
      icon: ShoppingCart
    },
    {
      num: 2,
      title: 'B2. Giao nhận',
      sub: `${deliveredBatches}/${deliveries.length} đợt giao`,
      icon: Truck
    },
    {
      num: 3,
      title: 'B3. Thi công (Có LĐ)',
      sub: `${doneConstructions}/${constructions.length} phiếu xong`,
      icon: Wrench
    },
    {
      num: 4,
      title: 'B4. Bàn giao Nghiệm thu',
      sub: `${approvedAccDocs}/${totalReqAccDocs} HS đã duyệt`,
      icon: FileCheck2
    }
  ];

  return (
    <div className="space-y-4">
      {/* Top KPI Strip (Dynamic per active step, above the 4-step stepper) */}
      {activeStep === 1 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-white border border-slate-200 rounded-xl p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Tổng giá trị đặt mua (B1)</div>
            <div className="text-lg font-bold text-blue-700 mt-0.5 tabular-nums">{formatVnd(totalOrderAmountB1)}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Tổng số hàng đã nhập mua</div>
            <div className="text-lg font-bold text-slate-900 mt-0.5 tabular-nums">
              {totalOrderedQtyB1.toLocaleString('vi-VN')} SP · {procurements.length} đơn
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Mặt hàng đã đặt mua</div>
            <div className="text-lg font-bold text-slate-900 mt-0.5 tabular-nums">
              {orderedProductCountB1} mặt hàng
            </div>
          </div>
        </div>
      )}

      {activeStep === 2 && step2Stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white border border-slate-200 rounded-xl p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Tổng số hàng đã nhập mua</div>
            <div className="text-lg font-bold text-slate-900 mt-0.5 tabular-nums">
              {step2Stats.totalPurchasedQty.toLocaleString('vi-VN')} SP · {procurements.length} đơn
            </div>
          </div>
          <div className="bg-white border border-blue-200 rounded-xl p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-blue-600">Đã giao / Tổng mua</div>
            <div className="text-lg font-bold text-blue-700 mt-0.5 tabular-nums">
              {step2Stats.totalReceivedQty.toLocaleString('vi-VN')} / {step2Stats.totalPurchasedQty.toLocaleString('vi-VN')} SP
            </div>
          </div>
          <div className="bg-white border border-emerald-200 rounded-xl p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Đã bàn giao điểm lắp / Đã mua</div>
            <div className="text-lg font-bold text-emerald-700 mt-0.5 tabular-nums">
              {step2Stats.totalAtSiteQty.toLocaleString('vi-VN')} / {step2Stats.totalPurchasedQty.toLocaleString('vi-VN')} SP
            </div>
          </div>
          <div className="bg-white border border-amber-200 rounded-xl p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">Chưa giao đến điểm lắp / Mua</div>
            <div className="text-lg font-bold text-amber-700 mt-0.5 tabular-nums">
              {step2Stats.totalNotAtSiteQty.toLocaleString('vi-VN')} / {step2Stats.totalPurchasedQty.toLocaleString('vi-VN')} SP
            </div>
          </div>
        </div>
      )}

      {activeStep === 3 && step3Demand && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl bg-white border border-slate-200 p-3.5">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Tổng cần lắp</div>
            <div className="text-lg font-bold text-slate-900 mt-0.5 tabular-nums">{step3Demand.totals.totalRequiredQty} SP</div>
          </div>
          <div className="rounded-xl bg-white border border-blue-200 p-3.5">
            <div className="text-[11px] font-semibold text-blue-600 uppercase tracking-wide">Đã giao đội thợ</div>
            <div className="text-lg font-bold text-blue-700 mt-0.5 tabular-nums">{step3Demand.totals.totalAssignedQty} SP</div>
          </div>
          <div className="rounded-xl bg-white border border-amber-200 p-3.5">
            <div className="text-[11px] font-semibold text-amber-700 uppercase tracking-wide">Chưa giao / Hoàn trả</div>
            <div className="text-lg font-bold text-amber-700 mt-0.5 tabular-nums">{step3Demand.totals.totalUnassignedQty} SP</div>
          </div>
          <div className="rounded-xl bg-white border border-emerald-200 p-3.5">
            <div className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wide">Đã lắp xong</div>
            <div className="text-lg font-bold text-emerald-700 mt-0.5 tabular-nums">
              {step3Demand.totals.totalCompletedQty} SP ({step3Demand.totals.overallProgressPct}%)
            </div>
          </div>
        </div>
      )}

      {activeStep === 4 && step4Goods && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="bg-white border border-emerald-200 rounded-xl p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Tổng số hàng đã bàn giao</div>
            <div className="text-base font-bold text-emerald-700 mt-0.5 tabular-nums">
              {step4Goods.totals.totalHandedOverQty.toLocaleString('vi-VN')} / {step4Goods.totals.totalOrderedQty.toLocaleString('vi-VN')} SP
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              Có LĐ đã lắp: <strong>{step4Goods.totals.totalInstalledQty.toLocaleString('vi-VN')}</strong> · Không LĐ đã giao: <strong>{step4Goods.totals.totalNonInstallHandedOverQty.toLocaleString('vi-VN')}</strong>
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Hồ sơ bắt buộc đã duyệt</div>
            <div className="text-base font-bold text-slate-900 mt-0.5 tabular-nums">
              {step4ApprovedRequired} / {step4RequiredDocs.length} bộ
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Phiếu Bước 3 Thi công còn dang dở</div>
            <div className={`text-base font-bold mt-0.5 tabular-nums ${step4UnfinishedConstructions > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
              {step4UnfinishedConstructions} phiếu {step4UnfinishedConstructions === 0 ? '(Sẵn sàng)' : '(Cần xong trước khi chốt)'}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Đối chiếu chứng từ Bước 1 (CO-CQ / GTCNXX)</div>
            <div className="text-base font-bold text-blue-700 mt-0.5 tabular-nums">
              {step4TotalStep1Docs} file từ {procurements.length} đơn hàng nhập ({batchGate?.summary?.deliveredBatches ?? deliveredBatches} đơn hàng đã giao)
            </div>
          </div>
        </div>
      )}

      {/* 4-Step Interactive Stepper */}
      <div className="bg-white border border-slate-200 rounded-xl p-2 grid grid-cols-1 sm:grid-cols-4 gap-2">
        {stepsMeta.map((s) => {
          const Icon = s.icon;
          const isActive = activeStep === s.num;
          return (
            <button
              key={s.num}
              type="button"
              onClick={() => setActiveStep(s.num)}
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left transition-colors cursor-pointer ${
                isActive
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-200'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-blue-600'}`} />
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">{s.title}</div>
                <div className={`text-[11px] truncate ${isActive ? 'text-blue-100' : 'text-slate-500'}`}>
                  {s.sub}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Step Panel */}
      {activeStep === 1 && (
        <Step1ProcurementPanel
          project={project}
          procurements={procurements}
          allocations={allocations}
          products={products}
          partners={partners}
          locations={locations}
          users={users}
          onCreateProcurement={onCreateProcurement}
          onBulkImportProcurements={onBulkImportProcurements}
          onUpdateProcurement={onUpdateProcurement}
          onAddProcurementFile={onAddProcurementFile}
          onDeleteProcurement={onDeleteProcurement}
          onImportBom={onImportBom}
        />
      )}

      {activeStep === 2 && (
        <Step2DeliveryPanel
          project={project}
          procurements={procurements}
          deliveries={deliveries}
          allocations={allocations}
          products={products}
          partners={partners}
          locations={locations}
          users={users}
          onCreateDelivery={onCreateDelivery}
          onBulkImportDeliveries={onBulkImportDeliveries}
          onUpdateDelivery={onUpdateDelivery}
          onAddDeliveryFile={onAddDeliveryFile}
          onDeleteDelivery={onDeleteDelivery}
        />
      )}

      {activeStep === 3 && (
        <Step4ConstructionPanel
          project={project}
          constructions={constructions}
          procurements={procurements}
          deliveries={deliveries}
          allocations={allocations}
          products={products}
          partners={partners}
          locations={locations}
          users={users}
          onCreateConstruction={onCreateConstruction}
          onBulkImportConstructions={onBulkImportConstructions}
          onUpdateConstruction={onUpdateConstruction}
          onAddCommitmentFile={onAddCommitmentFile}
          onDeleteConstruction={onDeleteConstruction}
        />
      )}

      {activeStep === 4 && (
        <Step5AcceptancePanel
          dossier={acceptance}
          users={users}
          procurements={procurements}
          deliveries={deliveries}
          constructions={constructions}
          allocations={allocations}
          products={products}
          batchGate={batchGate}
          onUpdateMeta={onUpdateAcceptanceMeta}
          onAddDoc={onAddAcceptanceDoc}
          onUploadFile={onUploadAcceptanceFile}
          onUpdateDocStatus={onUpdateAcceptanceDocStatus}
          onCompleteAcceptance={onCompleteAcceptance}
        />
      )}
    </div>
  );
}

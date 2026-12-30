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
import { getEnabledG2StepNumbers } from '../domain/record-workflow.js';

export default function FulfillmentPage({
  project,
  allocations = [],
  products = [],
  allProducts = [],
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
  const enabledG2Steps = getEnabledG2StepNumbers(project);
  const [activeStep, setActiveStep] = useState(() => enabledG2Steps[0] || 1);
  const [focusTarget, setFocusTarget] = useState(null);
  const [headerActionsNode, setHeaderActionsNode] = useState(null);

  useEffect(() => {
    if (project?.__jumpStep >= 1 && project?.__jumpStep <= 5) {
      const mappedStep = project.__jumpStep === 5 ? 4 : project.__jumpStep;
      if (enabledG2Steps.includes(mappedStep)) {
        setActiveStep(mappedStep);
        setFocusTarget(
          project.__jumpTargetId
            ? { step: mappedStep, targetId: project.__jumpTargetId, stamp: project.__jumpStamp || Date.now() }
            : null
        );
        return;
      }
    }
    if (!enabledG2Steps.includes(activeStep) && enabledG2Steps.length > 0) {
      setActiveStep(enabledG2Steps[0]);
    }
  }, [project?.__jumpStep, project?.__jumpTargetId, project?.__jumpStamp, project?.id, enabledG2Steps.join(',')]);

  const batchGate = evaluateBatchClassificationGate(procurements, deliveries, constructions);
  const deliveredProcIds = new Set(
    deliveries.filter((d) => d && d.status === 'delivered' && d.procurementBatchId).map((d) => d.procurementBatchId)
  );
  const receivedProcs = procurements.filter((p) => p && (p.status === 'received' || deliveredProcIds.has(p.id))).length;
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

  const allStepsMeta = [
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

  const stepsMeta = allStepsMeta.filter((s) => enabledG2Steps.includes(s.num));
  const activeStepMeta = stepsMeta.find((s) => s.num === activeStep) || stepsMeta[0] || allStepsMeta[0];
  const stepperColsClass = stepsMeta.length <= 1
    ? 'sm:grid-cols-1'
    : stepsMeta.length === 2
      ? 'sm:grid-cols-2'
      : stepsMeta.length === 3
        ? 'sm:grid-cols-3'
        : 'sm:grid-cols-4';

  return (
    <div className="space-y-3">
      {/* Compact Sticky Header: Active step title + Dynamic KPI strip + 4-step stepper */}
      <div className="sticky top-14 z-20 -mx-4 px-4 sm:-mx-6 sm:px-6 pt-2 pb-2 bg-gradient-to-r from-slate-100 via-blue-50/80 to-slate-100 backdrop-blur border-b border-blue-200/70 shadow-sm space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <activeStepMeta.icon className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span>{activeStepMeta.title}</span>
            </span>
            <span className="text-[11px] font-medium text-slate-500">· {activeStepMeta.sub}</span>
          </div>
          <div ref={setHeaderActionsNode} className="flex flex-wrap items-center gap-2 shrink-0" />
        </div>
        {activeStep === 1 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 truncate">Tổng giá trị đặt mua (B1)</span>
              <span className="text-sm font-bold text-blue-700 tabular-nums shrink-0">{formatVnd(totalOrderAmountB1)}</span>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 truncate">Tổng số hàng đã nhập mua</span>
              <span className="text-sm font-bold text-slate-900 tabular-nums shrink-0">
                {totalOrderedQtyB1.toLocaleString('vi-VN')} SP · {procurements.length} đơn
              </span>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 truncate">Mặt hàng đã đặt mua</span>
              <span className="text-sm font-bold text-slate-900 tabular-nums shrink-0">
                {orderedProductCountB1} mặt hàng
              </span>
            </div>
          </div>
        )}

        {activeStep === 2 && step2Stats && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            <div className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 truncate">Đã nhập mua</span>
              <span className="text-sm font-bold text-slate-900 tabular-nums shrink-0">
                {step2Stats.totalPurchasedQty.toLocaleString('vi-VN')} SP · {procurements.length} đơn
              </span>
            </div>
            <div className="bg-white border border-blue-200 rounded-lg px-3 py-1.5 flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-blue-600 truncate">Đã giao / Tổng mua</span>
              <span className="text-sm font-bold text-blue-700 tabular-nums shrink-0">
                {step2Stats.totalReceivedQty.toLocaleString('vi-VN')} / {step2Stats.totalPurchasedQty.toLocaleString('vi-VN')}
              </span>
            </div>
            <div className="bg-white border border-emerald-200 rounded-lg px-3 py-1.5 flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700 truncate">Đã bàn giao điểm lắp</span>
              <span className="text-sm font-bold text-emerald-700 tabular-nums shrink-0">
                {step2Stats.totalAtSiteQty.toLocaleString('vi-VN')} / {step2Stats.totalPurchasedQty.toLocaleString('vi-VN')}
              </span>
            </div>
            <div className="bg-white border border-amber-200 rounded-lg px-3 py-1.5 flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-amber-700 truncate">Chưa giao điểm lắp</span>
              <span className="text-sm font-bold text-amber-700 tabular-nums shrink-0">
                {step2Stats.totalNotAtSiteQty.toLocaleString('vi-VN')} / {step2Stats.totalPurchasedQty.toLocaleString('vi-VN')}
              </span>
            </div>
          </div>
        )}

        {activeStep === 3 && step3Demand && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            <div className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide truncate">Tổng cần lắp</span>
              <span className="text-sm font-bold text-slate-900 tabular-nums shrink-0">{step3Demand.totals.totalRequiredQty} SP</span>
            </div>
            <div className="bg-white border border-blue-200 rounded-lg px-3 py-1.5 flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold text-blue-600 uppercase tracking-wide truncate">Đã giao đội thợ</span>
              <span className="text-sm font-bold text-blue-700 tabular-nums shrink-0">{step3Demand.totals.totalAssignedQty} SP</span>
            </div>
            <div className="bg-white border border-amber-200 rounded-lg px-3 py-1.5 flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold text-amber-700 uppercase tracking-wide truncate">Chưa giao / Hoàn trả</span>
              <span className="text-sm font-bold text-amber-700 tabular-nums shrink-0">{step3Demand.totals.totalUnassignedQty} SP</span>
            </div>
            <div className="bg-white border border-emerald-200 rounded-lg px-3 py-1.5 flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold text-emerald-700 uppercase tracking-wide truncate">Đã lắp xong</span>
              <span className="text-sm font-bold text-emerald-700 tabular-nums shrink-0">
                {step3Demand.totals.totalCompletedQty} SP ({step3Demand.totals.overallProgressPct}%)
              </span>
            </div>
          </div>
        )}

        {activeStep === 4 && step4Goods && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
            <div className="bg-white border border-emerald-200 rounded-lg px-3 py-1.5 flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700 truncate">Tổng số hàng đã bàn giao</span>
              <span className="text-sm font-bold text-emerald-700 tabular-nums shrink-0">
                {step4Goods.totals.totalHandedOverQty.toLocaleString('vi-VN')} / {step4Goods.totals.totalOrderedQty.toLocaleString('vi-VN')} SP
              </span>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 truncate">Hồ sơ bắt buộc đã duyệt</span>
              <span className="text-sm font-bold text-slate-900 tabular-nums shrink-0">
                {step4ApprovedRequired} / {step4RequiredDocs.length} bộ
              </span>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 truncate">Phiếu B3 dang dở</span>
              <span className={`text-sm font-bold tabular-nums shrink-0 ${step4UnfinishedConstructions > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                {step4UnfinishedConstructions} phiếu {step4UnfinishedConstructions === 0 ? '(Sẵn sàng)' : ''}
              </span>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 truncate">Chứng từ B1 (CO-CQ)</span>
              <span className="text-sm font-bold text-blue-700 tabular-nums shrink-0">
                {step4TotalStep1Docs} file · {procurements.length} đơn
              </span>
            </div>
          </div>
        )}

        {/* Compact Stepper */}
        <div className={`bg-white border border-slate-200 rounded-lg p-1 grid grid-cols-2 ${stepperColsClass} gap-1.5`}>
          {stepsMeta.map((s) => {
            const Icon = s.icon;
            const isActive = activeStep === s.num;
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => setActiveStep(s.num)}
                className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-left transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-200'
                }`}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-white' : 'text-blue-600'}`} />
                  <span className="text-xs font-bold truncate">{s.title}</span>
                </span>
                <span className={`text-[10px] font-medium shrink-0 tabular-nums ${isActive ? 'text-blue-100' : 'text-slate-500'}`}>
                  {s.sub}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Step Panel */}
      {activeStep === 1 && (
        <Step1ProcurementPanel
          project={project}
          procurements={procurements}
          deliveries={deliveries}
          constructions={constructions}
          acceptance={acceptance}
          allocations={allocations}
          products={products}
          allProducts={allProducts}
          partners={partners}
          locations={locations}
          users={users}
          onCreateProcurement={onCreateProcurement}
          onBulkImportProcurements={onBulkImportProcurements}
          onUpdateProcurement={onUpdateProcurement}
          onAddProcurementFile={onAddProcurementFile}
          onDeleteProcurement={onDeleteProcurement}
          onImportBom={onImportBom}
          onJumpToStep={(stepNum, targetId) => {
            const mapped = stepNum === 5 ? 4 : (stepNum === 4 ? 3 : stepNum);
            setActiveStep(mapped);
            setFocusTarget(targetId ? { step: mapped, targetId, stamp: Date.now() } : null);
          }}
          focusTarget={focusTarget?.step === 1 ? focusTarget : null}
          headerActionsNode={headerActionsNode}
        />
      )}

      {activeStep === 2 && (
        <Step2DeliveryPanel
          project={project}
          procurements={procurements}
          deliveries={deliveries}
          allocations={allocations}
          products={products}
          allProducts={allProducts}
          partners={partners}
          locations={locations}
          users={users}
          onCreateDelivery={onCreateDelivery}
          onBulkImportDeliveries={onBulkImportDeliveries}
          onUpdateDelivery={onUpdateDelivery}
          onAddDeliveryFile={onAddDeliveryFile}
          onDeleteDelivery={onDeleteDelivery}
          focusTarget={focusTarget?.step === 2 ? focusTarget : null}
          headerActionsNode={headerActionsNode}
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
          allProducts={allProducts}
          partners={partners}
          locations={locations}
          users={users}
          onCreateConstruction={onCreateConstruction}
          onBulkImportConstructions={onBulkImportConstructions}
          onUpdateConstruction={onUpdateConstruction}
          onAddCommitmentFile={onAddCommitmentFile}
          onDeleteConstruction={onDeleteConstruction}
          focusTarget={focusTarget?.step === 3 ? focusTarget : null}
          headerActionsNode={headerActionsNode}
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
          headerActionsNode={headerActionsNode}
        />
      )}
    </div>
  );
}

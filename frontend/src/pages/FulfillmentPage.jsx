import React, { useEffect, useState } from 'react';
import { ShoppingCart, Truck, GitFork, Wrench, FileCheck2 } from 'lucide-react';
import { formatVnd } from '../utils/formatters.js';
import { evaluateBatchClassificationGate } from '../domain/fulfillment-delivery.js';
import Step1ProcurementPanel from '../components/Fulfillment/Step1ProcurementPanel.jsx';
import Step2DeliveryPanel from '../components/Fulfillment/Step2DeliveryPanel.jsx';
import Step3ClassificationPanel from '../components/Fulfillment/Step3ClassificationPanel.jsx';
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
  onCreateDelivery,
  onBulkImportDeliveries,
  onUpdateDelivery,
  onAddDeliveryFile,
  onCreateConstruction,
  onBulkImportConstructions,
  onUpdateConstruction,
  onAddCommitmentFile,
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
      setActiveStep(project.__jumpStep);
    }
  }, [project?.__jumpStep, project?.__jumpStamp]);

  const batchGate = evaluateBatchClassificationGate(procurements, deliveries, constructions);
  const totalDeliveryCost = deliveries.reduce((s, d) => s + (d.totalDeliveryCost || 0), 0);
  const totalConstructionCost = constructions.reduce((s, c) => s + (c.totalConstructionCost || 0), 0);
  const receivedProcs = procurements.filter((p) => p.status === 'received').length;
  const deliveredBatches = deliveries.filter((d) => d.status === 'delivered').length;
  const doneConstructions = constructions.filter((c) => c.constructionStatus === 'da_xong' && c.handoverConfirmed).length;
  const approvedAccDocs = (acceptance?.documents || []).filter((d) => d.isRequired && d.approvalStatus === 'da_duoc_duyet').length;
  const totalReqAccDocs = (acceptance?.documents || []).filter((d) => d.isRequired).length;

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
      title: 'B3. Phân loại LĐ',
      sub: `${batchGate.installBatches.length} Có LĐ · ${batchGate.nonInstallBatches.length} Không LĐ`,
      icon: GitFork
    },
    {
      num: 4,
      title: 'B4. Thi công (Có LĐ)',
      sub: `${doneConstructions}/${constructions.length} phiếu xong`,
      icon: Wrench
    },
    {
      num: 5,
      title: 'B5. Bàn giao Nghiệm thu',
      sub: `${approvedAccDocs}/${totalReqAccDocs} HS đã duyệt`,
      icon: FileCheck2
    }
  ];

  return (
    <div className="space-y-4">
      {/* Top KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Đơn nhập mua</div>
          <div className="text-lg font-bold text-slate-900 mt-0.5 tabular-nums">
            {receivedProcs}/{procurements.length} <span className="text-xs font-normal text-slate-500">đơn đã bàn giao</span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Tổng CP Giao nhận</div>
          <div className="text-lg font-bold text-blue-700 mt-0.5 tabular-nums">{formatVnd(totalDeliveryCost)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Tổng CP Thi công</div>
          <div className="text-lg font-bold text-indigo-700 mt-0.5 tabular-nums">{formatVnd(totalConstructionCost)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Tổng CP Ngoài Hàng hóa</div>
          <div className="text-lg font-bold text-slate-900 mt-0.5 tabular-nums">
            {formatVnd(totalDeliveryCost + totalConstructionCost)}
          </div>
        </div>
      </div>

      {/* 5-Step Interactive Stepper */}
      <div className="bg-white border border-slate-200 rounded-xl p-2 grid grid-cols-1 sm:grid-cols-5 gap-2">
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
          locations={locations}
          users={users}
          onCreateDelivery={onCreateDelivery}
          onBulkImportDeliveries={onBulkImportDeliveries}
          onUpdateDelivery={onUpdateDelivery}
          onAddDeliveryFile={onAddDeliveryFile}
        />
      )}

      {activeStep === 3 && (
        <Step3ClassificationPanel
          batchGate={batchGate}
          procurements={procurements}
          deliveries={deliveries}
          allocations={allocations}
          products={products}
          onUpdateProcurement={onUpdateProcurement}
          onUpdateDelivery={onUpdateDelivery}
          onGoToStep4={() => setActiveStep(4)}
        />
      )}

      {activeStep === 4 && (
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
        />
      )}

      {activeStep === 5 && (
        <Step5AcceptancePanel
          dossier={acceptance}
          users={users}
          procurements={procurements}
          deliveries={deliveries}
          constructions={constructions}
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

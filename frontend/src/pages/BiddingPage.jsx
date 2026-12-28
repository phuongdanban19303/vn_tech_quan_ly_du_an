import React, { useEffect, useState } from 'react';
import { ArrowLeft, Layers, ListTodo } from 'lucide-react';
import BidPackageList from '../components/Bidding/BidPackageList.jsx';
import BidStepperHeader from '../components/Bidding/BidStepperHeader.jsx';
import Step1QuotationPanel from '../components/Bidding/Step1QuotationPanel.jsx';
import Step2EstimationPanel from '../components/Bidding/Step2EstimationPanel.jsx';
import Step3BiddingPanel from '../components/Bidding/Step3BiddingPanel.jsx';
import Step4ContractPanel from '../components/Bidding/Step4ContractPanel.jsx';
import ProjectTasksPage from './ProjectTasksPage.jsx';
import { OVERALL_BID_STATUS_LABELS } from '../utils/biddingFormatters.js';
import { getEnabledG1StepNumbers, isContractRecord, resolveDefaultG1Step } from '../domain/record-workflow.js';

function resolveDefaultStep(pkg) {
  return resolveDefaultG1Step(pkg);
}

function onSyncOrAsync(result, callback) {
  if (result && typeof result.then === 'function') {
    return result.then((resolved) => {
      callback(resolved);
      return resolved;
    });
  }
  callback(result);
  return result;
}

export default function BiddingPage({
  bidPackages,
  users,
  onCreatePackage,
  onUpdateStep1,
  onAddStep1File,
  onUpdateStep2,
  onAddStep2File,
  onInitStep3,
  onUpdateStep3,
  onAddStep3Doc,
  onUpdateStep3Doc,
  onUploadStep3DocFile,
  onRemoveStep3DocFile,
  onReviewStep3Doc,
  onUnlockStep3Doc,
  onFinalizeStep3,
  onUpdateStep4,
  onAddStep4File,
  onConvertToProject,
  onOpenLinkedProject,
  bidTasks = [],
  onLoadBidTasks,
  onCreateBidTask,
  onApplyBidTaskTemplate,
  onUpdateBidTask,
  onClaimBidTask,
  onDeleteBidTask,
  initialSelectedBidId = null,
  initialStep = null,
  jumpStamp = 0
}) {
  const [selectedBidId, setSelectedBidId] = useState(initialSelectedBidId);
  const [activeStep, setActiveStep] = useState(() => (
    initialStep >= 1 && initialStep <= 4 ? initialStep : 1
  ));
  const [activeSubView, setActiveSubView] = useState('steps'); // steps | tasks

  useEffect(() => {
    if (!initialSelectedBidId) return;
    setSelectedBidId(initialSelectedBidId);
    setActiveSubView('steps');
    const found = bidPackages.find((b) => b.id === initialSelectedBidId);
    const enabled = found ? getEnabledG1StepNumbers(found) : [1, 2, 3, 4];
    if (initialStep >= 1 && initialStep <= 4 && enabled.includes(initialStep)) {
      setActiveStep(initialStep);
    } else if (found) {
      setActiveStep(resolveDefaultStep(found));
    }
  }, [initialSelectedBidId, initialStep, jumpStamp]);

  const selectedPkg = bidPackages.find((b) => b.id === selectedBidId) || null;
  const enabledG1Steps = selectedPkg ? getEnabledG1StepNumbers(selectedPkg) : [1, 2, 3, 4];
  const effectiveActiveStep = enabledG1Steps.includes(activeStep) ? activeStep : (enabledG1Steps[0] || 4);
  const isContract = isContractRecord(selectedPkg);
  const scopedBidTasks = selectedPkg
    ? bidTasks.filter((t) => t && t.bidPackageId === selectedPkg.id)
    : [];

  useEffect(() => {
    if (selectedPkg?.id && activeSubView === 'tasks' && onLoadBidTasks) {
      onLoadBidTasks(selectedPkg.id);
    }
  }, [selectedPkg?.id, activeSubView]);

  const handleSelectPackage = (bidId) => {
    const found = bidPackages.find((b) => b.id === bidId);
    setSelectedBidId(bidId);
    setActiveStep(resolveDefaultStep(found));
    setActiveSubView('steps');
  };

  if (!selectedPkg) {
    return (
      <BidPackageList
        bidPackages={bidPackages}
        users={users}
        onSelectPackage={handleSelectPackage}
        onCreatePackage={(input, options = {}) =>
          onSyncOrAsync(onCreatePackage(input), (created) => {
            if (created?.id) {
              setSelectedBidId(created.id);
              if (options?.openTasksTab) {
                setActiveSubView('tasks');
              } else {
                setActiveStep(1);
                setActiveSubView('steps');
              }
            }
          })
        }
      />
    );
  }

  const statusMeta = OVERALL_BID_STATUS_LABELS[selectedPkg.overallStatus] || OVERALL_BID_STATUS_LABELS.step1_quoting;

  return (
    <div className="space-y-5">
      {/* Header breadcrumb */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSelectedBidId(null)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {isContract ? 'Danh sách hợp đồng' : 'Danh sách gói thầu'}
          </button>
          <div>
            <div className="text-[11px] font-mono text-slate-500">
              {selectedPkg.code} · Thư mục {selectedPkg.folderPeriod}
            </div>
            <h2 className="text-base font-bold text-slate-900">{selectedPkg.displayName}</h2>
          </div>
        </div>

        <span className={`px-3 py-1 rounded-full border text-xs font-semibold ${statusMeta.badgeClass}`}>
          {statusMeta.label}
        </span>
      </div>

      {/* Quy trình GĐ1 */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
        <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white">
          <Layers className="w-3.5 h-3.5" />
          {isContract ? `Chuẩn bị & Ký hợp đồng (${enabledG1Steps.length} Bước)` : `Quy trình Đấu thầu (${enabledG1Steps.length} Bước)`}
        </div>
      </div>

      <>
          {/* Stepper GĐ1 */}
          <BidStepperHeader
            pkg={selectedPkg}
            activeStep={effectiveActiveStep}
            onSelectStep={setActiveStep}
          />

          {effectiveActiveStep === 1 && enabledG1Steps.includes(1) && (
            <Step1QuotationPanel
              pkg={selectedPkg}
              users={users}
              onUpdateStep1={(patch) =>
                onSyncOrAsync(onUpdateStep1(selectedPkg.id, patch), (updated) => {
                  if (updated?.overallStatus === 'step2_estimating') setActiveStep(2);
                  else if (updated?.overallStatus === 'step4_contracting') setActiveStep(4);
                })
              }
              onAddFile={(fileInput) => onAddStep1File(selectedPkg.id, fileInput)}
            />
          )}

          {effectiveActiveStep === 2 && enabledG1Steps.includes(2) && (
            <Step2EstimationPanel
              pkg={selectedPkg}
              users={users}
              onUpdateStep2={(patch) =>
                onSyncOrAsync(onUpdateStep2(selectedPkg.id, patch), (updated) => {
                  if (updated?.overallStatus === 'step3_bidding') setActiveStep(3);
                  else if (updated?.overallStatus === 'step4_contracting') setActiveStep(4);
                })
              }
              onAddFile={(fileInput) => onAddStep2File(selectedPkg.id, fileInput)}
            />
          )}

          {effectiveActiveStep === 3 && enabledG1Steps.includes(3) && (
            <Step3BiddingPanel
              pkg={selectedPkg}
              users={users}
              onInitStep3={(input) => onInitStep3(selectedPkg.id, input)}
              onUpdateStep3={(patch) => onUpdateStep3(selectedPkg.id, patch)}
              onAddCustomDoc={(input) => onAddStep3Doc(selectedPkg.id, input)}
              onUpdateDocConfig={(docId, patch) => onUpdateStep3Doc(selectedPkg.id, docId, patch)}
              onUploadDocFile={(docId, fileInput) => onUploadStep3DocFile(selectedPkg.id, docId, fileInput)}
              onRemoveDocFile={(docId, fileId) => onRemoveStep3DocFile(selectedPkg.id, docId, fileId)}
              onReviewDoc={(docId, input) => onReviewStep3Doc(selectedPkg.id, docId, input)}
              onUnlockDoc={(docId, input) => onUnlockStep3Doc(selectedPkg.id, docId, input)}
              onFinalizeStep3={(input) =>
                onSyncOrAsync(onFinalizeStep3(selectedPkg.id, input), (updated) => {
                  if (updated?.overallStatus === 'step4_contracting') setActiveStep(4);
                })
              }
            />
          )}

          {effectiveActiveStep === 4 && enabledG1Steps.includes(4) && (
            <Step4ContractPanel
              pkg={selectedPkg}
              users={users}
              onUpdateStep4={(patch) => onUpdateStep4(selectedPkg.id, patch)}
              onAddFile={(fileInput) => onAddStep4File(selectedPkg.id, fileInput)}
              onConvertToProject={() => onConvertToProject(selectedPkg.id)}
              onOpenLinkedProject={onOpenLinkedProject}
            />
          )}
        </>
    </div>
  );
}

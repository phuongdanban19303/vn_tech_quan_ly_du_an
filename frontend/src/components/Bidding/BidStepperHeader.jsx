import React from 'react';
import { Lock, CheckCircle2, XCircle, CircleDot } from 'lucide-react';

export default function BidStepperHeader({ pkg, activeStep, onSelectStep }) {
  const step1Done = pkg.step1?.result === 'thanh_cong';
  const step1Rejected = pkg.step1?.result === 'bi_tu_choi';
  const step2Done = pkg.step2?.status === 'completed';
  const step3Done = pkg.step3?.result === 'duyet';
  const step3Rejected = pkg.step3?.result === 'bi_tu_choi';
  const step4Done = pkg.step4?.signStatus === 'da_ky';

  const steps = [
    {
      num: 1,
      title: 'Bước 1: Báo giá',
      subtitle: step1Done ? 'Thành công' : step1Rejected ? 'Bị từ chối' : pkg.step1?.sendStatus === 'da_gui' ? 'Đã gửi' : 'Chưa gửi',
      unlocked: true,
      done: step1Done,
      rejected: step1Rejected
    },
    {
      num: 2,
      title: 'Bước 2: Lập dự toán',
      subtitle: step2Done ? 'Hoàn thành' : step1Done ? 'Đang lập dự toán' : 'Chờ Bước 1 Thành công',
      unlocked: step1Done,
      done: step2Done,
      rejected: false
    },
    {
      num: 3,
      title: 'Bước 3: Thực hiện đấu thầu',
      subtitle: step3Done ? 'Đã duyệt' : step3Rejected ? 'Bị từ chối' : step2Done ? 'Chuẩn bị 5 hồ sơ' : 'Chờ xong Bước 2',
      unlocked: step2Done,
      done: step3Done,
      rejected: step3Rejected
    },
    {
      num: 4,
      title: 'Bước 4: Ký hợp đồng',
      subtitle: step4Done ? 'Đã ký' : step3Done ? 'Chờ ký hợp đồng' : 'Chờ Bước 3 Duyệt',
      unlocked: step3Done,
      done: step4Done,
      rejected: false
    }
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
      {steps.map((step) => {
        const isCurrent = activeStep === step.num;
        return (
          <button
            key={step.num}
            type="button"
            disabled={!step.unlocked}
            onClick={() => onSelectStep(step.num)}
            className={`text-left rounded-xl border p-3.5 transition-all ${
              !step.unlocked
                ? 'bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed'
                : isCurrent
                  ? 'bg-blue-50/70 border-blue-500 ring-2 ring-blue-100 cursor-pointer'
                  : 'bg-white border-slate-200 hover:border-blue-300 cursor-pointer'
            }`}
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-slate-900">{step.title}</span>
              {!step.unlocked ? (
                <Lock className="w-4 h-4 text-slate-400" />
              ) : step.done ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              ) : step.rejected ? (
                <XCircle className="w-4 h-4 text-rose-600" />
              ) : (
                <CircleDot className="w-4 h-4 text-blue-600" />
              )}
            </div>
            <div className="text-[11px] text-slate-600">{step.subtitle}</div>
          </button>
        );
      })}
    </div>
  );
}

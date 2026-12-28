import { DomainError, ERROR_CODES } from './errors.js';

export const RECORD_TYPES = Object.freeze({
  PROJECT: 'project',
  CONTRACT: 'contract'
});

export const RECORD_TYPE_LABELS = Object.freeze({
  [RECORD_TYPES.PROJECT]: 'Dự án (Đấu thầu)',
  [RECORD_TYPES.CONTRACT]: 'Hợp đồng (Không dự thầu)'
});

export const ALL_WORKFLOW_STEPS = Object.freeze([
  'DT_B1',
  'DT_B2',
  'DT_B3',
  'DT_B4',
  'B1',
  'B2',
  'B3',
  'B4'
]);

export const CONTRACT_ALLOWED_STEPS = Object.freeze([
  'DT_B1',
  'DT_B2',
  'DT_B4',
  'B1',
  'B2',
  'B3',
  'B4'
]);

export const CONTRACT_BASIC_STEPS = Object.freeze(['DT_B4', 'B1']);

export const WORKFLOW_STEP_CATALOG = Object.freeze([
  Object.freeze({
    code: 'DT_B1',
    phase: 'G1',
    num: 1,
    shortLabel: 'Báo giá',
    label: 'B1. Báo giá',
    description: 'Lấy giá đầu vào & gửi báo giá cho khách hàng.'
  }),
  Object.freeze({
    code: 'DT_B2',
    phase: 'G1',
    num: 2,
    shortLabel: 'Lập dự toán',
    label: 'B2. Lập dự toán',
    description: 'Lập dự toán chi phí, kiểm soát giá vốn.'
  }),
  Object.freeze({
    code: 'DT_B3',
    phase: 'G1',
    num: 3,
    shortLabel: 'Thực hiện đấu thầu',
    label: 'B3. Thực hiện đấu thầu',
    description: 'Chuẩn bị hồ sơ dự thầu & nộp thầu (chỉ dùng cho Dự án).',
    projectOnly: true
  }),
  Object.freeze({
    code: 'DT_B4',
    phase: 'G1',
    num: 4,
    shortLabel: 'Ký hợp đồng',
    label: 'B4. Ký hợp đồng',
    description: 'Đàm phán, ký hợp đồng & chốt giá trị.'
  }),
  Object.freeze({
    code: 'B1',
    phase: 'G2',
    num: 1,
    shortLabel: 'Đơn nhập mua',
    label: 'B1. Đơn nhập mua',
    description: 'Đặt hàng nhà cung cấp & hóa đơn đầu vào.'
  }),
  Object.freeze({
    code: 'B2',
    phase: 'G2',
    num: 2,
    shortLabel: 'Giao nhận',
    label: 'B2. Giao nhận',
    description: 'Vận chuyển, điều phối giao hàng đến điểm nhận.'
  }),
  Object.freeze({
    code: 'B3',
    phase: 'G2',
    num: 3,
    shortLabel: 'Thi công & Lắp đặt',
    label: 'B3. Thi công (Có LĐ)',
    description: 'Giao đội thợ lắp đặt & xuất biên bản bàn giao.'
  }),
  Object.freeze({
    code: 'B4',
    phase: 'G2',
    num: 4,
    shortLabel: 'Bàn giao Nghiệm thu',
    label: 'B4. Bàn giao Nghiệm thu',
    description: 'Tổng hợp hồ sơ nghiệm thu & thanh quyết toán.'
  })
]);

const G1_STEP_NUM_TO_CODE = { 1: 'DT_B1', 2: 'DT_B2', 3: 'DT_B3', 4: 'DT_B4' };
const G2_STEP_NUM_TO_CODE = { 1: 'B1', 2: 'B2', 3: 'B3', 4: 'B4' };

export function normalizeRecordType(rawType) {
  return String(rawType || '').trim().toLowerCase() === RECORD_TYPES.CONTRACT
    ? RECORD_TYPES.CONTRACT
    : RECORD_TYPES.PROJECT;
}

export function isContractRecord(record) {
  if (!record || typeof record !== 'object') return false;
  if (record.recordType) return normalizeRecordType(record.recordType) === RECORD_TYPES.CONTRACT;
  if (record.linkedProject?.recordType) {
    return normalizeRecordType(record.linkedProject.recordType) === RECORD_TYPES.CONTRACT;
  }
  if (record.linkedBid?.recordType) {
    return normalizeRecordType(record.linkedBid.recordType) === RECORD_TYPES.CONTRACT;
  }
  return false;
}

/**
 * Normalize a list of enabled steps according to recordType and canonical order.
 * Contracts never include DT_B3 (bidding).
 */
export function normalizeEnabledSteps(rawSteps, recordType = RECORD_TYPES.PROJECT) {
  const normalizedType = normalizeRecordType(recordType);
  const allowed = normalizedType === RECORD_TYPES.CONTRACT
    ? CONTRACT_ALLOWED_STEPS
    : ALL_WORKFLOW_STEPS;
  if (!Array.isArray(rawSteps)) {
    return [...allowed];
  }
  const picked = new Set(
    rawSteps
      .map((s) => String(s || '').trim().toUpperCase())
      .filter(Boolean)
  );
  return allowed.filter((step) => picked.has(step));
}

/**
 * Resolve effective enabled steps for a project, bid package, or unified entity.
 */
export function getEnabledStepsForRecord(record) {
  if (!record || typeof record !== 'object') {
    return [...ALL_WORKFLOW_STEPS];
  }
  const recordType = isContractRecord(record) ? RECORD_TYPES.CONTRACT : RECORD_TYPES.PROJECT;
  const rawSteps = Array.isArray(record.enabledSteps)
    ? record.enabledSteps
    : Array.isArray(record.linkedProject?.enabledSteps)
      ? record.linkedProject.enabledSteps
      : Array.isArray(record.linkedBid?.enabledSteps)
        ? record.linkedBid.enabledSteps
        : null;

  if (rawSteps === null) {
    return recordType === RECORD_TYPES.CONTRACT
      ? [...CONTRACT_ALLOWED_STEPS]
      : [...ALL_WORKFLOW_STEPS];
  }
  return normalizeEnabledSteps(rawSteps, recordType);
}

export function isStepEnabled(record, stepCode) {
  const code = String(stepCode || '').trim().toUpperCase();
  if (!code) return false;
  if (code === 'CHUNG') return true;
  const normalizedCode = code === 'B5' ? 'B4' : code;
  return getEnabledStepsForRecord(record).includes(normalizedCode);
}

export function getEnabledG1StepNumbers(record) {
  const enabled = new Set(getEnabledStepsForRecord(record));
  return [1, 2, 3, 4].filter((num) => enabled.has(G1_STEP_NUM_TO_CODE[num]));
}

export function getEnabledG2StepNumbers(record) {
  const enabled = new Set(getEnabledStepsForRecord(record));
  return [1, 2, 3, 4].filter((num) => enabled.has(G2_STEP_NUM_TO_CODE[num]));
}

export function isG1StepDone(pkg, stepNum) {
  if (!pkg) return false;
  if (stepNum === 1) return pkg.step1?.result === 'thanh_cong';
  if (stepNum === 2) return pkg.step2?.status === 'completed';
  if (stepNum === 3) return pkg.step3?.result === 'duyet';
  if (stepNum === 4) return pkg.step4?.signStatus === 'da_ky';
  return false;
}

/**
 * Determine if a G1 step is unlocked based on the PREVIOUS ENABLED G1 step.
 * Skipping DT_B3 (or DT_B1/DT_B2) automatically links unlocking sequentially.
 */
export function isG1StepUnlocked(pkg, stepNum) {
  const enabledNums = getEnabledG1StepNumbers(pkg);
  const idx = enabledNums.indexOf(stepNum);
  if (idx === -1) return false;
  if (idx === 0) return true;
  const prevNum = enabledNums[idx - 1];
  return isG1StepDone(pkg, prevNum);
}

export function getNextG1OverallStatusAfter(pkg, stepNum) {
  const enabledNums = getEnabledG1StepNumbers(pkg);
  const nextNum = enabledNums.find((num) => num > stepNum);
  if (nextNum === 2) return 'step2_estimating';
  if (nextNum === 3) return 'step3_bidding';
  if (nextNum === 4) return 'step4_contracting';
  return 'won_contract_signed';
}

export function resolveDefaultG1Step(pkg) {
  const enabledNums = getEnabledG1StepNumbers(pkg);
  if (enabledNums.length === 0) return 4;
  let desired = 1;
  if (pkg?.overallStatus === 'step4_contracting' || pkg?.overallStatus === 'won_contract_signed') desired = 4;
  else if (pkg?.overallStatus === 'step3_bidding' || pkg?.overallStatus === 'step3_rejected') desired = 3;
  else if (pkg?.overallStatus === 'step2_estimating') desired = 2;

  if (enabledNums.includes(desired)) return desired;
  return enabledNums[0];
}

/**
 * Remove one step from enabledSteps (never allowing an empty workflow).
 */
export function removeEnabledStep(currentSteps, stepCode, recordType = RECORD_TYPES.CONTRACT) {
  const normalized = normalizeEnabledSteps(currentSteps, recordType);
  const target = String(stepCode || '').trim().toUpperCase();
  const next = normalized.filter((step) => step !== target);
  if (next.length === 0) {
    throw new DomainError(
      ERROR_CODES.INVALID_STATE_TRANSITION,
      400,
      'Phải giữ lại ít nhất 1 bước trong quy trình.'
    );
  }
  return next;
}

/**
 * Check if a workflow step already holds real operational data (files, orders, deliveries, etc.).
 */
export function hasStepRealData(
  stepCode,
  { bidPackage = null, procurements = [], deliveries = [], constructions = [], acceptance = null } = {}
) {
  const code = String(stepCode || '').trim().toUpperCase();
  if (code === 'DT_B1') {
    return (bidPackage?.step1?.files?.length || 0) > 0 || bidPackage?.step1?.sendStatus === 'da_gui';
  }
  if (code === 'DT_B2') {
    return (bidPackage?.step2?.files?.length || 0) > 0 || Number(bidPackage?.step2?.estimatedAmount || 0) > 0;
  }
  if (code === 'DT_B3') {
    return (bidPackage?.step3?.requiredDocuments || []).some((d) => (d?.files?.length || 0) > 0);
  }
  if (code === 'DT_B4') {
    return (bidPackage?.step4?.files?.length || 0) > 0 || bidPackage?.step4?.signStatus === 'da_ky';
  }
  if (code === 'B1') return (procurements || []).length > 0;
  if (code === 'B2') return (deliveries || []).length > 0;
  if (code === 'B3') return (constructions || []).length > 0;
  if (code === 'B4') {
    return (acceptance?.documents || []).some((d) => (d?.files?.length || 0) > 0);
  }
  return false;
}

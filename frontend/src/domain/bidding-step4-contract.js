import {
  DomainError,
  ERROR_CODES,
  optionalString,
  requireNonEmptyString,
  requireNumber,
  requireObject
} from './errors.js';
import {
  OVERALL_BID_STATUSES,
  assertActiveUser,
  assertEnumValue,
  optionalIsoTimestamp,
  validateDocumentAttachment
} from './bidding-common.js';
import { createProject } from './allocations.js';
import { isStepEnabled } from './record-workflow.js';

export const STEP4_SIGN_STATUSES = Object.freeze(['cho_ky', 'da_ky']);

function assertStep3Approved(pkg) {
  if (isStepEnabled(pkg, 'DT_B3')) {
    if (pkg?.step3?.result !== 'duyet') {
      throw new DomainError(
        ERROR_CODES.STEP_PREREQUISITE_NOT_MET,
        409,
        'Bước 3 (Thực hiện đấu thầu) phải đạt kết quả Duyệt trước khi sang Bước 4.'
      );
    }
    return;
  }
  if (isStepEnabled(pkg, 'DT_B2')) {
    if (pkg?.step2?.status !== 'completed') {
      throw new DomainError(
        ERROR_CODES.STEP_PREREQUISITE_NOT_MET,
        409,
        'Bước 2 (Lập dự toán) phải hoàn thành trước khi sang Bước 4 (Ký hợp đồng).'
      );
    }
    return;
  }
  if (isStepEnabled(pkg, 'DT_B1') && pkg?.step1?.result !== 'thanh_cong') {
    throw new DomainError(
      ERROR_CODES.STEP_PREREQUISITE_NOT_MET,
      409,
      'Bước 1 (Báo giá) phải đạt Thành công trước khi sang Bước 4 (Ký hợp đồng).'
    );
  }
}

/**
 * Attach a signed/draft contract file to Step 4.
 * @param {Record<string, any>} pkg
 * @param {unknown} fileInput
 * @param {{ users?: Array<Record<string, any>>, now?: string }} context
 * @returns {Record<string, any>}
 */
export function addStep4ContractFile(pkg, fileInput, { users = [], now = new Date().toISOString() } = {}) {
  const current = requireObject(pkg, 'gói thầu');
  assertStep3Approved(current);

  const existingFiles = Array.isArray(current.step4?.files) ? current.step4.files : [];
  const attachment = validateDocumentAttachment(fileInput, {
    step: 'STEP4',
    existingFiles,
    users,
    now
  });

  return {
    ...current,
    step4: {
      ...current.step4,
      files: [...existingFiles, attachment]
    }
  };
}

/**
 * Update Step 4 (Contract Signing) and validate mandatory fields when marked signed.
 * @param {Record<string, any>} pkg
 * @param {unknown} patch
 * @param {{ users?: Array<Record<string, any>> }} context
 * @returns {Record<string, any>}
 */
export function updateStep4Contract(pkg, patch, { users = [] } = {}) {
  const current = requireObject(pkg, 'gói thầu');
  assertStep3Approved(current);
  const updates = requireObject(patch, 'cập nhật Bước 4');
  const prev = current.step4;

  let signerId = prev.signerId;
  if (updates.signerId !== undefined) {
    signerId = updates.signerId
      ? assertActiveUser(updates.signerId, users, 'Người ký hợp đồng').id
      : null;
  }

  const counterpartyName = updates.counterpartyName !== undefined
    ? optionalString(updates.counterpartyName, 'Tên chủ đầu tư / đối ứng')
    : prev.counterpartyName;

  const expectedSignDate = updates.expectedSignDate !== undefined
    ? optionalIsoTimestamp(updates.expectedSignDate, 'Ngày dự kiến ký')
    : prev.expectedSignDate;

  const signedAt = updates.signedAt !== undefined
    ? optionalIsoTimestamp(updates.signedAt, 'Thời gian ký hợp đồng')
    : prev.signedAt;

  const contractValue = updates.contractValue !== undefined
    ? requireNumber(updates.contractValue, 'Giá trị hợp đồng', 0, true)
    : prev.contractValue;

  const signStatus = updates.signStatus !== undefined
    ? assertEnumValue(updates.signStatus, STEP4_SIGN_STATUSES, 'Trạng thái ký hợp đồng')
    : prev.signStatus;

  if (signStatus === 'da_ky') {
    requireNonEmptyString(signerId, 'Người ký hợp đồng');
  }

  const note = updates.note !== undefined
    ? optionalString(updates.note, 'Ghi chú hợp đồng')
    : prev.note;

  const nextOverallStatus = signStatus === 'da_ky'
    ? OVERALL_BID_STATUSES.WON_CONTRACT_SIGNED
    : OVERALL_BID_STATUSES.STEP4_CONTRACTING;

  return {
    ...current,
    overallStatus: nextOverallStatus,
    step4: {
      ...prev,
      signerId,
      counterpartyName,
      expectedSignDate,
      signedAt,
      contractValue,
      signStatus,
      note
    }
  };
}

/**
 * Convert a signed bid package (1-to-1) into an implementation Project for SPEC-001.
 * @param {Record<string, any>} pkg
 * @param {{ users?: Array<Record<string, any>>, partners?: Array<Record<string, any>>, existingProjects?: Array<Record<string, any>>, leaderId?: string, projectCode?: string }} context
 * @returns {{ bidPackage: Record<string, any>, project: Record<string, any> }}
 */
export function convertBidPackageToProject(
  pkg,
  { users = [], partners = [], existingProjects = [], leaderId, projectCode } = {}
) {
  const current = requireObject(pkg, 'gói thầu');
  if (current.linkedProjectId) {
    throw new DomainError(
      ERROR_CODES.ALREADY_CONVERTED_TO_PROJECT,
      409,
      `Gói thầu "${current.displayName}" đã được chuyển giao sang dự án "${current.linkedProjectId}".`
    );
  }
  if (current.step4?.signStatus !== 'da_ky') {
    throw new DomainError(
      ERROR_CODES.INVALID_STATE_TRANSITION,
      409,
      'Chỉ được chuyển sang Dự án triển khai sau khi Hợp đồng đạt trạng thái Đã ký.'
    );
  }

  const resolvedLeaderId = leaderId || current.step4.signerId || current.step3?.assigneeId || current.createdBy;
  const totalBudget = current.step4.contractValue > 0
    ? current.step4.contractValue
    : Number(current.step2?.estimatedAmount || 0);

  const project = createProject(
    {
      code: projectCode || current.code,
      name: current.displayName,
      leaderId: resolvedLeaderId,
      contractorIds: [],
      startDate: current.step4.signedAt ? current.step4.signedAt.slice(0, 10) : null,
      totalBudget,
      status: 'active',
      description: `Chuyển giao từ gói thầu ${current.code} (${current.displayName}).`
    },
    { users, partners, existingProjects }
  );

  return {
    bidPackage: {
      ...current,
      linkedProjectId: project.id
    },
    project
  };
}

import {
  DomainError,
  ERROR_CODES,
  optionalString,
  requireNonEmptyString,
  requireObject
} from './errors.js';
import {
  OVERALL_BID_STATUSES,
  assertActiveUser,
  buildBidDisplayName,
  formatFolderPeriodVn,
  requireValidIsoTimestamp
} from './bidding-common.js';
import {
  RECORD_TYPES,
  getEnabledStepsForRecord,
  normalizeEnabledSteps,
  normalizeRecordType,
  resolveDefaultG1Step
} from './record-workflow.js';

export const DEFAULT_BIDDING_DOCS = Object.freeze([
  Object.freeze({ docType: 'PHAP_LY', name: 'Hồ sơ pháp lý', isRequired: true }),
  Object.freeze({ docType: 'PHAN_BO_CHI_PHI', name: 'File phân bổ chi phí', isRequired: true }),
  Object.freeze({ docType: 'BAO_LANH_NGAN_HANG', name: 'Bảo lãnh ngân hàng', isRequired: true }),
  Object.freeze({ docType: 'HO_SO_NANG_LUC', name: 'Hồ sơ năng lực', isRequired: true }),
  Object.freeze({ docType: 'HO_SO_KY_THUAT', name: 'Hồ sơ kỹ thuật', isRequired: true }),
  Object.freeze({ docType: 'HO_SO_CAM_KET', name: 'Hồ sơ cam kết', isRequired: true })
]);

function createEmptyRequiredDocuments(packageId) {
  return DEFAULT_BIDDING_DOCS.map((spec, idx) => ({
    id: `${packageId}-doc-${idx + 1}`,
    docType: spec.docType,
    name: spec.name,
    isRequired: spec.isRequired,
    ownerId: null,
    targetDurationDays: null,
    targetDueAt: null,
    docDeadlineStatus: 'on_track',
    lateHours: 0,
    status: 'missing',
    firstUploadedAt: null,
    files: [],
    reviewNote: '',
    unlockRequest: null,
    unlockedHistory: []
  }));
}

/**
 * Create a new 4-step bid package directory record with MM/YYYY naming.
 * @param {unknown} input
 * @param {{ users?: Array<Record<string, any>>, existingPackages?: Array<Record<string, any>>, now?: string }} context
 * @returns {Record<string, any>}
 */
export function createBidPackage(
  input,
  { users = [], existingPackages = [], now = new Date().toISOString() } = {}
) {
  const data = requireObject(input, 'gói thầu');
  const code = requireNonEmptyString(data.code, 'Mã gói thầu').toUpperCase();
  const baseName = requireNonEmptyString(data.baseName, 'Tên gói thầu');

  const duplicated = existingPackages.some(
    (pkg) => typeof pkg.code === 'string' && pkg.code.trim().toUpperCase() === code
  );
  if (duplicated) {
    throw new DomainError(ERROR_CODES.DUPLICATE_CODE, 409, `Mã gói thầu "${code}" đã tồn tại.`);
  }

  const createdBy = assertActiveUser(data.createdBy, users, 'Người tạo gói thầu').id;
  const createdAt = data.createdAt
    ? requireValidIsoTimestamp(data.createdAt, 'Thời điểm tạo gói thầu')
    : requireValidIsoTimestamp(now, 'Thời điểm hiện tại');
  const folderPeriod = formatFolderPeriodVn(createdAt);
  const displayName = buildBidDisplayName(baseName, folderPeriod);
  const id = data.id
    ? requireNonEmptyString(data.id, 'ID gói thầu')
    : `bid-${Date.now()}-${existingPackages.length + 1}`;

  const recordType = normalizeRecordType(data.recordType);
  const enabledSteps = data.enabledSteps !== undefined
    ? normalizeEnabledSteps(data.enabledSteps, recordType)
    : (recordType === RECORD_TYPES.CONTRACT ? getEnabledStepsForRecord({ recordType }) : null);
  const initialStepNum = resolveDefaultG1Step({ recordType, enabledSteps });
  const initialOverallStatus = recordType === RECORD_TYPES.CONTRACT
    ? (initialStepNum === 1
        ? OVERALL_BID_STATUSES.STEP1_QUOTING
        : initialStepNum === 2
          ? OVERALL_BID_STATUSES.STEP2_ESTIMATING
          : OVERALL_BID_STATUSES.STEP4_CONTRACTING)
    : OVERALL_BID_STATUSES.STEP1_QUOTING;

  return {
    id,
    code,
    baseName: displayName.replace(new RegExp(`\\s*[–-]\\s*${folderPeriod.replace('/', '\\/')}$`), '').trim(),
    folderPeriod,
    displayName,
    createdAt,
    createdBy,
    recordType,
    enabledSteps,
    overallStatus: initialOverallStatus,
    linkedProjectId: null,
    step1: {
      assigneeId: data.step1AssigneeId
        ? assertActiveUser(data.step1AssigneeId, users, 'Người báo giá').id
        : createdBy,
      startDate: null,
      dueDate: null,
      executedAt: null,
      files: [],
      sendStatus: 'chua_gui',
      result: 'pending',
      resultNote: ''
    },
    step2: {
      assigneeId: null,
      startDate: null,
      dueDate: null,
      completedAt: null,
      estimatedAmount: 0,
      files: [],
      status: 'not_started',
      note: ''
    },
    step3: {
      assigneeId: null,
      biddingStartAt: null,
      biddingDurationDays: null,
      submissionDeadline: null,
      requiredDocuments: createEmptyRequiredDocuments(id),
      stepStatus: 'not_started',
      firstCompleteAt: null,
      submittedAt: null,
      slaRating: 'CHUA_HOAN_THANH',
      result: 'pending',
      resultNote: ''
    },
    step4: {
      signerId: null,
      counterpartyName: '',
      expectedSignDate: null,
      signedAt: null,
      contractValue: 0,
      files: [],
      signStatus: 'cho_ky',
      note: ''
    }
  };
}

/**
 * Update metadata (code or baseName) of an existing bid package.
 * @param {Record<string, any>} pkg
 * @param {unknown} patch
 * @param {{ existingPackages?: Array<Record<string, any>> }} context
 * @returns {Record<string, any>}
 */
export function updateBidPackage(pkg, patch, { existingPackages = [] } = {}) {
  const current = requireObject(pkg, 'gói thầu');
  const updates = requireObject(patch, 'cập nhật gói thầu');

  const nextCode = updates.code !== undefined
    ? requireNonEmptyString(updates.code, 'Mã gói thầu').toUpperCase()
    : current.code;

  if (nextCode !== current.code) {
    const duplicated = existingPackages.some(
      (item) => item.id !== current.id && item.code.trim().toUpperCase() === nextCode
    );
    if (duplicated) {
      throw new DomainError(ERROR_CODES.DUPLICATE_CODE, 409, `Mã gói thầu "${nextCode}" đã tồn tại.`);
    }
  }

  const nextBaseName = updates.baseName !== undefined
    ? requireNonEmptyString(updates.baseName, 'Tên gói thầu')
    : current.baseName;
  const nextDisplayName = buildBidDisplayName(nextBaseName, current.folderPeriod);
  const normalizedBaseName = nextDisplayName
    .replace(new RegExp(`\\s*[–-]\\s*${current.folderPeriod.replace('/', '\\/')}$`), '')
    .trim();

  const nextRecordType = updates.recordType !== undefined
    ? normalizeRecordType(updates.recordType)
    : normalizeRecordType(current.recordType);
  const nextEnabledSteps = updates.enabledSteps !== undefined
    ? normalizeEnabledSteps(updates.enabledSteps, nextRecordType)
    : current.enabledSteps;

  return {
    ...current,
    code: nextCode,
    baseName: normalizedBaseName,
    displayName: nextDisplayName,
    recordType: nextRecordType,
    enabledSteps: nextEnabledSteps
  };
}

/**
 * Filter bid packages by folderPeriod, overallStatus, or search query.
 * @param {Array<Record<string, any>>} packages
 * @param {{ folderPeriod?: string, overallStatus?: string, query?: string }} filters
 * @returns {Array<Record<string, any>>}
 */
export function filterBidPackages(packages = [], filters = {}) {
  if (!Array.isArray(packages)) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, 'Danh sách gói thầu phải là mảng.');
  }
  const period = optionalString(filters?.folderPeriod, 'Tháng/năm lọc');
  const status = optionalString(filters?.overallStatus, 'Trạng thái lọc');
  const query = optionalString(filters?.query, 'Từ khóa tìm kiếm').toLowerCase();

  return packages.filter((pkg) => {
    if (period && pkg.folderPeriod !== period) {
      return false;
    }
    if (status && pkg.overallStatus !== status) {
      return false;
    }
    if (query) {
      const targetText = `${pkg.code || ''} ${pkg.displayName || ''} ${pkg.baseName || ''}`.toLowerCase();
      return targetText.includes(query);
    }
    return true;
  });
}

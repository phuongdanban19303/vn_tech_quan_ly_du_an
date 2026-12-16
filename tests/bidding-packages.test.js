import test from 'node:test';
import assert from 'node:assert/strict';
import { ERROR_CODES } from '../src/domain/errors.js';
import {
  MAX_FILE_SIZE_BYTES,
  buildBidDisplayName,
  formatFolderPeriodVn,
  validateDocumentAttachment
} from '../src/domain/bidding-common.js';
import {
  createBidPackage,
  filterBidPackages,
  updateBidPackage
} from '../src/domain/bidding-packages.js';

const ACTIVE_USER = {
  id: 'user-1',
  fullName: 'Nguyễn Văn Minh',
  department: 'Ban Điều hành Dự án',
  active: true
};

const INACTIVE_USER = {
  id: 'user-inactive',
  fullName: 'Nhân sự đã nghỉ',
  department: 'Kinh doanh',
  active: false
};

test('T1: formatFolderPeriodVn tính đúng MM/YYYY theo UTC+7 và đệm số 0 cho tháng 1-9', () => {
  // 2026-12-31T18:00:00Z = 2027-01-01T01:00:00+07:00
  assert.equal(formatFolderPeriodVn('2026-12-31T18:00:00Z'), '01/2027');
  assert.equal(formatFolderPeriodVn('2026-05-10T09:00:00+07:00'), '05/2026');
  assert.equal(formatFolderPeriodVn('2026-12-15T10:00:00+07:00'), '12/2026');

  assert.throws(
    () => formatFolderPeriodVn('not-a-date'),
    (err) => err.code === ERROR_CODES.INVALID_INPUT && err.status === 400
  );
});

test('T1: buildBidDisplayName ghép "<baseName> – <MM/YYYY>" và không lặp hậu tố đã có', () => {
  assert.equal(
    buildBidDisplayName('Gói thầu Phúc Lộc', '12/2026'),
    'Gói thầu Phúc Lộc – 12/2026'
  );
  assert.equal(
    buildBidDisplayName('Gói thầu Phúc Lộc – 12/2026', '12/2026'),
    'Gói thầu Phúc Lộc – 12/2026'
  );
  assert.equal(
    buildBidDisplayName('Gói thầu Phúc Lộc - 12/2026', '12/2026'),
    'Gói thầu Phúc Lộc – 12/2026'
  );
});

test('T1: createBidPackage kiểm tra input, chống trùng code, xác thực user và khởi tạo 4 bước', () => {
  const created = createBidPackage(
    {
      id: 'bid-1',
      code: 'bid-202612-001',
      baseName: '  Gói thầu Phúc Lộc  ',
      createdAt: '2026-12-15T09:00:00+07:00',
      createdBy: 'user-1'
    },
    { users: [ACTIVE_USER, INACTIVE_USER], existingPackages: [] }
  );

  assert.equal(created.code, 'BID-202612-001');
  assert.equal(created.baseName, 'Gói thầu Phúc Lộc');
  assert.equal(created.folderPeriod, '12/2026');
  assert.equal(created.displayName, 'Gói thầu Phúc Lộc – 12/2026');
  assert.equal(created.overallStatus, 'step1_quoting');
  assert.equal(created.linkedProjectId, null);
  assert.equal(created.step1.sendStatus, 'chua_gui');
  assert.equal(created.step2.status, 'not_started');
  assert.equal(created.step3.requiredDocuments.length, 6);
  assert.ok(created.step3.requiredDocuments.some((d) => d.docType === 'PHAN_BO_CHI_PHI'));
  assert.equal(created.step4.signStatus, 'cho_ky');

  // Trùng code không phân biệt hoa/thường -> 409 DUPLICATE_CODE
  assert.throws(
    () =>
      createBidPackage(
        {
          code: '  BID-202612-001 ',
          baseName: 'Gói khác',
          createdAt: '2026-12-15T09:00:00+07:00',
          createdBy: 'user-1'
        },
        { users: [ACTIVE_USER], existingPackages: [created] }
      ),
    (err) => err.code === ERROR_CODES.DUPLICATE_CODE && err.status === 409
  );

  // User không tồn tại -> 404 ENTITY_NOT_FOUND
  assert.throws(
    () =>
      createBidPackage(
        {
          code: 'BID-202612-002',
          baseName: 'Gói 2',
          createdAt: '2026-12-15T09:00:00+07:00',
          createdBy: 'user-missing'
        },
        { users: [ACTIVE_USER], existingPackages: [] }
      ),
    (err) => err.code === ERROR_CODES.ENTITY_NOT_FOUND && err.status === 404
  );

  // User active: false -> 409 USER_INACTIVE
  assert.throws(
    () =>
      createBidPackage(
        {
          code: 'BID-202612-003',
          baseName: 'Gói 3',
          createdAt: '2026-12-15T09:00:00+07:00',
          createdBy: INACTIVE_USER.id
        },
        { users: [ACTIVE_USER, INACTIVE_USER], existingPackages: [] }
      ),
    (err) => err.code === ERROR_CODES.USER_INACTIVE && err.status === 409
  );

  // Thiếu/rỗng baseName -> 400 INVALID_INPUT
  assert.throws(
    () =>
      createBidPackage(
        { code: 'BID-4', baseName: '   ', createdAt: '2026-12-15T09:00:00+07:00', createdBy: 'user-1' },
        { users: [ACTIVE_USER], existingPackages: [] }
      ),
    (err) => err.code === ERROR_CODES.INVALID_INPUT && err.status === 400
  );
});

test('T1: validateDocumentAttachment chặn file nguy hiểm, quá 25MB và size <= 0', () => {
  const valid = validateDocumentAttachment(
    {
      fileName: 'Bao-gia-Phuc-Loc.docx',
      sizeBytes: 2048,
      uploadedBy: 'user-1',
      uploadedAt: '2026-12-15T10:00:00+07:00'
    },
    { step: 'STEP1', existingFiles: [], users: [ACTIVE_USER] }
  );
  assert.equal(valid.extension, '.docx');
  assert.equal(valid.version, 1);

  assert.throws(
    () =>
      validateDocumentAttachment(
        { fileName: 'virus.exe', sizeBytes: 1024, uploadedBy: 'user-1' },
        { step: 'STEP1', existingFiles: [], users: [ACTIVE_USER] }
      ),
    (err) => err.code === ERROR_CODES.INVALID_FILE_TYPE && err.status === 400
  );

  assert.throws(
    () =>
      validateDocumentAttachment(
        { fileName: 'Bao-gia.pdf', sizeBytes: MAX_FILE_SIZE_BYTES + 1, uploadedBy: 'user-1' },
        { step: 'STEP1', existingFiles: [], users: [ACTIVE_USER] }
      ),
    (err) => err.code === ERROR_CODES.FILE_TOO_LARGE && err.status === 400
  );

  assert.throws(
    () =>
      validateDocumentAttachment(
        { fileName: 'Bao-gia.pdf', sizeBytes: 0, uploadedBy: 'user-1' },
        { step: 'STEP1', existingFiles: [], users: [ACTIVE_USER] }
      ),
    (err) => err.code === ERROR_CODES.INVALID_INPUT && err.status === 400
  );
});

test('T1: updateBidPackage cập nhật baseName tự đồng bộ displayName và filterBidPackages lọc đúng', () => {
  const pkg1 = createBidPackage(
    {
      id: 'bid-1',
      code: 'BID-01',
      baseName: 'Gói Phúc Lộc',
      createdAt: '2026-12-15T09:00:00+07:00',
      createdBy: 'user-1'
    },
    { users: [ACTIVE_USER], existingPackages: [] }
  );
  const pkg2 = createBidPackage(
    {
      id: 'bid-2',
      code: 'BID-02',
      baseName: 'Gói Ba Vì',
      createdAt: '2026-11-10T09:00:00+07:00',
      createdBy: 'user-1'
    },
    { users: [ACTIVE_USER], existingPackages: [pkg1] }
  );

  const updated = updateBidPackage(pkg1, { baseName: 'Gói Phúc Lộc Mới' }, { existingPackages: [pkg1, pkg2] });
  assert.equal(updated.displayName, 'Gói Phúc Lộc Mới – 12/2026');

  const filtered = filterBidPackages([updated, pkg2], { folderPeriod: '12/2026', query: 'phúc lộc' });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 'bid-1');
});

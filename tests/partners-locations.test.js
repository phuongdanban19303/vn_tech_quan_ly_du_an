import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PARTNER_TYPES,
  LOCATION_LEVELS,
  createPartner,
  updatePartner,
  assertValidPartnerReference,
  createLocationNode,
  updateLocationNode,
  getLocationPath,
  getDescendantIds,
  isLeafLocation,
  getLeafLocations
} from '../src/domain/partners-locations.js';
import { ERROR_CODES } from '../src/domain/errors.js';

test('T2: Partner chống trùng code trong cùng type và kiểm tra đúng loại khi tham chiếu', () => {
  const contractor = createPartner(
    {
      id: 'par-1',
      code: 'vnt',
      name: 'Công ty TNHH Phát triển VN Tech',
      type: PARTNER_TYPES.CONTRACTOR,
      contacts: [{ contactName: 'Anh Minh', contactRole: 'Giám đốc', phone: '090111222' }],
      paymentAccount: 'VCB 00112233'
    },
    []
  );
  assert.equal(contractor.code, 'VNT');

  assert.throws(
    () =>
      createPartner(
        { code: ' VNT ', name: 'Trùng mã', type: PARTNER_TYPES.CONTRACTOR },
        [contractor]
      ),
    (err) => err.code === ERROR_CODES.DUPLICATE_CODE
  );

  // Cùng mã ở loại khác (SUPPLIER) thì hợp lệ
  const supplier = createPartner(
    { id: 'par-2', code: 'VNT', name: 'NCC VNT', type: PARTNER_TYPES.SUPPLIER },
    [contractor]
  );
  assert.equal(supplier.type, PARTNER_TYPES.SUPPLIER);

  assert.throws(
    () => assertValidPartnerReference('par-2', PARTNER_TYPES.INSTALLER, [contractor, supplier], 'Đội thi công'),
    (err) => err.code === ERROR_CODES.PARTNER_TYPE_MISMATCH
  );

  const inactive = updatePartner('par-2', { active: false }, [contractor, supplier]);
  assert.throws(
    () => assertValidPartnerReference('par-2', PARTNER_TYPES.SUPPLIER, [contractor, inactive], 'NCC'),
    (err) => err.code === ERROR_CODES.INVALID_INPUT
  );
});

test('T2: Cây địa điểm 4 cấp AREA -> SCHOOL -> BRANCH -> FACILITY, chống vòng lặp và lọc nút lá', () => {
  const nodes = [];
  const area = createLocationNode(
    { id: 'loc-area', projectId: 'p-1', parentId: null, code: 'XA-VH', name: 'Xã Vân Hòa', levelType: LOCATION_LEVELS.AREA },
    nodes
  );
  nodes.push(area);

  const school = createLocationNode(
    { id: 'loc-sch', projectId: 'p-1', parentId: 'loc-area', code: 'TH-VH', name: 'Trường TH Vân Hòa', levelType: LOCATION_LEVELS.SCHOOL },
    nodes
  );
  nodes.push(school);

  const branch = createLocationNode(
    {
      id: 'loc-br',
      projectId: 'p-1',
      parentId: 'loc-sch',
      code: 'TH-VH-PH2',
      name: 'Phân hiệu 2',
      levelType: LOCATION_LEVELS.BRANCH,
      contacts: [{ contactName: 'Anh Hải', contactRole: 'Hiệu phó', phone: '0387151517' }]
    },
    nodes
  );
  nodes.push(branch);

  const pointA = createLocationNode(
    { id: 'loc-a', projectId: 'p-1', parentId: 'loc-br', code: 'DIEM-A', name: 'Điểm A', levelType: LOCATION_LEVELS.FACILITY },
    nodes
  );
  nodes.push(pointA);

  const pointB = createLocationNode(
    { id: 'loc-b', projectId: 'p-1', parentId: 'loc-br', code: 'DIEM-B', name: 'Điểm B', levelType: LOCATION_LEVELS.FACILITY },
    nodes
  );
  nodes.push(pointB);

  // Chống vòng lặp: không cho đặt parentId của area thành pointA (con cháu của nó)
  assert.throws(
    () => updateLocationNode('loc-area', { parentId: 'loc-a' }, nodes),
    (err) => err.code === ERROR_CODES.LOCATION_CYCLE_DETECTED
  );

  // Chống tự làm cha của chính mình
  assert.throws(
    () => updateLocationNode('loc-br', { parentId: 'loc-br' }, nodes),
    (err) => err.code === ERROR_CODES.LOCATION_CYCLE_DETECTED
  );

  const path = getLocationPath('loc-a', nodes);
  assert.deepEqual(path.map((n) => n.id), ['loc-area', 'loc-sch', 'loc-br', 'loc-a']);

  const descendants = getDescendantIds('loc-br', nodes);
  assert.deepEqual(descendants.sort(), ['loc-a', 'loc-b']);

  assert.equal(isLeafLocation('loc-br', nodes), false);
  assert.equal(isLeafLocation('loc-a', nodes), true);

  const leaves = getLeafLocations('p-1', nodes);
  assert.deepEqual(leaves.map((n) => n.id), ['loc-a', 'loc-b']);
});

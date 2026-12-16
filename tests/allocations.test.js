import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createProject,
  createAllocation,
  updateAllocation,
  rollupEquipmentsByLocation
} from '../src/domain/allocations.js';
import { ERROR_CODES } from '../src/domain/errors.js';

const USERS = [{ id: 'u-1', fullName: 'Leader A', active: true }];
const PARTNERS = [
  { id: 'con-vnt', code: 'VNT', name: 'VN Tech', type: 'CONTRACTOR', active: true },
  { id: 'con-hs', code: 'HS', name: 'Hải Sơn', type: 'CONTRACTOR', active: true }
];
const PRODUCTS = [
  { id: 'prd-1', sku: 'BANBS01', name: 'Bàn ghế bán trú', unit: 'bộ', unitPriceVat: 2000000, active: true },
  { id: 'prd-inactive', sku: 'OLD', name: 'Hàng ngừng dùng', unit: 'Chiếc', unitPriceVat: 1000, active: false }
];
const LOCATIONS = [
  { id: 'sch-th-vh', projectId: 'proj-1', parentId: null, name: 'Trường TH Vân Hòa', levelType: 'SCHOOL', active: true },
  { id: 'br-ph2', projectId: 'proj-1', parentId: 'sch-th-vh', name: 'Phân hiệu 2', levelType: 'BRANCH', active: true },
  { id: 'fac-a', projectId: 'proj-1', parentId: 'br-ph2', name: 'Điểm A', levelType: 'FACILITY', active: true },
  { id: 'fac-b', projectId: 'proj-1', parentId: 'br-ph2', name: 'Điểm B', levelType: 'FACILITY', active: true }
];

test('T4: Tạo dự án và phân bổ thiết bị kiểm tra chặt nút lá, liên danh và số lượng', () => {
  const project = createProject(
    {
      id: 'proj-1',
      code: 'YB04',
      name: 'Gói thầu 04 Yên Bài',
      leaderId: 'u-1',
      contractorIds: ['con-vnt', 'con-hs'],
      totalBudget: 6046800000
    },
    { users: USERS, partners: PARTNERS, existingProjects: [] }
  );
  assert.equal(project.code, 'YB04');

  // Chặn sản phẩm inactive
  assert.throws(
    () =>
      createAllocation(
        { projectId: 'proj-1', productId: 'prd-inactive', totalQty: 10 },
        { project, products: PRODUCTS, locations: LOCATIONS, existingAllocations: [] }
      ),
    (err) => err.code === ERROR_CODES.INVALID_INPUT
  );

  // Chặn phân bổ vào nút cha (br-ph2 có con là fac-a, fac-b)
  assert.throws(
    () =>
      createAllocation(
        {
          projectId: 'proj-1',
          productId: 'prd-1',
          totalQty: 105,
          siteAllocations: [{ locationNodeId: 'br-ph2', qty: 105 }]
        },
        { project, products: PRODUCTS, locations: LOCATIONS, existingAllocations: [] }
      ),
    (err) => err.code === ERROR_CODES.ALLOCATION_NON_LEAF_NODE
  );

  // Chặn tổng phân bổ vượt totalQty
  assert.throws(
    () =>
      createAllocation(
        {
          projectId: 'proj-1',
          productId: 'prd-1',
          totalQty: 105,
          siteAllocations: [
            { locationNodeId: 'fac-a', qty: 70 },
            { locationNodeId: 'fac-b', qty: 40 }
          ]
        },
        { project, products: PRODUCTS, locations: LOCATIONS, existingAllocations: [] }
      ),
    (err) => err.code === ERROR_CODES.ALLOCATION_EXCEEDED
  );

  // Hợp lệ: Điểm A (66) + Điểm B (39) = 105
  const alloc = createAllocation(
    {
      id: 'alloc-1',
      projectId: 'proj-1',
      productId: 'prd-1',
      totalQty: 105,
      contractorSplits: [
        { contractorId: 'con-vnt', qty: 53 },
        { contractorId: 'con-hs', qty: 52 }
      ],
      siteAllocations: [
        { locationNodeId: 'fac-a', qty: 66, note: '4 phòng' },
        { locationNodeId: 'fac-b', qty: 39, note: '4 phòng' }
      ],
      receivedQty: 80,
      inspected: true,
      installedQty: 66
    },
    { project, products: PRODUCTS, locations: LOCATIONS, existingAllocations: [] }
  );

  // Chặn installedQty > receivedQty khi cập nhật
  assert.throws(
    () => updateAllocation('alloc-1', { installedQty: 90 }, { locations: LOCATIONS, existingAllocations: [alloc] }),
    (err) => err.code === ERROR_CODES.ALLOCATION_EXCEEDED
  );

  // Kiểm tra Roll-up tại nút lá (Điểm A = 66) và nút cha (Phân hiệu 2 = 105, Trường = 105)
  const leafRollup = rollupEquipmentsByLocation('fac-a', LOCATIONS, [alloc], PRODUCTS);
  assert.equal(leafRollup.isDirect, true);
  assert.equal(leafRollup.items[0].qty, 66);

  const branchRollup = rollupEquipmentsByLocation('br-ph2', LOCATIONS, [alloc], PRODUCTS);
  assert.equal(branchRollup.isDirect, false);
  assert.equal(branchRollup.leafCount, 2);
  assert.equal(branchRollup.items[0].qty, 105);

  const schoolRollup = rollupEquipmentsByLocation('sch-th-vh', LOCATIONS, [alloc], PRODUCTS);
  assert.equal(schoolRollup.items[0].qty, 105);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { ERROR_CODES } from '../src/domain/errors.js';
import { ORIGIN_TYPES, createProduct, updateProduct } from '../src/domain/products.js';
import {
  FULFILLMENT_STATUSES,
  createAllocation,
  createProject,
  updateAllocationClassification
} from '../src/domain/allocations.js';

const USERS = [{ id: 'user-1', fullName: 'Nguyễn Văn Minh', active: true }];

test('T1: Product hỗ trợ originType (IMPORTED/DOMESTIC_VN) và defaultRequiresInstallation (Có LĐ/Không LĐ)', () => {
  const tv = createProduct({
    id: 'prd-tv',
    sku: 'TV-65',
    name: 'Smart TV 65 inch',
    category: 'TV',
    unit: 'Chiếc',
    unitPriceVat: 15000000,
    originType: ORIGIN_TYPES.IMPORTED,
    defaultRequiresInstallation: true
  });
  assert.equal(tv.originType, 'IMPORTED');
  assert.equal(tv.defaultRequiresInstallation, true);

  const blanket = createProduct({
    id: 'prd-cm',
    sku: 'CM-01',
    name: 'Bộ chăn màn bán trú',
    category: 'KHAC',
    unit: 'Bộ',
    unitPriceVat: 450000,
    originType: ORIGIN_TYPES.DOMESTIC_VN,
    defaultRequiresInstallation: false
  }, [tv]);
  assert.equal(blanket.originType, 'DOMESTIC_VN');
  assert.equal(blanket.defaultRequiresInstallation, false);

  // Cập nhật sai originType -> 400 INVALID_ENUM_VALUE
  assert.throws(
    () => updateProduct('prd-tv', { originType: 'MARS' }, [tv, blanket]),
    (err) => err.code === ERROR_CODES.INVALID_ENUM_VALUE && err.status === 400
  );
});

test('T1: Project hỗ trợ externalCostBudget & sourceBidPackageId; Allocation kế thừa và cho đổi Có LĐ / Không LĐ', () => {
  const project = createProject(
    {
      id: 'proj-1',
      code: 'YB04',
      name: 'Yên Bài 04',
      leaderId: 'user-1',
      totalBudget: 6046800000,
      externalCostBudget: 350000000,
      sourceBidPackageId: 'bid-1'
    },
    { users: USERS }
  );
  assert.equal(project.externalCostBudget, 350000000);
  assert.equal(project.sourceBidPackageId, 'bid-1');

  assert.throws(
    () =>
      createProject(
        { code: 'NEG', name: 'Bad', leaderId: 'user-1', externalCostBudget: -1 },
        { users: USERS }
      ),
    (err) => err.code === ERROR_CODES.INVALID_INPUT && err.status === 400
  );

  const prod = createProduct({
    id: 'prd-1',
    sku: 'TV-1',
    name: 'Tivi 55 inch',
    category: 'TV',
    unit: 'Chiếc',
    unitPriceVat: 12000000,
    originType: 'IMPORTED',
    defaultRequiresInstallation: true
  });

  const alloc = createAllocation(
    { id: 'al-1', productId: 'prd-1', totalQty: 10 },
    { project, products: [prod], locations: [], existingAllocations: [] }
  );
  assert.equal(alloc.originType, 'IMPORTED');
  assert.equal(alloc.requiresInstallation, true);
  assert.equal(alloc.fulfillmentStatus, FULFILLMENT_STATUSES.PENDING_PURCHASE);

  const updated = updateAllocationClassification(
    'al-1',
    { requiresInstallation: false, originType: 'DOMESTIC_VN' },
    [alloc]
  );
  assert.equal(updated.requiresInstallation, false);
  assert.equal(updated.originType, 'DOMESTIC_VN');
});

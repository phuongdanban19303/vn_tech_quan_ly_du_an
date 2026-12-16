import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildYenBaiSeed } from '../src/seed/build-yenbai-seed.js';
import { validateStepDependencies } from '../src/domain/workflow-dag.js';
import { rollupEquipmentsByLocation } from '../src/domain/allocations.js';
import { getUserRoleAssignments } from '../src/domain/users-roles.js';

const EXCEL_PATH = path.resolve('Document/15.12 Thông tin theo dõi quản lý dự án Yên Bài 04.xlsx');

test('T8: Trích xuất đủ 86 mặt hàng từ Excel Yên Bài 04 khớp tổng giá trị 6.046.800.000 đ', () => {
  assert.equal(fs.existsSync(EXCEL_PATH), true);
  const seed = buildYenBaiSeed(EXCEL_PATH);

  assert.equal(seed.products.length, 86);

  const ybProject = seed.projects.find((p) => p.code === 'YB04');
  assert.ok(ybProject);
  assert.equal(ybProject.totalBudget, 6046800000);

  const ybAllocations = seed.allocations.filter((a) => a.projectId === ybProject.id);
  assert.equal(ybAllocations.length, 86);

  const totalQty = ybAllocations.reduce((sum, a) => sum + a.totalQty, 0);
  assert.equal(totalQty, 5354);

  const totalMoney = ybAllocations.reduce((sum, a) => sum + a.totalQty * a.unitPriceVat, 0);
  assert.equal(totalMoney, 6046800000);

  // Kiểm tra tổng tiền chia liên danh VN Tech & Hải Sơn
  const vntSplitTotal = ybAllocations.reduce((sum, a) => {
    const split = a.contractorSplits.find((s) => s.contractorId === 'par-con-vnt');
    return sum + (split ? split.qty * a.unitPriceVat : 0);
  }, 0);
  const hsSplitTotal = ybAllocations.reduce((sum, a) => {
    const split = a.contractorSplits.find((s) => s.contractorId === 'par-con-hs');
    return sum + (split ? split.qty * a.unitPriceVat : 0);
  }, 0);
  assert.equal(vntSplitTotal, 3022518100);
  assert.equal(hsSplitTotal, 3024281900);

  // Kiểm tra quy trình 10 bước hợp lệ DAG (có tuần tự và song song)
  const ybSteps = seed.steps.filter((s) => s.projectId === ybProject.id);
  assert.equal(ybSteps.length, 10);
  validateStepDependencies(ybSteps);

  // Kiểm tra roll-up tại Phân hiệu 2 TH Vân Hòa (Điểm A 66 + Điểm B 39 = 105 bàn ghế bán trú)
  const ph2ThVh = seed.locations.find((l) => l.code === 'TH-VH-PH2');
  assert.ok(ph2ThVh);
  const rollup = rollupEquipmentsByLocation(ph2ThVh.id, seed.locations, ybAllocations, seed.products);
  const banGheBanTru = rollup.items.find((item) => item.sku === 'BANBS01');
  assert.ok(banGheBanTru);
  assert.equal(banGheBanTru.qty, 105);

  // Kiểm tra có >= 2 dự án và cùng 1 nhân sự giữ vai trò khác nhau giữa các dự án/bước
  assert.equal(seed.projects.length >= 2, true);
  const assignments = getUserRoleAssignments('user-1', seed.projects, seed.steps);
  const distinctRoles = new Set(assignments.map((a) => a.roleCode));
  assert.equal(distinctRoles.size >= 2, true);
});

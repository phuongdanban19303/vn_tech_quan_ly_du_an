import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STEP_STATUSES,
  detectCycle,
  validateStepDependencies,
  computeExecutionLayers,
  canTransitionStepStatus,
  assertCanTransitionStepStatus,
  calculateStepProgress,
  calculateProjectProgress,
  isOverdue
} from '../src/domain/workflow-dag.js';
import { ERROR_CODES } from '../src/domain/errors.js';

test('T5: Phát hiện vòng lặp phụ thuộc (cycle detection) và tính tầng song song/tuần tự', () => {
  const validSteps = [
    { id: 'b1', code: 'B1', dependsOn: [], status: STEP_STATUSES.COMPLETED, progressPercent: 100 },
    { id: 'b2', code: 'B2', dependsOn: ['b1'], status: STEP_STATUSES.COMPLETED, progressPercent: 100 },
    { id: 'b3', code: 'B3', dependsOn: ['b2'], status: STEP_STATUSES.IN_PROGRESS, progressPercent: 50 },
    { id: 'b4', code: 'B4', dependsOn: ['b2'], status: STEP_STATUSES.IN_PROGRESS, progressPercent: 40 },
    { id: 'b5', code: 'B5', dependsOn: ['b3', 'b4'], status: STEP_STATUSES.NOT_STARTED, progressPercent: 0 }
  ];

  assert.equal(detectCycle(validSteps), false);
  const layers = computeExecutionLayers(validSteps);
  assert.deepEqual(
    layers.map((layer) => layer.map((s) => s.id)),
    [['b1'], ['b2'], ['b3', 'b4'], ['b5']]
  );

  // Tự phụ thuộc
  assert.throws(
    () => validateStepDependencies([{ id: 'b1', dependsOn: ['b1'] }]),
    (err) => err.code === ERROR_CODES.CYCLE_DETECTED
  );

  // Vòng lặp A -> B -> C -> A
  const cyclic = [
    { id: 'a', dependsOn: ['c'] },
    { id: 'b', dependsOn: ['a'] },
    { id: 'c', dependsOn: ['b'] }
  ];
  assert.equal(detectCycle(cyclic), true);
  assert.throws(
    () => validateStepDependencies(cyclic),
    (err) => err.code === ERROR_CODES.CYCLE_DETECTED
  );
});

test('T5: Chặn chuyển trạng thái khi bước tiên quyết chưa hoàn thành và tự tính tiến độ / quá hạn', () => {
  const steps = [
    { id: 'b1', name: 'Khảo sát', dependsOn: [], status: STEP_STATUSES.COMPLETED, progressPercent: 100, tasks: [] },
    { id: 'b2', name: 'Đặt hàng', dependsOn: ['b1'], status: STEP_STATUSES.IN_PROGRESS, progressPercent: 60, tasks: [] },
    { id: 'b3', name: 'Nhập kho', dependsOn: ['b2'], status: STEP_STATUSES.NOT_STARTED, progressPercent: 0, tasks: [] }
  ];

  const check = canTransitionStepStatus('b3', STEP_STATUSES.IN_PROGRESS, steps);
  assert.equal(check.allowed, false);
  assert.deepEqual(check.blockingStepIds, ['b2']);

  assert.throws(
    () => assertCanTransitionStepStatus('b3', STEP_STATUSES.IN_PROGRESS, steps),
    (err) => err.code === ERROR_CODES.PREREQUISITE_NOT_COMPLETED
  );

  // Bước có tasks tự tính trung bình tiến độ
  const stepWithTasks = {
    id: 'b4',
    status: STEP_STATUSES.IN_PROGRESS,
    progressPercent: 0,
    tasks: [
      { id: 't1', progressPercent: 100, status: STEP_STATUSES.COMPLETED },
      { id: 't2', progressPercent: 50, status: STEP_STATUSES.IN_PROGRESS }
    ]
  };
  assert.equal(calculateStepProgress(stepWithTasks), 75);
  assert.equal(calculateProjectProgress(steps), 53);

  assert.equal(isOverdue({ dueDate: '2026-12-10', status: STEP_STATUSES.IN_PROGRESS }, '2026-12-15'), true);
  assert.equal(isOverdue({ dueDate: '2026-12-10', status: STEP_STATUSES.COMPLETED }, '2026-12-15'), false);
});

import { describe, expect, it } from 'vitest';
import {
  ALL_WORKFLOW_STEPS,
  CONTRACT_ALLOWED_STEPS,
  RECORD_TYPES,
  getEnabledG1StepNumbers,
  getEnabledG2StepNumbers,
  getEnabledStepsForRecord,
  getNextG1OverallStatusAfter,
  hasStepRealData,
  isG1StepUnlocked,
  removeEnabledStep,
  resolveDefaultG1Step
} from './record-workflow.js';

describe('record-workflow (Dự án & Hợp đồng)', () => {
  it('mặc định Dự án đủ 8 bước, Hợp đồng mặc định 7 bước và luôn loại bỏ DT_B3', () => {
    expect(getEnabledStepsForRecord({ recordType: RECORD_TYPES.PROJECT })).toEqual(ALL_WORKFLOW_STEPS);
    expect(getEnabledStepsForRecord({ recordType: RECORD_TYPES.CONTRACT })).toEqual(CONTRACT_ALLOWED_STEPS);
    expect(getEnabledStepsForRecord({ recordType: RECORD_TYPES.CONTRACT, enabledSteps: ['DT_B1', 'DT_B3', 'DT_B4', 'B1'] })).toEqual([
      'DT_B1',
      'DT_B4',
      'B1'
    ]);
  });

  it('mở khóa nối tiếp khi Hợp đồng bỏ qua bước DT_B3 (hoặc bỏ DT_B1/DT_B2)', () => {
    const pkg = {
      recordType: 'contract',
      enabledSteps: ['DT_B1', 'DT_B2', 'DT_B4', 'B1'],
      overallStatus: 'step2_estimating',
      step1: { result: 'thanh_cong' },
      step2: { status: 'completed' },
      step3: { result: 'pending' },
      step4: { signStatus: 'cho_ky' }
    };

    expect(getEnabledG1StepNumbers(pkg)).toEqual([1, 2, 4]);
    expect(getEnabledG2StepNumbers(pkg)).toEqual([1]);
    expect(isG1StepUnlocked(pkg, 1)).toBe(true);
    expect(isG1StepUnlocked(pkg, 2)).toBe(true);
    expect(isG1StepUnlocked(pkg, 3)).toBe(false);
    expect(isG1StepUnlocked(pkg, 4)).toBe(true);
    expect(getNextG1OverallStatusAfter(pkg, 2)).toBe('step4_contracting');

    const signOnly = {
      recordType: 'contract',
      enabledSteps: ['DT_B4', 'B1'],
      overallStatus: 'step1_quoting'
    };
    expect(isG1StepUnlocked(signOnly, 4)).toBe(true);
    expect(resolveDefaultG1Step(signOnly)).toBe(4);
  });

  it('không cho phép xóa sạch toàn bộ bước và phát hiện dữ liệu thật của bước', () => {
    expect(removeEnabledStep(['DT_B4', 'B1', 'B2'], 'B2', 'contract')).toEqual(['DT_B4', 'B1']);
    expect(() => removeEnabledStep(['B1'], 'B1', 'contract')).toThrow(/ít nhất 1 bước/i);
    expect(hasStepRealData('B1', { procurements: [{ id: 'p1' }] })).toBe(true);
    expect(hasStepRealData('B2', { deliveries: [] })).toBe(false);
    expect(hasStepRealData('DT_B4', { bidPackage: { step4: { signStatus: 'da_ky' } } })).toBe(true);
  });
});

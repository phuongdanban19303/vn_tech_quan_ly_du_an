import { describe, expect, it } from 'vitest';
import { generateMonthlyCode, generateSequentialCode } from './codeGenerator.js';

describe('codeGenerator: tự sinh mã tăng dần không trùng', () => {
  it('tạo mã bắt đầu từ 001 khi danh sách rỗng hoặc null', () => {
    expect(generateSequentialCode('SP', [])).toBe('SP-001');
    expect(generateSequentialCode('DT', null)).toBe('DT-001');
  });

  it('bỏ qua mã không đúng prefix và lấy số lớn nhất + 1', () => {
    const existing = ['SP-001', 'SP-009', 'OTHER-999', 'sp-004', null, ''];
    expect(generateSequentialCode('SP', existing)).toBe('SP-010');
  });

  it('sinh mã theo tháng YYYYMM chuẩn xác', () => {
    const fixedDate = new Date('2026-12-23T08:00:00+07:00');
    expect(generateMonthlyCode('DA', ['DA-202611-009', 'DA-202612-002'], fixedDate)).toBe('DA-202612-003');
    expect(generateMonthlyCode('GT', [], fixedDate)).toBe('GT-202612-001');
  });

  it('ném lỗi khi prefix rỗng', () => {
    expect(() => generateSequentialCode('', [])).toThrow();
  });
});

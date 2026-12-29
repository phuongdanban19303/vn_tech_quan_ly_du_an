import { describe, expect, it } from 'vitest';
import { formatProcurementOrderTitle } from './fulfillment-procurement.js';

describe('formatProcurementOrderTitle — Đặt tiêu đề Đơn nhập mua theo Tên hàng hóa', () => {
  it('đặt tiêu đề cho đơn 1 mặt hàng', () => {
    expect(formatProcurementOrderTitle([{ productName: 'Tivi 65 inch' }])).toBe(
      'Đơn đặt Tivi 65 inch'
    );
  });

  it('đặt tiêu đề cho đơn 2-3 mặt hàng liệt kê đủ tên hàng hóa', () => {
    expect(
      formatProcurementOrderTitle([
        { productName: 'Tivi 65 inch' },
        { productName: 'Tivi 85 inch' },
        { productName: 'Giá treo tivi' }
      ])
    ).toBe('Đơn đặt Tivi 65 inch, Tivi 85 inch, Giá treo tivi');
  });

  it('rút gọn khi đơn có trên 3 mặt hàng', () => {
    expect(
      formatProcurementOrderTitle([
        { productName: 'Bàn cho trẻ' },
        { productName: 'Ghế cho trẻ' },
        { productName: 'Tủ đựng chăn' },
        { productName: 'Bảng trượt chống lóa' }
      ])
    ).toBe('Đơn đặt Bàn cho trẻ, Ghế cho trẻ & 2 mặt hàng khác');
  });

  it('trả về chuỗi rỗng khi đầu vào null, undefined hoặc rỗng', () => {
    expect(formatProcurementOrderTitle(null)).toBe('');
    expect(formatProcurementOrderTitle(undefined)).toBe('');
    expect(formatProcurementOrderTitle([])).toBe('');
    expect(formatProcurementOrderTitle([null, { productName: '  ' }])).toBe('');
  });
});

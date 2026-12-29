import { describe, expect, it } from 'vitest';
import {
  formatProcurementOrderTitle,
  formatDeliveryOrderTitle,
  formatConstructionTaskTitle
} from './fulfillment-procurement.js';

describe('formatProcurementOrderTitle — Bước 1: Đặt tiêu đề Đơn nhập mua', () => {
  it('đặt tiêu đề cho đơn 1 mặt hàng kèm ngày đặt dd/MM/yyyy', () => {
    expect(
      formatProcurementOrderTitle([{ productName: 'Tivi 65 inch' }], '2026-12-29')
    ).toBe('Đơn nhập mua Tivi 65 inch - 29/12/2026');
  });

  it('đặt tiêu đề cho đơn 2-3 mặt hàng liệt kê đủ tên hàng hóa và ngày đặt', () => {
    expect(
      formatProcurementOrderTitle(
        [
          { productName: 'Tivi 65 inch' },
          { productName: 'Tivi 85 inch' },
          { productName: 'Giá treo tivi' }
        ],
        '2026-12-29T08:30:00+07:00'
      )
    ).toBe('Đơn nhập mua Tivi 65 inch, Tivi 85 inch, Giá treo tivi - 29/12/2026');
  });

  it('rút gọn khi đơn có trên 3 mặt hàng và không chèn số lượng vào tiêu đề', () => {
    expect(
      formatProcurementOrderTitle(
        [
          { productName: 'Bàn cho trẻ', qty: 10 },
          { productName: 'Ghế cho trẻ', qty: 20 },
          { productName: 'Tủ đựng chăn', qty: 5 },
          { productName: 'Bảng trượt chống lóa', qty: 2 }
        ],
        '2026-12-12'
      )
    ).toBe('Đơn nhập mua Bàn cho trẻ, Ghế cho trẻ & 2 mặt hàng khác - 12/12/2026');
  });

  it('bỏ qua ngày nếu orderedAt rỗng hoặc không hợp lệ', () => {
    expect(formatProcurementOrderTitle([{ productName: 'Tivi 65 inch' }], '')).toBe(
      'Đơn nhập mua Tivi 65 inch'
    );
    expect(formatProcurementOrderTitle([{ productName: 'Tivi 65 inch' }], null)).toBe(
      'Đơn nhập mua Tivi 65 inch'
    );
    expect(formatProcurementOrderTitle([{ productName: 'Tivi 65 inch' }], 'invalid-date')).toBe(
      'Đơn nhập mua Tivi 65 inch'
    );
  });

  it('trả về chuỗi rỗng khi đầu vào items null, undefined hoặc rỗng', () => {
    expect(formatProcurementOrderTitle(null, '2026-12-29')).toBe('');
    expect(formatProcurementOrderTitle(undefined, '2026-12-29')).toBe('');
    expect(formatProcurementOrderTitle([], '2026-12-29')).toBe('');
    expect(formatProcurementOrderTitle([null, { productName: '  ' }], '2026-12-29')).toBe('');
  });
});

describe('formatDeliveryOrderTitle — Bước 2: Đặt tiêu đề Đợt Giao nhận', () => {
  it('tạo tiêu đề đầy đủ theo mẫu Đợt K - Giao nhận SP - Đặt mua ngày - Mua bởi (không kèm số lượng/điểm giao)', () => {
    expect(
      formatDeliveryOrderTitle({
        items: [{ productName: 'Tivi 65 inch', totalDeliveredQty: 14 }],
        waveNumber: 1,
        orderedAt: '2026-12-29',
        buyerName: 'Thu Vân'
      })
    ).toBe('Đợt 1 - Giao nhận Tivi 65 inch - Đặt mua ngày 29/12/2026 - Mua bởi: Thu Vân');
  });

  it('rút gọn khi giao nhận nhiều hơn 3 mặt hàng và dùng đúng số đợt', () => {
    expect(
      formatDeliveryOrderTitle({
        items: [
          { productName: 'Chảo inox' },
          { productName: 'Nồi nấu 50L' },
          { productName: 'Thớt nhựa' },
          { productName: 'Muôi canh' }
        ],
        waveNumber: 2,
        orderedAt: '2026-12-12',
        buyerName: 'Ngọc Điệp'
      })
    ).toBe(
      'Đợt 2 - Giao nhận Chảo inox, Nồi nấu 50L & 2 mặt hàng khác - Đặt mua ngày 12/12/2026 - Mua bởi: Ngọc Điệp'
    );
  });

  it('bỏ qua phần thiếu nếu chưa có ngày đặt mua hoặc người mua ở Bước 1', () => {
    expect(
      formatDeliveryOrderTitle({
        items: [{ productName: 'Tủ sấy bát' }],
        waveNumber: 1,
        orderedAt: '',
        buyerName: ''
      })
    ).toBe('Đợt 1 - Giao nhận Tủ sấy bát');
  });

  it('trả về chuỗi rỗng khi thiếu payload hoặc danh sách sản phẩm rỗng', () => {
    expect(formatDeliveryOrderTitle(null)).toBe('');
    expect(formatDeliveryOrderTitle({})).toBe('');
    expect(formatDeliveryOrderTitle({ items: [], waveNumber: 1 })).toBe('');
  });
});

describe('formatConstructionTaskTitle — Bước 3: Đặt tiêu đề Phiếu thi công lắp đặt', () => {
  it('tạo tiêu đề Lắp đặt <Tên SP> tại <Tên điểm lắp đặt> không chèn số lượng', () => {
    expect(
      formatConstructionTaskTitle({
        items: [
          { productName: 'Tivi 65 inch', qty: 6 },
          { productName: 'Giá treo tivi', qty: 6 }
        ],
        locationName: 'MN Vân Hòa'
      })
    ).toBe('Lắp đặt Tivi 65 inch, Giá treo tivi tại MN Vân Hòa');
  });

  it('rút gọn khi lắp đặt trên 3 mặt hàng và bỏ "tại ..." nếu chưa chọn điểm', () => {
    expect(
      formatConstructionTaskTitle({
        items: [
          { productName: 'Bàn GV' },
          { productName: 'Ghế GV' },
          { productName: 'Tủ tài liệu' },
          { productName: 'Bảng từ' }
        ],
        locationName: 'MN Yên Bài B'
      })
    ).toBe('Lắp đặt Bàn GV, Ghế GV & 2 mặt hàng khác tại MN Yên Bài B');

    expect(
      formatConstructionTaskTitle({
        items: [{ productName: 'Tủ cấp đông' }],
        locationName: ''
      })
    ).toBe('Lắp đặt Tủ cấp đông');
  });

  it('trả về chuỗi rỗng khi đầu vào null hoặc không có sản phẩm hợp lệ', () => {
    expect(formatConstructionTaskTitle(null)).toBe('');
    expect(formatConstructionTaskTitle({ items: [], locationName: 'MN Vân Hòa' })).toBe('');
  });
});

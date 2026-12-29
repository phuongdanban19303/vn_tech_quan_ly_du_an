import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AuthProvider } from '../contexts/AuthContext.jsx';
import { FileViewerProvider } from '../contexts/FileViewerContext.jsx';
import Step1ProcurementPanel from '../components/Fulfillment/Step1ProcurementPanel.jsx';
import {
  buildProcurementItemsTemplateRows,
  parseProcurementItemsRows
} from '../domain/excel-bulk-import.js';

const LEADER = { id: 'u1', fullName: 'Nguyễn Văn Minh', systemRole: 'LEADER', active: true };
const STAFF_A = { id: 'u2', fullName: 'Ông A', systemRole: 'STAFF', active: true };
const USERS = [LEADER, STAFF_A];

const PROJECT = { id: 'proj-1', code: 'YB04', name: 'Yên Bài 04' };
const PARTNERS = [
  {
    id: 'sup-1',
    code: 'SS',
    name: 'Samsung VN',
    type: 'SUPPLIER',
    contacts: [
      { contactName: 'Chị Hoa', contactRole: 'CO_CQ', phone: '0919888777' }
    ],
    active: true
  }
];
const LOCATIONS = [
  { id: 'loc-a', projectId: 'proj-1', parentId: null, code: 'DA', name: 'Điểm trường A', levelType: 'FACILITY', active: true }
];
const PRODUCTS = [
  { id: 'p-tv', sku: 'TV-65', name: 'Smart Tivi 65 inch', unit: 'Chiếc', unitPriceVat: 14500000, originType: 'IMPORTED', defaultRequiresInstallation: true, active: true },
  { id: 'p-bg', sku: 'BG-01', name: 'Bàn ghế học sinh', unit: 'Bộ', unitPriceVat: 1200000, originType: 'DOMESTIC_VN', defaultRequiresInstallation: true, active: true }
];
const ALLOCATIONS = [
  { id: 'a-tv', projectId: 'proj-1', productId: 'p-tv', totalQty: 100, unitPriceVat: 14500000, originType: 'IMPORTED', requiresInstallation: true }
];

function wrap(ui, actor = LEADER) {
  return (
    <AuthProvider currentUser={actor}>
      <FileViewerProvider onOpenFile={() => {}}>
        {ui}
      </FileViewerProvider>
    </AuthProvider>
  );
}

describe('SPEC-013 F5: Step1ProcurementPanel Purchase Orders, Pricing, 2 Views & 3 Destination Cases', () => {
  it('allows Leader to create a multi-item PO with TH1 Direct-to-Site, custom qty/unitPrice and computes totalAmount', async () => {
    const onCreateProcurement = vi.fn().mockResolvedValue({});

    render(
      wrap(
        <Step1ProcurementPanel
          project={PROJECT}
          procurements={[]}
          allocations={ALLOCATIONS}
          products={PRODUCTS}
          partners={PARTNERS}
          locations={LOCATIONS}
          users={USERS}
          onCreateProcurement={onCreateProcurement}
          onUpdateProcurement={vi.fn()}
          onAddProcurementFile={vi.fn()}
        />
      )
    );

    fireEvent.click(screen.getByRole('button', { name: /Tạo đơn nhập mua/i }));

    // Địa điểm giao hàng 3 trường hợp (mặc định TH1: điểm lá đầu tiên loc-a: Điểm trường A)
    expect(screen.getByText(/Địa điểm Nhà cung cấp bàn giao hàng \(3 trường hợp\)/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /TH1: Điểm lắp đặt/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /TH2: Kho Công ty/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /TH3: Điểm tập kết khác/i })).toBeInTheDocument();

    // Danh sách sản phẩm mặc định đóng gọn, bấm vào mới xổ ra
    expect(screen.queryByLabelText('Chọn TV-65')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Chọn Mặt hàng từ Danh mục/i }));

    // Pick TV-65 and set qty=80, unitPrice=14000000 + per-product tax, docs, warranty
    fireEvent.click(screen.getByLabelText('Chọn TV-65'));
    expect(screen.queryByText(/Hồ sơ \/ Giấy tờ NCC cung cấp/i)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Số lượng TV-65'), { target: { value: '80' } });
    fireEvent.change(screen.getByLabelText('Đơn giá TV-65'), { target: { value: '14000000' } });
    fireEvent.change(screen.getByLabelText('Thuế TV-65'), { target: { value: 'TRUC_TIEP' } });
    fireEvent.click(screen.getByLabelText('HĐ đầu vào TV-65'));
    fireEvent.click(screen.getByLabelText('CO-CQ TV-65'));
    fireEvent.click(screen.getByLabelText('Bảo hành TV-65'));

    // Submit form (modal submit button has exact text "Tạo Đơn nhập mua")
    fireEvent.click(screen.getByRole('button', { name: /^Tạo Đơn nhập mua$/ }));

    await waitFor(() => {
      expect(onCreateProcurement).toHaveBeenCalledTimes(1);
    });
    const payload = onCreateProcurement.mock.calls[0][0];
    expect(payload.deliveryDestinationType).toBe('DIRECT_TO_SITE');
    expect(payload.destinationLocationNodeId).toBe('loc-a');
    expect(payload.items).toHaveLength(1);
    expect(payload.items[0].productId).toBe('p-tv');
    expect(payload.items[0].qty).toBe(80);
    expect(payload.items[0].unitPrice).toBe(14000000);
    expect(payload.items[0].lineTotal).toBe(1120000000);
    expect(payload.items[0].taxType).toBe('TRUC_TIEP');
    expect(payload.items[0].expectedDocTypes).toEqual(['HD_VAO', 'CO_CQ']);
    expect(payload.items[0].hasWarranty).toBe(true);
  });

  it('parses per-product tax (VAT / TT / blank=no tax), merged CO-CQ, and warranty from Step 1 Excel template rows', () => {
    const templateRows = buildProcurementItemsTemplateRows(PRODUCTS);
    expect(templateRows[0]).toEqual([
      'Mã SP (SKU)',
      'Tên sản phẩm',
      'ĐVT',
      'Số lượng đặt mua',
      'Đơn giá nhập (đ)',
      'Thuế NCC (VAT / TT)',
      'Hóa đơn đầu vào',
      'CO-CQ',
      'Giấy CN xuất xưởng',
      'Có bảo hành'
    ]);

    const uploadRows = [
      templateRows[0],
      ['TV-65', 'Smart Tivi 65 inch', 'Chiếc', 10, 14500000, 'VAT', 'x', 'x', '', 'Có'],
      ['BG-01', 'Bàn ghế học sinh', 'Bộ', 5, 1200000, 'TT', '', '', 'x', ''],
      ['TV-65', 'Smart Tivi 65 inch', 'Chiếc', 2, 14500000, '', '', '', '', '']
    ];
    const parsed = parseProcurementItemsRows(uploadRows, PRODUCTS, ALLOCATIONS);
    expect(parsed.errorRows).toHaveLength(0);
    expect(parsed.validItems).toHaveLength(3);
    expect(parsed.validItems[0].taxType).toBe('VAT');
    expect(parsed.validItems[0].expectedDocTypes).toEqual(['HD_VAO', 'CO_CQ']);
    expect(parsed.validItems[0].hasWarranty).toBe(true);
    expect(parsed.validItems[1].taxType).toBe('TRUC_TIEP');
    expect(parsed.validItems[1].expectedDocTypes).toEqual(['GTCNXX']);
    expect(parsed.validItems[1].hasWarranty).toBe(false);
    expect(parsed.validItems[2].taxType).toBe('KHONG_CO');
  });

  it('shows Product Summary view with shortage comparison and lets STAFF view unit prices of other assignees', async () => {
    const procurements = [
      {
        id: 'po-1',
        projectId: 'proj-1',
        code: 'NM-01',
        batchName: 'Đơn Minh 80 TV',
        assigneeId: 'u1',
        assigneeRole: 'NGUOI_MUA_HANG',
        supplierId: 'sup-1',
        orderedAt: '2026-12-17',
        supplierPromisedAt: '2026-12-20',
        status: 'ordered',
        deliveryDestinationType: 'DIRECT_TO_SITE',
        destinationLocationNodeId: 'loc-a',
        routeNote: 'Giao cổng chính',
        note: 'Ghi chú test đơn 01',
        totalAmount: 1120000000,
        items: [{
          productId: 'p-tv',
          sku: 'TV-65',
          productName: 'Smart Tivi 65 inch',
          unit: 'Chiếc',
          qty: 80,
          unitPrice: 14000000,
          lineTotal: 1120000000,
          taxType: 'VAT',
          expectedDocTypes: ['HD_VAO', 'CO_CQ', 'KHAC'],
          hasWarranty: true
        }],
        documents: []
      },
      {
        id: 'po-2',
        projectId: 'proj-1',
        code: 'NM-02',
        batchName: 'Đơn Ông A 10 TV',
        assigneeId: 'u2',
        assigneeRole: 'NGUOI_MUA_HANG',
        supplierId: 'sup-1',
        orderedAt: '2026-12-17',
        status: 'ordered',
        deliveryDestinationType: 'COMPANY_WAREHOUSE',
        hubLocationNote: 'Kho chính Công ty',
        totalAmount: 145000000,
        items: [{ productId: 'p-tv', sku: 'TV-65', productName: 'Smart Tivi 65 inch', unit: 'Chiếc', qty: 10, unitPrice: 14500000, lineTotal: 145000000 }],
        documents: []
      }
    ];

    // Render as STAFF_A (u2): can STILL see Leader's unit price & total amount (1.120.000.000 đ)
    const onAddProcurementFile = vi.fn().mockResolvedValue({});
    render(
      wrap(
        <Step1ProcurementPanel
          project={PROJECT}
          procurements={procurements}
          allocations={ALLOCATIONS}
          products={PRODUCTS}
          partners={PARTNERS}
          locations={LOCATIONS}
          users={USERS}
          onCreateProcurement={vi.fn()}
          onUpdateProcurement={vi.fn()}
          onAddProcurementFile={onAddProcurementFile}
        />,
        STAFF_A
      )
    );

    expect(screen.getAllByText(/1\.120\.000\.000 đ/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Địa điểm giao hàng: Điểm trường A/i)).toBeInTheDocument();
    expect(screen.getByText(/Địa điểm giao hàng: Kho chính Công ty/i)).toBeInTheDocument();
    expect(screen.getByText(/20\/12\/2026/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Chốt Đã bàn giao/i })).not.toBeInTheDocument();

    // Mặt ngoài card chỉ giữ thông tin gọn (Địa điểm giao hàng, NCC hẹn giao, Phụ trách mua hàng); bỏ cụm note tài liệu/LĐ ở ngoài
    expect(screen.getAllByText(/Phụ trách mua hàng/i).length).toBeGreaterThan(0);
    expect(screen.queryByText('1 HĐ vào')).not.toBeInTheDocument();
    expect(screen.queryByText('1 CO-CQ')).not.toBeInTheDocument();
    expect(screen.queryByText('1 Có BH')).not.toBeInTheDocument();
    expect(screen.queryByText('1 Có LĐ')).not.toBeInTheDocument();
    expect(screen.queryByText(/1 Khác/i)).not.toBeInTheDocument();

    // Mặc định phần chi tiết giữa card đóng gọn trong dropdown
    expect(screen.queryByText(/Ghi chú test đơn 01/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Chi tiết mặt hàng trong đơn/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: /Thành tiền/i })).not.toBeInTheDocument();

    // Bấm mở dropdown của đơn NM-01 -> hiện phần NCC (kèm SĐT CO, CQ), Ghi chú và 2 thanh gập con
    fireEvent.click(screen.getByRole('button', { name: /Mở chi tiết đơn NM-01/i }));
    expect(screen.getByText(/0919888777/)).toBeInTheDocument();
    expect(screen.getByText(/Ghi chú test đơn 01/i)).toBeInTheDocument();
    expect(screen.getByText(/17\/12\/2026/)).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: /Thành tiền/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: /Chi tiết mặt hàng trong đơn/i })[0]);
    expect(screen.getByRole('columnheader', { name: /Thành tiền/i })).toBeInTheDocument();

    // Bấm nút icon mắt Xem chi tiết -> mở Popup hiển thị đủ SĐT CO, CQ (NCC), Thuế, HĐ vào, CO-CQ, CN xuất xưởng, Bảo hành
    fireEvent.click(screen.getByRole('button', { name: /Xem chi tiết đơn NM-01/i }));
    const detailDialog = screen.getByRole('dialog', { name: /Chi tiết Đơn nhập mua NM-01/i });
    expect(within(detailDialog).getByText(/Chi tiết Đơn nhập mua — NM-01/i)).toBeInTheDocument();
    expect(within(detailDialog).getByText(/SĐT CO, CQ \(NCC\):/i)).toBeInTheDocument();
    expect(within(detailDialog).getByText(/Chị Hoa \(0919888777\)/i)).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /HĐ đầu vào/i })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /CO - CQ/i })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /CN xuất xưởng/i })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /Bảo hành/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Đóng$/i }));
    expect(screen.queryByText(/Chi tiết Đơn nhập mua — NM-01/i)).not.toBeInTheDocument();

    // Mở chi tiết đơn NM-02 (việc của STAFF_A) -> hiển thị đầy đủ Tải file / Thư mục / Đã nhận ngay trong Popup
    fireEvent.click(screen.getByRole('button', { name: /Xem chi tiết đơn NM-02/i }));
    expect(screen.getAllByText(/Chưa nhận chứng từ/i).length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole('button', { name: /Đã nhận/i })[0]);
    await waitFor(() => {
      expect(onAddProcurementFile).toHaveBeenCalledTimes(1);
    });
    fireEvent.click(screen.getByRole('button', { name: /^Đóng$/i }));

    // Switch to View 2: Tổng hợp theo Mặt hàng -> shows Định mức 100, Đã mua 90, Thiếu 10, Minh 80 + Ông A 10
    fireEvent.click(screen.getByRole('button', { name: /Tổng hợp theo Mặt hàng/i }));
    expect(screen.getByText(/Thiếu 10/i)).toBeInTheDocument();
    expect(screen.getByText(/Nguyễn Văn Minh/i)).toBeInTheDocument();
    expect(screen.getByText(/Ông A/i)).toBeInTheDocument();
    expect(screen.getAllByText(/1\.265\.000\.000 đ/i).length).toBeGreaterThan(0);
  });
});

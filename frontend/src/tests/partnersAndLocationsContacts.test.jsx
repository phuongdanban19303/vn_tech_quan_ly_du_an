import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AuthProvider } from '../contexts/AuthContext.jsx';
import PartnersPage from '../pages/PartnersPage.jsx';
import LocationsPage from '../pages/LocationsPage.jsx';
import {
  PARTNER_CONTACT_TYPES,
  LOCATION_CONTACT_TYPES,
  splitPartnerContacts,
  splitLocationContacts
} from '../domain/partners-locations.js';

const LEADER = { id: 'u1', fullName: 'Admin', systemRole: 'LEADER', role: 'LEADER', active: true };

function wrap(ui) {
  return <AuthProvider currentUser={LEADER}>{ui}</AuthProvider>;
}

describe('Partners & Locations Multi-Contact Configuration', () => {
  it('splitPartnerContacts & splitLocationContacts separate roles and treat legacy un-typed Partner contacts as managers', () => {
    const pSplit = splitPartnerContacts([
      { contactName: 'Anh Nam', phone: '0901' },
      { contactName: 'Lái xe A', contactRole: PARTNER_CONTACT_TYPES.DRIVER, phone: '0902' },
      { contactName: 'Lái xe B', contactRole: PARTNER_CONTACT_TYPES.DRIVER, phone: '0903' },
      { contactName: 'Chị Hoa', contactRole: PARTNER_CONTACT_TYPES.CO_CQ, phone: '0904' }
    ]);
    expect(pSplit.managers).toHaveLength(1);
    expect(pSplit.drivers).toHaveLength(2);
    expect(pSplit.coCqs).toHaveLength(1);
    expect(pSplit.coCqs[0].phone).toBe('0904');

    const lSplit = splitLocationContacts([
      { contactName: 'Cô Hiệu trưởng', contactRole: LOCATION_CONTACT_TYPES.MANAGER, phone: '0911' },
      { contactName: 'Bác Bảo vệ 1', contactRole: LOCATION_CONTACT_TYPES.RECEIVER, phone: '0922' },
      { contactName: 'Bác Bảo vệ 2', contactRole: LOCATION_CONTACT_TYPES.RECEIVER, phone: '0933' }
    ]);
    expect(lSplit.managers).toHaveLength(1);
    expect(lSplit.receivers).toHaveLength(2);
  });

  it('PartnersPage displays CARRIER tab and saves multi-person manager & driver contacts (no job title)', async () => {
    const onAddPartner = vi.fn().mockResolvedValue({});
    const partners = [
      {
        id: 'sup-1',
        type: 'SUPPLIER',
        code: 'NCC-01',
        name: 'Công ty Sony VN',
        contacts: [{ contactName: 'Anh Nam', contactRole: 'MANAGER', phone: '0904556677' }],
        active: true
      }
    ];

    render(
      wrap(
        <PartnersPage
          partners={partners}
          searchQuery=""
          onAddPartner={onAddPartner}
          onEditPartner={vi.fn()}
          onBulkImportPartners={vi.fn()}
        />
      )
    );

    // 4th CARRIER tab exists
    expect(screen.getByRole('button', { name: /Đơn vị \/ Người vận chuyển/i })).toBeInTheDocument();

    // Switch to SUPPLIER and open create modal
    fireEvent.click(screen.getByRole('button', { name: /Nhà cung cấp \/ Hãng SX/i }));
    fireEvent.click(screen.getByRole('button', { name: /Thêm đối tác mới/i }));

    // Fill Partner code & name (code is auto-generated, fill name required field)
    const nameInput = document.querySelectorAll('form input[required]')[1];
    fireEvent.change(nameInput, { target: { value: 'NCC Thiết bị A' } });

    // Add 3 drivers (>2 people)
    const addDriverBtn = screen.getByRole('button', { name: /Thêm người vận chuyển/i });
    fireEvent.click(addDriverBtn);
    fireEvent.click(addDriverBtn);
    fireEvent.click(addDriverBtn);

    fireEvent.change(screen.getByLabelText('Người vận chuyển / Lái xe - Tên 1'), { target: { value: 'Tài xế 1' } });
    fireEvent.change(screen.getByLabelText('Người vận chuyển / Lái xe - SĐT 1'), { target: { value: '098111' } });
    fireEvent.change(screen.getByLabelText('Người vận chuyển / Lái xe - Tên 2'), { target: { value: 'Tài xế 2' } });
    fireEvent.change(screen.getByLabelText('Người vận chuyển / Lái xe - SĐT 2'), { target: { value: '098222' } });
    fireEvent.change(screen.getByLabelText('Người vận chuyển / Lái xe - Tên 3'), { target: { value: 'Tài xế 3' } });
    fireEvent.change(screen.getByLabelText('Người vận chuyển / Lái xe - SĐT 3'), { target: { value: '098333' } });

    // Add CO, CQ contact (phone-only works cleanly with default name)
    fireEvent.click(screen.getByRole('button', { name: /Thêm SĐT CO, CQ/i }));
    fireEvent.change(screen.getByLabelText('Người phụ trách / SĐT CO, CQ - SĐT 1'), { target: { value: '0977888999' } });

    fireEvent.click(screen.getByRole('button', { name: /Lưu đối tác/i }));

    await waitFor(() => expect(onAddPartner).toHaveBeenCalledTimes(1));
    const savedContacts = onAddPartner.mock.calls[0][0].contacts;
    const savedDrivers = savedContacts.filter((c) => c.contactRole === PARTNER_CONTACT_TYPES.DRIVER);
    const savedCoCqs = savedContacts.filter((c) => c.contactRole === PARTNER_CONTACT_TYPES.CO_CQ);
    expect(savedDrivers).toHaveLength(3);
    expect(savedDrivers.map((d) => d.contactName)).toEqual(['Tài xế 1', 'Tài xế 2', 'Tài xế 3']);
    expect(savedCoCqs).toHaveLength(1);
    expect(savedCoCqs[0].phone).toBe('0977888999');
  });

  it('LocationsPage allows editing a location node and saving multi-person MANAGER & RECEIVER contacts', async () => {
    const onEditLocation = vi.fn().mockResolvedValue({});
    const project = { id: 'proj-1', code: 'DA-01', name: 'Dự án Yên Bài' };
    const locations = [
      {
        id: 'loc-1',
        projectId: 'proj-1',
        code: 'TR-01',
        name: 'Trường cấp 1 yên bài',
        levelType: 'FACILITY',
        active: true,
        contacts: [
          { contactName: 'Cô Hiệu trưởng Lan', contactRole: 'MANAGER', phone: '0911111111' }
        ]
      }
    ];

    render(
      wrap(
        <LocationsPage
          project={project}
          locations={locations}
          allocations={[]}
          products={[]}
          deliveries={[]}
          constructions={[]}
          onAddLocation={vi.fn()}
          onEditLocation={onEditLocation}
          onBulkImportLocations={vi.fn()}
        />
      )
    );

    // Selected node shows existing MANAGER contact and Chỉnh sửa button
    expect(screen.getByText(/Cô Hiệu trưởng Lan/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Chỉnh sửa/i }));
    expect(screen.getByText(/Chỉnh sửa địa điểm: Trường cấp 1 yên bài/i)).toBeInTheDocument();

    // Add 2 receiver contacts
    const addReceiverBtn = screen.getByRole('button', { name: /Thêm người tiếp nhận/i });
    fireEvent.click(addReceiverBtn);
    fireEvent.click(addReceiverBtn);

    fireEvent.change(screen.getByLabelText('Người tiếp nhận bàn giao (VD: Bảo vệ, Cô giáo) - Tên 1'), { target: { value: 'Bác Bảo Vệ Hùng' } });
    fireEvent.change(screen.getByLabelText('Người tiếp nhận bàn giao (VD: Bảo vệ, Cô giáo) - SĐT 1'), { target: { value: '0977888999' } });
    fireEvent.change(screen.getByLabelText('Người tiếp nhận bàn giao (VD: Bảo vệ, Cô giáo) - Tên 2'), { target: { value: 'Cô Giáo Mai' } });
    fireEvent.change(screen.getByLabelText('Người tiếp nhận bàn giao (VD: Bảo vệ, Cô giáo) - SĐT 2'), { target: { value: '0966555444' } });

    fireEvent.click(screen.getByRole('button', { name: /Lưu địa điểm/i }));

    await waitFor(() => expect(onEditLocation).toHaveBeenCalledTimes(1));
    expect(onEditLocation.mock.calls[0][0]).toBe('loc-1');
    const savedContacts = onEditLocation.mock.calls[0][1].contacts;
    expect(savedContacts.filter((c) => c.contactRole === LOCATION_CONTACT_TYPES.MANAGER)).toHaveLength(1);
    expect(savedContacts.filter((c) => c.contactRole === LOCATION_CONTACT_TYPES.RECEIVER)).toHaveLength(2);
  });
});

import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import LocationTreeSelect from './LocationTreeSelect.jsx';

const SAMPLE_LOCATIONS = [
  { id: 'loc-area', projectId: 'p-1', parentId: null, code: 'XA-VH', name: 'Xã Vân Hòa', levelType: 'AREA', active: true },
  { id: 'loc-sch', projectId: 'p-1', parentId: 'loc-area', code: 'TH-VH', name: 'Trường Tiểu học Vân Hòa', levelType: 'SCHOOL', active: true },
  { id: 'loc-br', projectId: 'p-1', parentId: 'loc-sch', code: 'TH-VH-PH2', name: 'Phân hiệu 2 – TH Vân Hòa', levelType: 'BRANCH', active: true },
  { id: 'loc-a', projectId: 'p-1', parentId: 'loc-br', code: 'TH-VH-A', name: 'Điểm A (4 phòng)', levelType: 'FACILITY', active: true },
  { id: 'loc-b', projectId: 'p-1', parentId: 'loc-br', code: 'TH-VH-B', name: 'Điểm B (4 phòng)', levelType: 'FACILITY', active: true }
];

describe('LocationTreeSelect', () => {
  it('hiển thị đường dẫn phân cấp khi đã chọn, hỗ trợ tìm nhanh và chọn cấp bất kỳ', () => {
    const onChange = vi.fn();
    render(
      <LocationTreeSelect
        locations={SAMPLE_LOCATIONS}
        value="loc-a"
        onChange={onChange}
        ariaLabel="Điểm triển khai"
      />
    );

    const trigger = screen.getByRole('button', { name: /Điểm triển khai/i });
    expect(trigger.textContent).toMatch(/Xã Vân Hòa › Trường Tiểu học Vân Hòa › Phân hiệu 2 – TH Vân Hòa › Điểm A \(4 phòng\)/i);

    fireEvent.click(trigger);
    expect(screen.queryByText('Khu vực')).not.toBeInTheDocument();
    expect(screen.queryByText('Trường')).not.toBeInTheDocument();
    expect(screen.queryByText('Phân hiệu')).not.toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(/Tìm theo xã, trường, phân hiệu, điểm/i);
    fireEvent.change(searchInput, { target: { value: 'Điểm B' } });

    // Giữ lại nhánh cha và nút Điểm B, ẩn Điểm A
    expect(screen.getByText('Phân hiệu 2 – TH Vân Hòa')).toBeInTheDocument();
    expect(screen.getByText('Điểm B (4 phòng)')).toBeInTheDocument();
    expect(screen.queryByText('Điểm A (4 phòng)')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Điểm B (4 phòng)'));
    expect(onChange).toHaveBeenCalledWith('loc-b');
  });

  it('ở chế độ leafOnly, nút cha chỉ mở/thu gọn chứ không chọn được, chỉ nút lá mới chọn được', () => {
    const onChange = vi.fn();
    render(
      <LocationTreeSelect
        locations={SAMPLE_LOCATIONS}
        value=""
        onChange={onChange}
        leafOnly
        ariaLabel="Cơ sở nhận thiết bị"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Cơ sở nhận thiết bị/i }));
    // Click nút cha lần 1 thu gọn, lần 2 mở lại — cả hai lần đều không gọi onChange
    fireEvent.click(screen.getByText('Phân hiệu 2 – TH Vân Hòa'));
    fireEvent.click(screen.getByText('Phân hiệu 2 – TH Vân Hòa'));
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('Điểm A (4 phòng)'));
    expect(onChange).toHaveBeenCalledWith('loc-a');
  });
});

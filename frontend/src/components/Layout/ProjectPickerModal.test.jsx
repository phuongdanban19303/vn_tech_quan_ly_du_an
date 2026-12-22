import React from 'react';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import ProjectPickerModal, { PINNED_PROJECTS_STORAGE_KEY } from './ProjectPickerModal.jsx';

const PROJECTS = [
  { id: 'p1', code: 'YB04', name: 'Dự án Yên Bài 04', status: 'in_progress' },
  { id: 'p2', code: 'BV26', name: 'Dự án Thiết bị Trường học Ba Vì 2026', status: 'active' },
  { id: 'p3', code: 'ST01', name: 'Dự án Sơn Tây Hoàn Thành', status: 'completed' }
];

describe('ProjectPickerModal — Modal lưới thẻ chọn dự án', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('hiển thị lưới thẻ đầy đủ tên, tìm kiếm nhanh theo mã/tên và chọn dự án', () => {
    const onSelectProject = vi.fn();
    const onClose = vi.fn();

    render(
      <ProjectPickerModal
        open
        projects={PROJECTS}
        activeProjectId="p1"
        onSelectProject={onSelectProject}
        onClose={onClose}
      />
    );

    expect(screen.getByText('YB04')).toBeInTheDocument();
    expect(screen.getByText('Dự án Thiết bị Trường học Ba Vì 2026')).toBeInTheDocument();
    expect(screen.getByText(/Đang chọn/i)).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/Tìm theo mã hoặc tên dự án/i), {
      target: { value: 'BV26' }
    });
    expect(screen.queryByText('Dự án Yên Bài 04')).not.toBeInTheDocument();
    expect(screen.getByText('Dự án Thiết bị Trường học Ba Vì 2026')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Dự án Thiết bị Trường học Ba Vì 2026/i }));
    expect(onSelectProject).toHaveBeenCalledWith('p2');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('hỗ trợ ghim dự án vào localStorage và lọc theo tab Đã ghim / Đã hoàn thành', () => {
    render(
      <ProjectPickerModal
        open
        projects={PROJECTS}
        activeProjectId="p1"
        onSelectProject={vi.fn()}
        onClose={vi.fn()}
      />
    );

    // Pin BV26
    fireEvent.click(screen.getByRole('button', { name: /Ghim dự án BV26/i }));
    expect(JSON.parse(window.localStorage.getItem(PINNED_PROJECTS_STORAGE_KEY))).toEqual(['p2']);

    // Filter Pinned
    fireEvent.click(screen.getByRole('button', { name: /Đã ghim/i }));
    expect(screen.getByText('BV26')).toBeInTheDocument();
    expect(screen.queryByText('YB04')).not.toBeInTheDocument();

    // Filter Completed
    fireEvent.click(screen.getByRole('button', { name: /Hoàn thành/i }));
    expect(screen.getByText('ST01')).toBeInTheDocument();
    expect(screen.queryByText('BV26')).not.toBeInTheDocument();
  });
});

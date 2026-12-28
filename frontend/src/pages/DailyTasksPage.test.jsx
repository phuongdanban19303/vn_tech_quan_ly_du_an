import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AuthProvider } from '../contexts/AuthContext.jsx';
import { FileViewerProvider } from '../contexts/FileViewerContext.jsx';
import DailyTasksPage from './DailyTasksPage.jsx';

const LEADER = { id: 'u1', fullName: 'Minh Leader', systemRole: 'LEADER', active: true };
const STAFF = { id: 'u2', fullName: 'Hương NV', systemRole: 'STAFF', active: true };
const USERS = [LEADER, STAFF];

const TASKS = [
  {
    id: 'dt-1',
    title: 'Kiểm tra công nợ NCC',
    description: 'Gọi xác nhận trước 17h',
    assigneeId: null,
    priority: 'urgent',
    status: 'backlog',
    createdDate: '2026-12-20',
    dueDate: '2026-12-22',
    resultNote: '',
    attachments: []
  },
  {
    id: 'dt-2',
    title: 'Tổng hợp báo cáo tuần',
    description: '',
    assigneeId: 'u2',
    priority: 'medium',
    status: 'completed',
    createdDate: '2026-12-19',
    dueDate: '2026-12-20',
    resultNote: 'Đã gửi xong',
    attachments: []
  }
];

function wrap(ui, actor = LEADER) {
  return (
    <AuthProvider currentUser={actor}>
      <FileViewerProvider onOpenFile={() => { }}>
        {ui}
      </FileViewerProvider>
    </AuthProvider>
  );
}

describe('SPEC-018 F2: DailyTasksPage — Giao & Nhận việc Hàng ngày (4 tab & Kanban kéo thả)', () => {
  it('hiển thị đủ 4 tab (Tất cả, Kanban, Tồn đọng, Hoàn thành), tạo việc với 2 mức độ và kéo thả/chuyển cột Kanban', async () => {
    const onCreateTask = vi.fn().mockResolvedValue({});
    const onUpdateTask = vi.fn().mockResolvedValue({});
    const onClaimTask = vi.fn().mockResolvedValue({});

    render(
      wrap(
        <DailyTasksPage
          tasks={TASKS}
          users={USERS}
          onCreateTask={onCreateTask}
          onUpdateTask={onUpdateTask}
          onClaimTask={onClaimTask}
          onDeleteTask={vi.fn()}
        />,
        LEADER
      )
    );

    // Đủ 4 tab chính
    expect(screen.getByRole('tab', { name: /Tất cả công việc/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Bảng công việc/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Tồn đọng/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Hoàn thành/i })).toBeInTheDocument();

    // Tạo việc mới mức độ Khẩn cấp
    fireEvent.click(screen.getByRole('button', { name: /Thêm việc hàng ngày/i }));
    fireEvent.change(screen.getByPlaceholderText(/Kiểm tra công nợ nhà cung cấp/i), {
      target: { value: 'Lập phiếu chi văn phòng phẩm' }
    });
    fireEvent.change(screen.getByLabelText('Mức độ công việc'), { target: { value: 'urgent' } });
    fireEvent.click(screen.getByRole('button', { name: /^Lưu việc$/i }));
    await waitFor(() => expect(onCreateTask).toHaveBeenCalledTimes(1));
    expect(onCreateTask.mock.calls[0][0].priority).toBe('urgent');

    // Tab Tồn đọng chỉ hiện dt-1
    fireEvent.click(screen.getByRole('tab', { name: /Tồn đọng/i }));
    expect(screen.getByText('Kiểm tra công nợ NCC')).toBeInTheDocument();
    expect(screen.queryByText('Tổng hợp báo cáo tuần')).not.toBeInTheDocument();

    // Tab Hoàn thành chỉ hiện dt-2
    fireEvent.click(screen.getByRole('tab', { name: /Hoàn thành/i }));
    expect(screen.getByText('Tổng hợp báo cáo tuần')).toBeInTheDocument();
    expect(screen.queryByText('Kiểm tra công nợ NCC')).not.toBeInTheDocument();

    // Tab Bảng công việc 4 cột + kéo thả dt-1 sang cột Đang làm
    fireEvent.click(screen.getByRole('tab', { name: /Tất cả công việc/i }));
    fireEvent.click(screen.getByRole('tab', { name: /Bảng công việc/i }));
    expect(screen.getByTestId('daily-kanban-col-backlog')).toBeInTheDocument();
    expect(screen.getByTestId('daily-kanban-col-in_progress')).toBeInTheDocument();
    expect(screen.getByTestId('daily-kanban-col-completed')).toBeInTheDocument();
    expect(screen.getByTestId('daily-kanban-col-cancelled')).toBeInTheDocument();

    const cardBtn = screen.getByRole('button', { name: 'Kiểm tra công nợ NCC' });
    const card = cardBtn.closest('article');
    fireEvent.dragStart(card);
    fireEvent.drop(screen.getByTestId('daily-kanban-col-in_progress'));
    await waitFor(() => expect(onUpdateTask).toHaveBeenCalledWith('dt-1', { status: 'in_progress' }));
  });

  it('hiển thị tab Đang làm sau Tồn đọng, tab Quá hạn sau Hoàn thành và bộ lọc Quá hạn trong cả Tồn đọng lẫn Đang làm', () => {
    const overdueTasks = [
      {
        id: 'dt-overdue',
        title: 'Nộp hồ sơ trễ hạn',
        description: '',
        assigneeId: null,
        priority: 'urgent',
        status: 'backlog',
        createdDate: '2026-12-20T08:00:00+07:00',
        dueDate: '2020-01-01T09:00:00+07:00',
        resultNote: '',
        attachments: []
      },
      {
        id: 'dt-future',
        title: 'Việc chưa đến hạn',
        description: '',
        assigneeId: null,
        priority: 'medium',
        status: 'backlog',
        createdDate: '2026-12-20T08:00:00+07:00',
        dueDate: '2099-12-31T23:59:00+07:00',
        resultNote: '',
        attachments: []
      },
      {
        id: 'dt-doing-overdue',
        title: 'Đang làm bị trễ',
        description: '',
        assigneeId: 'u2',
        priority: 'urgent',
        status: 'in_progress',
        createdDate: '2026-12-20T08:00:00+07:00',
        dueDate: '2020-01-02T09:00:00+07:00',
        resultNote: '',
        attachments: []
      },
      {
        id: 'dt-doing-future',
        title: 'Đang làm đúng hạn',
        description: '',
        assigneeId: 'u2',
        priority: 'medium',
        status: 'in_progress',
        createdDate: '2026-12-20T08:00:00+07:00',
        dueDate: '2099-12-31T23:59:00+07:00',
        resultNote: '',
        attachments: []
      },
      {
        id: 'dt-done',
        title: 'Việc đã xong từ trước',
        description: '',
        assigneeId: 'u2',
        priority: 'medium',
        status: 'completed',
        createdDate: '2026-12-19T08:00:00+07:00',
        dueDate: '2020-01-01T09:00:00+07:00',
        resultNote: 'Xong',
        attachments: []
      }
    ];

    render(
      wrap(
        <DailyTasksPage
          tasks={overdueTasks}
          users={USERS}
          onCreateTask={vi.fn()}
          onUpdateTask={vi.fn()}
          onClaimTask={vi.fn()}
          onDeleteTask={vi.fn()}
        />,
        LEADER
      )
    );

    const tabs = screen.getAllByRole('tab');
    const backlogIdx = tabs.findIndex((el) => /Tồn đọng/i.test(el.textContent || ''));
    const doingIdx = tabs.findIndex((el) => /Đang làm/i.test(el.textContent || ''));
    const doneIdx = tabs.findIndex((el) => /Hoàn thành/i.test(el.textContent || ''));
    const overdueIdx = tabs.findIndex((el) => /Quá hạn/i.test(el.textContent || ''));
    expect(backlogIdx).toBeGreaterThan(-1);
    expect(doingIdx).toBe(backlogIdx + 1);
    expect(doneIdx).toBeGreaterThan(doingIdx);
    expect(overdueIdx).toBe(doneIdx + 1);

    // Tab Quá hạn chỉ hiện việc quá hạn chưa hoàn thành/hủy
    fireEvent.click(tabs[overdueIdx]);
    expect(screen.getByText('Nộp hồ sơ trễ hạn')).toBeInTheDocument();
    expect(screen.getByText('Đang làm bị trễ')).toBeInTheDocument();
    expect(screen.queryByText('Việc chưa đến hạn')).not.toBeInTheDocument();
    expect(screen.queryByText('Đang làm đúng hạn')).not.toBeInTheDocument();
    expect(screen.queryByText('Việc đã xong từ trước')).not.toBeInTheDocument();

    // Tab Tồn đọng có nút lọc Quá hạn (1)
    fireEvent.click(screen.getByRole('tab', { name: /Tồn đọng/i }));
    expect(screen.getByText('Nộp hồ sơ trễ hạn')).toBeInTheDocument();
    expect(screen.getByText('Việc chưa đến hạn')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Quá hạn \(1\)/i }));
    expect(screen.getByText('Nộp hồ sơ trễ hạn')).toBeInTheDocument();
    expect(screen.queryByText('Việc chưa đến hạn')).not.toBeInTheDocument();

    // Tab Đang làm có nút lọc Quá hạn (1)
    fireEvent.click(screen.getByRole('tab', { name: /Đang làm/i }));
    expect(screen.getByText('Đang làm bị trễ')).toBeInTheDocument();
    expect(screen.queryByText('Đang làm đúng hạn')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Quá hạn \(1\)/i }));
    expect(screen.getByText('Đang làm bị trễ')).toBeInTheDocument();
    expect(screen.getByText('Đang làm đúng hạn')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Quá hạn \(1\)/i }));
    expect(screen.getByText('Đang làm bị trễ')).toBeInTheDocument();
    expect(screen.queryByText('Đang làm đúng hạn')).not.toBeInTheDocument();

    // Chuyển sang Hoàn thành phải tự reset bộ lọc Quá hạn
    fireEvent.click(screen.getByRole('tab', { name: /Hoàn thành/i }));
    expect(screen.getByText('Việc đã xong từ trước')).toBeInTheDocument();
  });

  it('cho phép Lưu việc và nhân bản: lưu việc hiện tại, xóa tên & mô tả, giữ nguyên các trường còn lại để tạo tiếp', async () => {
    const onCreateTask = vi.fn().mockResolvedValue({});
    render(
      wrap(
        <DailyTasksPage
          tasks={TASKS}
          users={USERS}
          onCreateTask={onCreateTask}
          onUpdateTask={vi.fn()}
          onClaimTask={vi.fn()}
          onDeleteTask={vi.fn()}
        />,
        LEADER
      )
    );

    fireEvent.click(screen.getByRole('button', { name: /Thêm việc hàng ngày/i }));

    const titleInput = screen.getByPlaceholderText(/Kiểm tra công nợ nhà cung cấp/i);
    const descInput = screen.getByLabelText(/Mô tả \/ Yêu cầu/i);
    const prioritySelect = screen.getByLabelText('Mức độ công việc');
    const statusSelect = screen.getByLabelText('Trạng thái công việc');
    const assigneeSelect = screen.getByLabelText(/Thêm người thực hiện/i);

    fireEvent.change(titleInput, { target: { value: 'Việc gốc A' } });
    fireEvent.change(descInput, { target: { value: 'Mô tả việc A' } });
    fireEvent.change(prioritySelect, { target: { value: 'urgent' } });
    fireEvent.change(statusSelect, { target: { value: 'in_progress' } });
    fireEvent.change(assigneeSelect, { target: { value: 'u2' } });

    fireEvent.click(screen.getByRole('button', { name: /Lưu việc và nhân bản/i }));
    await waitFor(() => expect(onCreateTask).toHaveBeenCalledTimes(1));
    expect(onCreateTask.mock.calls[0][0]).toMatchObject({
      title: 'Việc gốc A',
      description: 'Mô tả việc A',
      priority: 'urgent',
      status: 'in_progress',
      assigneeIds: ['u2'],
      assigneeId: 'u2'
    });

    // Modal vẫn mở: tên & mô tả được xóa trắng, các trường khác giữ nguyên
    expect(titleInput).toHaveValue('');
    expect(descInput).toHaveValue('');
    expect(prioritySelect).toHaveValue('urgent');
    expect(statusSelect).toHaveValue('in_progress');
    expect(screen.getByRole('button', { name: /Bỏ Hương NV/i })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/Đã lưu "Việc gốc A"/i);

    // Nhập tên mới và Lưu việc -> giữ nguyên người thực hiện, mức độ, trạng thái đã nhân bản
    fireEvent.change(titleInput, { target: { value: 'Việc nhân bản B' } });
    fireEvent.click(screen.getByRole('button', { name: /^Lưu việc$/i }));
    await waitFor(() => expect(onCreateTask).toHaveBeenCalledTimes(2));
    expect(onCreateTask.mock.calls[1][0]).toMatchObject({
      title: 'Việc nhân bản B',
      description: '',
      priority: 'urgent',
      status: 'in_progress',
      assigneeIds: ['u2'],
      assigneeId: 'u2'
    });
  });

  it('lọc bằng popover 1 lịch (Hôm qua / Hôm nay / nhấn 2 lần 1 ngày / chọn khoảng ngày / tiêu chí ngày tạo)', () => {
    const today = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() + 7 * 60 * 60 * 1000 - 86400000).toISOString().slice(0, 10);
    const [y, m] = today.split('-');
    const customDate = `${y}-${m}-06`;
    const customStart = `${y}-${m}-05`;
    const customEnd = `${y}-${m}-07`;
    const createdDay = `${y}-${m}-10`;
    const dateTasks = [
      {
        id: 'd-yday',
        title: 'Việc hạn hôm qua',
        assigneeId: null,
        priority: 'medium',
        status: 'backlog',
        createdDate: `${yesterday}T08:00:00+07:00`,
        dueDate: `${yesterday}T17:00:00+07:00`
      },
      {
        id: 'd-today',
        title: 'Việc hạn hôm nay',
        assigneeId: null,
        priority: 'urgent',
        status: 'backlog',
        createdDate: `${today}T08:00:00+07:00`,
        dueDate: `${today}T21:00:00+07:00`
      },
      {
        id: 'd-custom',
        title: 'Việc hạn ngày 28',
        assigneeId: null,
        priority: 'medium',
        status: 'backlog',
        createdDate: `${createdDay}T09:00:00+07:00`,
        dueDate: `${customDate}T18:00:00+07:00`
      }
    ];

    render(
      wrap(
        <DailyTasksPage
          tasks={dateTasks}
          users={USERS}
          onCreateTask={vi.fn()}
          onUpdateTask={vi.fn()}
          onClaimTask={vi.fn()}
          onDeleteTask={vi.fn()}
        />,
        LEADER
      )
    );

    // Mở popover -> bấm Hôm qua
    fireEvent.click(screen.getByRole('button', { name: 'Lọc theo ngày' }));
    fireEvent.click(screen.getByRole('button', { name: /^Hôm qua$/i }));
    expect(screen.getByText('Việc hạn hôm qua')).toBeInTheDocument();
    expect(screen.queryByText('Việc hạn hôm nay')).not.toBeInTheDocument();

    // Mở popover -> bấm Hôm nay
    fireEvent.click(screen.getByRole('button', { name: 'Lọc theo ngày' }));
    fireEvent.click(screen.getByRole('button', { name: /^Hôm nay$/i }));
    expect(screen.getByText('Việc hạn hôm nay')).toBeInTheDocument();
    expect(screen.queryByText('Việc hạn hôm qua')).not.toBeInTheDocument();

    // Mở popover -> chọn khoảng ngày 27 -> 29 trên cùng 1 lịch -> Áp dụng
    fireEvent.click(screen.getByRole('button', { name: 'Lọc theo ngày' }));
    const fmt = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
    fireEvent.click(screen.getByRole('button', { name: fmt(customStart) }));
    fireEvent.click(screen.getByRole('button', { name: fmt(customEnd) }));
    fireEvent.click(screen.getByRole('button', { name: /^Áp dụng$/i }));
    expect(screen.getByText('Việc hạn ngày 28')).toBeInTheDocument();
    expect(screen.queryByText('Việc hạn hôm nay')).not.toBeInTheDocument();

    // Đổi tiêu chí sang Theo ngày tạo + nhấn 2 lần vào ngày 10 để lọc đúng 1 ngày -> Áp dụng
    fireEvent.click(screen.getByRole('button', { name: 'Lọc theo ngày' }));
    fireEvent.change(screen.getByLabelText('Tiêu chí lọc ngày'), { target: { value: 'createdDate' } });
    fireEvent.click(screen.getByRole('button', { name: fmt(createdDay) }));
    fireEvent.click(screen.getByRole('button', { name: fmt(createdDay) }));
    fireEvent.click(screen.getByRole('button', { name: /^Áp dụng$/i }));
    expect(screen.getByText('Việc hạn ngày 28')).toBeInTheDocument();
    expect(screen.queryByText('Việc hạn hôm nay')).not.toBeInTheDocument();

    // Xóa lọc nhanh bằng nút ×
    fireEvent.click(screen.getByRole('button', { name: /Xóa lọc ngày/i }));
    expect(screen.getByText('Việc hạn hôm qua')).toBeInTheDocument();
    expect(screen.getByText('Việc hạn hôm nay')).toBeInTheDocument();
    expect(screen.getByText('Việc hạn ngày 28')).toBeInTheDocument();
  });

  it('đổi nút Bản cứng thành Đã nhận và cho phép tạo nhiều Giấy tờ nhận lại (Tên, Trạng thái, Thời gian, Ghi chú, Nộp file)', async () => {
    const onUpdateTask = vi.fn().mockResolvedValue({});
    render(
      wrap(
        <DailyTasksPage
          tasks={TASKS}
          users={USERS}
          onCreateTask={vi.fn()}
          onUpdateTask={onUpdateTask}
          onClaimTask={vi.fn()}
          onDeleteTask={vi.fn()}
        />,
        LEADER
      )
    );

    fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra công nợ NCC' }));

    // Nút Đã nhận thay cho + Bản cứng (Giấy)
    expect(screen.queryByRole('button', { name: /\+ Bản cứng \(Giấy\)/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Đã nhận$/i })).toBeInTheDocument();

    // Thêm 2 dòng Giấy tờ nhận lại
    expect(screen.getByText(/Giấy tờ nhận lại \(0\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /\+ Thêm giấy tờ bàn giao/i }));
    fireEvent.click(screen.getByRole('button', { name: /\+ Thêm giấy tờ bàn giao/i }));

    const nameInputs = screen.getAllByPlaceholderText(/Biên bản bàn giao có dấu đỏ/i);
    expect(nameInputs).toHaveLength(2);

    fireEvent.change(nameInputs[0], { target: { value: 'Biên bản bàn giao gốc' } });
    fireEvent.change(nameInputs[1], { target: { value: 'Hóa đơn đỏ bản giấy' } });

    const statusSelects = screen.getAllByLabelText(/Trạng thái giấy tờ nhận lại/i);
    fireEvent.change(statusSelects[0], { target: { value: 'da_nhan' } });

    const noteInputs = screen.getAllByPlaceholderText(/Ghi chú giấy tờ/i);
    fireEvent.change(noteInputs[0], { target: { value: 'Anh Tuấn đã ký' } });

    // Bấm xóa dòng thứ 2 -> còn 1 dòng
    const deleteRowBtns = screen.getAllByRole('button', { name: /Xóa giấy tờ nhận lại/i });
    fireEvent.click(deleteRowBtns[1]);
    expect(screen.getAllByPlaceholderText(/Biên bản bàn giao có dấu đỏ/i)).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: /Lưu cập nhật/i }));
    await waitFor(() => expect(onUpdateTask).toHaveBeenCalledTimes(1));
    expect(onUpdateTask.mock.calls[0][1].handoverDocs).toHaveLength(1);
    expect(onUpdateTask.mock.calls[0][1].handoverDocs[0]).toMatchObject({
      name: 'Biên bản bàn giao gốc',
      status: 'da_nhan',
      note: 'Anh Tuấn đã ký'
    });
  });

  it('cho phép nhập Giấy tờ nhận lại và thấy nút Đã nhận ngay trong modal Thêm Công việc Hàng ngày', async () => {
    const onCreateTask = vi.fn().mockResolvedValue({});
    render(
      wrap(
        <DailyTasksPage
          tasks={TASKS}
          users={USERS}
          onCreateTask={onCreateTask}
          onUpdateTask={vi.fn()}
          onClaimTask={vi.fn()}
          onDeleteTask={vi.fn()}
        />,
        LEADER
      )
    );

    fireEvent.click(screen.getByRole('button', { name: /Thêm việc hàng ngày/i }));
    fireEvent.change(screen.getByPlaceholderText(/Kiểm tra công nợ nhà cung cấp/i), {
      target: { value: 'Thu hồ sơ nghiệm thu' }
    });

    fireEvent.click(screen.getByRole('button', { name: /\+ Thêm giấy tờ bàn giao/i }));
    fireEvent.change(screen.getByPlaceholderText(/Biên bản bàn giao có dấu đỏ/i), {
      target: { value: 'Phiếu xuất kho đối tác' }
    });
    fireEvent.change(screen.getByLabelText(/Trạng thái giấy tờ nhận lại 1/i), {
      target: { value: 'da_nhan' }
    });
    expect(screen.getAllByRole('button', { name: /^Đã nhận$/i }).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('button', { name: /^Lưu việc$/i }));
    await waitFor(() => expect(onCreateTask).toHaveBeenCalledTimes(1));
    expect(onCreateTask.mock.calls[0][0].handoverDocs).toHaveLength(1);
    expect(onCreateTask.mock.calls[0][0].handoverDocs[0]).toMatchObject({
      name: 'Phiếu xuất kho đối tác',
      status: 'da_nhan'
    });
  });
});

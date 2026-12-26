import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import DateTimeInput from './DateTimeInput.jsx';

describe('DateTimeInput (Direct Manual HH:mm Input + Auto End-of-Day)', () => {
  it('mặc định hiển thị 23:59 khi defaultTime="endOfDay" và tự gán 23:59 khi chọn ngày', () => {
    const onChange = vi.fn();
    render(
      <DateTimeInput
        ariaLabel="Hạn hoàn thành"
        defaultTime="endOfDay"
        value=""
        onChange={onChange}
      />
    );

    expect(screen.getByLabelText('Hạn hoàn thành - Giờ')).toHaveValue('23:59');
    fireEvent.change(screen.getByLabelText('Hạn hoàn thành'), { target: { value: '2026-12-28' } });
    expect(onChange).toHaveBeenLastCalledWith('2026-12-28T23:59');
  });

  it('cho phép gõ tay trực tiếp giờ HH:mm hoặc 4 số (1630 -> 16:30) mà không mở bảng cuộn', () => {
    const onChange = vi.fn();
    render(
      <DateTimeInput
        ariaLabel="Ngày bắt đầu"
        defaultTime="now"
        value="2026-12-24T09:41"
        onChange={onChange}
      />
    );

    const timeInput = screen.getByLabelText('Ngày bắt đầu - Giờ');
    expect(timeInput).toHaveValue('09:41');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.change(timeInput, { target: { value: '14:55' } });
    expect(onChange).toHaveBeenLastCalledWith('2026-12-24T14:55');

    fireEvent.change(timeInput, { target: { value: '1212' } });
    expect(timeInput).toHaveValue('12:12');
    expect(onChange).toHaveBeenLastCalledWith('2026-12-24T12:12');

    fireEvent.change(timeInput, { target: { value: '2100' } });
    expect(timeInput).toHaveValue('21:00');
    expect(onChange).toHaveBeenLastCalledWith('2026-12-24T21:00');
  });
});

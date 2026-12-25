import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import DateTimeInput from './DateTimeInput.jsx';

describe('DateTimeInput (Wheel Picker + Auto End-of-Day)', () => {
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

    expect(screen.getByRole('button', { name: 'Hạn hoàn thành - Chọn giờ' })).toHaveTextContent('23:59');
    fireEvent.change(screen.getByLabelText('Hạn hoàn thành'), { target: { value: '2026-12-28' } });
    expect(onChange).toHaveBeenLastCalledWith('2026-12-28T23:59');
  });

  it('mặc định hiển thị giờ thời gian thực khi defaultTime="now" và cho phép mở wheel chọn giờ', () => {
    const onChange = vi.fn();
    render(
      <DateTimeInput
        ariaLabel="Ngày bắt đầu"
        defaultTime="now"
        value="2026-12-24T09:41"
        onChange={onChange}
      />
    );

    const timeBtn = screen.getByRole('button', { name: 'Ngày bắt đầu - Chọn giờ' });
    expect(timeBtn).toHaveTextContent('09:41');

    fireEvent.click(timeBtn);
    expect(screen.getByRole('dialog', { name: 'Bảng chọn giờ Ngày bắt đầu' })).toBeInTheDocument();

    const hourBox = screen.getByRole('listbox', { name: 'Giờ' });
    const minBox = screen.getByRole('listbox', { name: 'Phút' });

    fireEvent.click(within(hourBox).getByRole('option', { name: '14' }));
    expect(onChange).toHaveBeenLastCalledWith('2026-12-24T14:41');

    fireEvent.click(within(minBox).getByRole('option', { name: '55' }));
    expect(onChange).toHaveBeenLastCalledWith('2026-12-24T09:55');

    fireEvent.click(screen.getByRole('button', { name: 'Xong' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import PaginationBar from './PaginationBar.jsx';

describe('PaginationBar (SPEC-024 F2)', () => {
  it('renders nothing when totalItems is 0', () => {
    const { container } = render(
      <PaginationBar
        currentPage={1}
        totalPages={1}
        totalItems={0}
        pageSize={10}
        startItem={0}
        endItem={0}
        onPageChange={vi.fn()}
        onPageSizeChange={vi.fn()}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders range info, page size selector, and navigates pages', () => {
    const onPageChange = vi.fn();
    const onPageSizeChange = vi.fn();

    render(
      <PaginationBar
        currentPage={2}
        totalPages={5}
        totalItems={47}
        pageSize={10}
        startItem={11}
        endItem={20}
        itemLabel="sản phẩm"
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />
    );

    expect(screen.getByText(/Hiển thị/i)).toBeInTheDocument();
    expect(screen.getByText('11–20')).toBeInTheDocument();
    expect(screen.getByText('47')).toBeInTheDocument();
    expect(screen.getByText(/sản phẩm/i)).toBeInTheDocument();

    expect(screen.getByRole('button', { name: '2' })).toHaveAttribute('aria-current', 'page');

    fireEvent.click(screen.getByRole('button', { name: /Trước/i }));
    expect(onPageChange).toHaveBeenCalledWith(1);

    fireEvent.click(screen.getByRole('button', { name: /Sau/i }));
    expect(onPageChange).toHaveBeenCalledWith(3);

    fireEvent.click(screen.getByRole('button', { name: '5' }));
    expect(onPageChange).toHaveBeenCalledWith(5);

    fireEvent.change(screen.getByLabelText(/Số dòng mỗi trang/i), { target: { value: '20' } });
    expect(onPageSizeChange).toHaveBeenCalledWith(20);
  });

  it('disables Prev on page 1 and Next on last page', () => {
    const { rerender } = render(
      <PaginationBar
        currentPage={1}
        totalPages={3}
        totalItems={25}
        pageSize={10}
        startItem={1}
        endItem={10}
        onPageChange={vi.fn()}
        onPageSizeChange={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: /Trước/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Sau/i })).not.toBeDisabled();

    rerender(
      <PaginationBar
        currentPage={3}
        totalPages={3}
        totalItems={25}
        pageSize={10}
        startItem={21}
        endItem={25}
        onPageChange={vi.fn()}
        onPageSizeChange={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: /Trước/i })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: /Sau/i })).toBeDisabled();
  });
});

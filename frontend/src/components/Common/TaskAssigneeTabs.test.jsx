import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import TaskAssigneeTabs from './TaskAssigneeTabs.jsx';

afterEach(() => cleanup());

const USERS = [
  { id: 'u1', fullName: 'Thu Vân' },
  { id: 'u2', fullName: 'Duy Phương' }
];

describe('TaskAssigneeTabs', () => {
  it('switches to Phụ tab when clicking + Thêm người thứ 2 and prevents selecting duplicate user', () => {
    const onChangePrimary = vi.fn();
    const onChangeSecondary = vi.fn();

    render(
      <TaskAssigneeTabs
        users={USERS}
        primaryId="u1"
        secondaryId=""
        onChangePrimary={onChangePrimary}
        onChangeSecondary={onChangeSecondary}
      />
    );

    expect(screen.getByRole('button', { name: /Chính \(Thu Vân\)/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /\+ Thêm người thứ 2 \(Phụ\)/i }));

    const secondarySelect = screen.getByLabelText('Người thực hiện phụ');
    expect(secondarySelect).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Thu Vân' })).not.toBeInTheDocument();

    fireEvent.change(secondarySelect, { target: { value: 'u2' } });
    expect(onChangeSecondary).toHaveBeenCalledWith('u2');
  });
});

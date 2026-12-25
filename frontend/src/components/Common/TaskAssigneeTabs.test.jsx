import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import TaskAssigneeTabs from './TaskAssigneeTabs.jsx';

afterEach(() => cleanup());

const USERS = [
  { id: 'u1', fullName: 'Thu Vân' },
  { id: 'u2', fullName: 'Duy Phương' },
  { id: 'u3', fullName: 'Minh Tâm' }
];

describe('TaskAssigneeTabs', () => {
  it('supports adding more than 2 assignees, excludes already-selected users, and allows removing', () => {
    const onChangeAssigneeIds = vi.fn();

    const { rerender } = render(
      <TaskAssigneeTabs
        users={USERS}
        assigneeIds={['u1', 'u2']}
        onChangeAssigneeIds={onChangeAssigneeIds}
      />
    );

    expect(screen.getByText('Thu Vân')).toBeInTheDocument();
    expect(screen.getByText('Duy Phương')).toBeInTheDocument();

    const select = screen.getByLabelText('Thêm người thực hiện');
    expect(screen.queryByRole('option', { name: 'Thu Vân' })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Duy Phương' })).not.toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Minh Tâm' })).toBeInTheDocument();

    fireEvent.change(select, { target: { value: 'u3' } });
    expect(onChangeAssigneeIds).toHaveBeenCalledWith(['u1', 'u2', 'u3']);

    rerender(
      <TaskAssigneeTabs
        users={USERS}
        assigneeIds={['u1', 'u2', 'u3']}
        onChangeAssigneeIds={onChangeAssigneeIds}
      />
    );
    expect(screen.getByText('Minh Tâm')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Bỏ Duy Phương'));
    expect(onChangeAssigneeIds).toHaveBeenCalledWith(['u1', 'u3']);
  });
});

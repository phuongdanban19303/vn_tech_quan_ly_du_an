import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import AttachmentFolderTree from './AttachmentFolderTree.jsx';

describe('AttachmentFolderTree (SPEC-025 F4)', () => {
  it('renders nothing when file list is empty', () => {
    const { container } = render(<AttachmentFolderTree files={[]} onOpenFile={vi.fn()} />);
    expect(container.firstChild).toBeNull();
  });

  it('groups files with relativePath by folder and supports collapse/expand + remove', () => {
    const onOpenFile = vi.fn();
    const onRemoveFile = vi.fn();
    const files = [
      { id: 'f1', fileName: 'root.pdf', sizeBytes: 1024 },
      { id: 'f2', fileName: 'gpkd.pdf', relativePath: 'PhapLy/gpkd.pdf', sizeBytes: 2048 },
      { id: 'f3', fileName: 'mst.pdf', relativePath: 'PhapLy/mst.pdf', sizeBytes: 1024 }
    ];

    render(
      <AttachmentFolderTree
        files={files}
        onOpenFile={onOpenFile}
        onRemoveFile={onRemoveFile}
      />
    );

    expect(screen.getByText('root.pdf')).toBeInTheDocument();
    expect(screen.getByText('PhapLy')).toBeInTheDocument();
    expect(screen.getByText('gpkd.pdf')).toBeInTheDocument();

    // Click to open file
    fireEvent.click(screen.getByText('gpkd.pdf'));
    expect(onOpenFile).toHaveBeenCalledWith(files[1]);

    // Collapse folder PhapLy
    fireEvent.click(screen.getByRole('button', { name: /PhapLy/i }));
    expect(screen.queryByText('gpkd.pdf')).not.toBeInTheDocument();

    // Expand back
    fireEvent.click(screen.getByRole('button', { name: /PhapLy/i }));
    expect(screen.getByText('gpkd.pdf')).toBeInTheDocument();

    // Remove file
    fireEvent.click(screen.getByLabelText('Xóa file gpkd.pdf'));
    expect(onRemoveFile).toHaveBeenCalledWith(files[1]);
  });
});

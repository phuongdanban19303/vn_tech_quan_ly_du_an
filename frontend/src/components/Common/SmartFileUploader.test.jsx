import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import SmartFileUploader from './SmartFileUploader.jsx';

function makeFile(name, size = 128, type = 'application/pdf', webkitRelativePath = '') {
  const f = new File(['hello'], name, { type });
  Object.defineProperty(f, 'size', { value: size });
  if (webkitRelativePath) {
    Object.defineProperty(f, 'webkitRelativePath', { value: webkitRelativePath });
  }
  return f;
}

describe('SmartFileUploader (SPEC-025 F4)', () => {
  it('uploads a single selected file directly without opening the preview modal', async () => {
    const onUploadFile = vi.fn().mockResolvedValue({ fileName: 'single.pdf' });

    render(
      <SmartFileUploader
        accept=".pdf,.docx"
        buttonLabel="Tải file"
        onUploadFile={onUploadFile}
      />
    );

    const input = screen.getByLabelText('Chọn nhiều file');
    fireEvent.change(input, { target: { files: [makeFile('single.pdf')] } });

    await waitFor(() => expect(onUploadFile).toHaveBeenCalledTimes(1));
    expect(onUploadFile.mock.calls[0][0].name).toBe('single.pdf');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens Preview & Progress Modal when selecting multiple files or a folder and uploads valid entries', async () => {
    const onUploadFile = vi.fn(async (file, meta) => {
      if (file.name === 'fail.pdf') {
        throw new Error('Lỗi mạng');
      }
      return { fileName: file.name, relativePath: meta.relativePath };
    });

    render(
      <SmartFileUploader
        accept=".pdf"
        buttonLabel="Tải tài liệu"
        onUploadFile={onUploadFile}
      />
    );

    const folderInput = screen.getByLabelText('Chọn thư mục');
    fireEvent.change(folderInput, {
      target: {
        files: [
          makeFile('ok.pdf', 100, 'application/pdf', 'HoSo/ok.pdf'),
          makeFile('fail.pdf', 100, 'application/pdf', 'HoSo/fail.pdf'),
          makeFile('.DS_Store', 12, 'application/octet-stream', 'HoSo/.DS_Store')
        ]
      }
    });

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('HoSo')).toBeInTheDocument();
    expect(screen.getByText(/ok\.pdf/i)).toBeInTheDocument();
    expect(screen.getByText(/Bỏ qua 1 file rác/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Bắt đầu tải lên/i }));

    await waitFor(() => expect(onUploadFile).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole('button', { name: /Thử lại file lỗi/i })).toBeInTheDocument();
  });
});

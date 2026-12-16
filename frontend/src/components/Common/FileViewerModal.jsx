import React, { useEffect, useState } from 'react';
import { X, Download, ExternalLink, FileText, Info, Eye } from 'lucide-react';
import {
  detectPreviewKind,
  downloadFileOrSummary,
  formatFileSize,
  resolveFilePreviewUrl
} from '../../utils/fileStorage.js';

export default function FileViewerModal({ file, users = [], onClose }) {
  const [textContent, setTextContent] = useState('');

  const previewUrl = resolveFilePreviewUrl(file);
  const previewKind = detectPreviewKind(file);
  const uploader = users.find((u) => u.id === file?.uploadedBy);

  useEffect(() => {
    setTextContent('');
    if (!file || previewKind !== 'text' || !previewUrl) return;
    let active = true;
    fetch(previewUrl)
      .then((res) => res.text())
      .then((txt) => {
        if (active) setTextContent(txt);
      })
      .catch(() => {
        if (active) setTextContent('Không thể đọc nội dung văn bản của file.');
      });
    return () => {
      active = false;
    };
  }, [file, previewKind, previewUrl]);

  if (!file) return null;

  const enrichedMeta = {
    ...file,
    uploadedByName: uploader?.fullName || file.uploadedBy || '—'
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Xem tài liệu ${file.fileName}`}
    >
      <div className="w-full max-w-4xl bg-white rounded-xl shadow-2xl border border-slate-200 flex flex-col max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
          <div className="flex items-center gap-2 min-w-0">
            <Eye className="w-4 h-4 text-blue-600 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 truncate">{file.fileName}</h3>
              <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2">
                <span>Phiên bản: <strong>v{file.version || 1}</strong></span>
                <span>• Dung lượng: <strong>{formatFileSize(file.sizeBytes)}</strong></span>
                {file.uploadedAt && <span>• Tải lúc: <strong>{String(file.uploadedAt).slice(0, 16).replace('T', ' ')}</strong></span>}
                <span>• Người tải: <strong>{enrichedMeta.uploadedByName}</strong></span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {previewUrl && (
              <a
                href={previewUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Mở tab mới
              </a>
            )}
            <button
              type="button"
              onClick={() => downloadFileOrSummary(enrichedMeta)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {previewUrl ? 'Tải về' : 'Tải phiếu thông tin'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng trình xem file"
              className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body Preview */}
        <div className="flex-1 overflow-auto p-4 bg-slate-100/70 min-h-[320px] flex items-center justify-center">
          {previewKind === 'image' && previewUrl && (
            <img
              src={previewUrl}
              alt={file.fileName}
              className="max-w-full max-h-[68vh] rounded-lg border border-slate-200 shadow-sm bg-white object-contain"
            />
          )}

          {previewKind === 'pdf' && previewUrl && (
            <iframe
              title={file.fileName}
              src={previewUrl}
              className="w-full h-[68vh] rounded-lg border border-slate-200 bg-white"
            />
          )}

          {previewKind === 'text' && (
            <pre className="w-full h-[62vh] overflow-auto p-4 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-800 whitespace-pre-wrap">
              {textContent || 'Đang tải nội dung file...'}
            </pre>
          )}

          {previewKind === 'download_only' && (
            <div className="max-w-md w-full bg-white rounded-xl border border-slate-200 p-6 text-center space-y-3 shadow-sm">
              <FileText className="w-10 h-10 text-blue-600 mx-auto" />
              <div className="text-sm font-bold text-slate-900">{file.fileName}</div>
              <p className="text-xs text-slate-600">
                File Office (<code>.xlsx</code> / <code>.docx</code> / <code>.zip</code>) đã được tải lên thành công. Bấm nút <strong>Tải về</strong> để mở trực tiếp bằng phần mềm trên máy.
              </p>
              <button
                type="button"
                onClick={() => downloadFileOrSummary(enrichedMeta)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Tải file về máy
              </button>
            </div>
          )}

          {previewKind === 'sample_info' && (
            <div className="max-w-lg w-full bg-white rounded-xl border border-slate-200 p-5 space-y-3 shadow-sm">
              <div className="flex items-center gap-2 text-blue-700">
                <FileText className="w-6 h-6 shrink-0" />
                <div>
                  <div className="text-sm font-bold text-slate-900">Phiếu thông tin Tài liệu Đính kèm</div>
                  <div className="text-[11px] text-slate-500">Hồ sơ mẫu có sẵn trong dữ liệu khởi tạo (hoặc đính kèm nhanh)</div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-lg p-3 border border-slate-200">
                <div className="text-slate-500">Tên tệp:</div>
                <div className="font-semibold text-slate-900 break-all">{file.fileName}</div>
                <div className="text-slate-500">Phiên bản:</div>
                <div className="font-semibold text-slate-900">v{file.version || 1}</div>
                <div className="text-slate-500">Dung lượng:</div>
                <div className="font-semibold text-slate-900">{formatFileSize(file.sizeBytes)}</div>
                <div className="text-slate-500">Người tải lên:</div>
                <div className="font-semibold text-slate-900">{enrichedMeta.uploadedByName}</div>
                <div className="text-slate-500">Thời điểm tải:</div>
                <div className="font-semibold text-slate-900">{file.uploadedAt || '—'}</div>
                {file.note && (
                  <>
                    <div className="text-slate-500">Ghi chú:</div>
                    <div className="text-slate-800">{file.note}</div>
                  </>
                )}
              </div>
              <div className="flex items-start gap-2 rounded-lg bg-blue-50 border border-blue-200 p-2.5 text-[11px] text-blue-900">
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-600" />
                <span>
                  Khi bạn bấm nút <strong>Tải file</strong> và chọn file PDF / Ảnh thật từ máy tính, nội dung file sẽ hiển thị trực tiếp ngay trong khung xem trước này.
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { X, Download, ExternalLink, FileText, Info, Eye, Maximize2, Minimize2 } from 'lucide-react';
import {
  detectPreviewKind,
  downloadFileOrSummary,
  formatFileSize,
  resolveFilePreviewUrl
} from '../../utils/fileStorage.js';
import { readDocxBlocksFromArrayBuffer } from '../../utils/docxReader.js';
import { hasNonEmptyRows, readXlsxWorkbookFromArrayBuffer } from '../../utils/xlsxReader.js';

function DocxParagraph({ block, inTable = false }) {
  const headingClass =
    block.headingLevel === 1
      ? 'text-lg font-bold text-slate-900 pt-2'
      : block.headingLevel === 2
        ? 'text-base font-bold text-slate-900 pt-1.5'
        : block.headingLevel >= 3
          ? 'text-sm font-bold text-slate-800 pt-1'
          : inTable
            ? 'text-xs leading-snug text-slate-800'
            : 'text-sm text-slate-800';

  const alignStyle = block.align && block.align !== 'left' ? { textAlign: block.align } : undefined;

  return (
    <p
      style={alignStyle}
      className={`${headingClass} ${block.isListItem ? 'pl-4 relative' : ''} whitespace-pre-wrap`}
    >
      {block.isListItem && <span className="absolute left-1 text-slate-500">•</span>}
      {block.runs.map((run, rIdx) => {
        const runStyle = {};
        if (run.color) runStyle.color = run.color;
        if (run.fontSizePt) runStyle.fontSize = `${Math.min(Math.max(run.fontSizePt, 10), 22)}px`;
        return (
          <span
            key={rIdx}
            style={Object.keys(runStyle).length > 0 ? runStyle : undefined}
            className={`${run.bold ? 'font-bold' : ''} ${run.italic ? 'italic' : ''} ${run.underline ? 'underline' : ''}`}
          >
            {run.text}
          </span>
        );
      })}
    </p>
  );
}

export default function FileViewerModal({ file, users = [], onClose }) {
  const [textContent, setTextContent] = useState('');
  const [docxBlocks, setDocxBlocks] = useState(null);
  const [xlsxSheets, setXlsxSheets] = useState(null);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [officeError, setOfficeError] = useState('');
  const [isExpanded, setIsExpanded] = useState(false);

  const previewUrl = resolveFilePreviewUrl(file);
  const previewKind = detectPreviewKind(file);
  const uploader = users.find((u) => u.id === file?.uploadedBy);

  useEffect(() => {
    setTextContent('');
    setDocxBlocks(null);
    setXlsxSheets(null);
    setActiveSheetIdx(0);
    setOfficeError('');
    if (!file || !previewUrl) return;

    let active = true;
    if (previewKind === 'text') {
      fetch(previewUrl)
        .then((res) => res.text())
        .then((txt) => {
          if (active) setTextContent(txt);
        })
        .catch(() => {
          if (active) setTextContent('Không thể đọc nội dung văn bản của file.');
        });
    } else if (previewKind === 'docx') {
      fetch(previewUrl)
        .then((res) => res.arrayBuffer())
        .then((buf) => readDocxBlocksFromArrayBuffer(buf))
        .then((blocks) => {
          if (active) setDocxBlocks(blocks);
        })
        .catch((err) => {
          if (active) setOfficeError(err?.message || 'Không thể đọc trực tiếp file Word (.docx).');
        });
    } else if (previewKind === 'xlsx') {
      fetch(previewUrl)
        .then((res) => res.arrayBuffer())
        .then((buf) => readXlsxWorkbookFromArrayBuffer(buf))
        .then(({ sheets }) => {
          if (!active) return;
          const visibleSheets = sheets.filter((s) => !s.hidden);
          const displaySheets = visibleSheets.length > 0 ? visibleSheets : sheets;
          const defaultIdx = displaySheets.findIndex((s) => hasNonEmptyRows(s.rows));
          setXlsxSheets(displaySheets);
          setActiveSheetIdx(defaultIdx >= 0 ? defaultIdx : 0);
        })
        .catch((err) => {
          if (active) setOfficeError(err?.message || 'Không thể đọc trực tiếp file Excel (.xlsx).');
        });
    }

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
      className={`fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 transition-all ${
        isExpanded ? 'p-0' : 'p-4'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label={`Xem tài liệu ${file.fileName}`}
    >
      <div
        className={`w-full bg-white shadow-2xl border border-slate-200 flex flex-col overflow-hidden transition-all ${
          isExpanded
            ? 'h-screen max-w-none max-h-none rounded-none border-0'
            : 'max-w-4xl rounded-xl max-h-[90vh]'
        }`}
      >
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
            <button
              type="button"
              onClick={() => setIsExpanded((v) => !v)}
              title={isExpanded ? 'Thu nhỏ khung xem' : 'Mở rộng toàn màn hình'}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
            >
              {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              {isExpanded ? 'Thu nhỏ' : 'Mở rộng'}
            </button>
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
              className={`max-w-full rounded-lg border border-slate-200 shadow-sm bg-white object-contain ${
                isExpanded ? 'max-h-[86vh]' : 'max-h-[68vh]'
              }`}
            />
          )}

          {previewKind === 'pdf' && previewUrl && (
            <iframe
              title={file.fileName}
              src={previewUrl}
              className={`w-full rounded-lg border border-slate-200 bg-white ${
                isExpanded ? 'h-[86vh]' : 'h-[68vh]'
              }`}
            />
          )}

          {previewKind === 'text' && (
            <pre
              className={`w-full overflow-auto p-4 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-800 whitespace-pre-wrap ${
                isExpanded ? 'h-[86vh]' : 'h-[62vh]'
              }`}
            >
              {textContent || 'Đang tải nội dung file...'}
            </pre>
          )}

          {previewKind === 'docx' && (
            <div
              className={`w-full overflow-auto rounded-lg border border-slate-200 bg-white p-6 sm:p-8 shadow-sm ${
                isExpanded ? 'h-[86vh]' : 'h-[68vh]'
              }`}
            >
              {officeError ? (
                <div className="text-center py-10 space-y-3">
                  <p className="text-xs text-rose-700 font-medium">{officeError}</p>
                  <button
                    type="button"
                    onClick={() => downloadFileOrSummary(enrichedMeta)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Tải file về máy
                  </button>
                </div>
              ) : docxBlocks === null ? (
                <div className="text-xs text-slate-500 text-center py-12">Đang đọc nội dung tài liệu Word (.docx)...</div>
              ) : docxBlocks.length === 0 ? (
                <div className="text-xs text-slate-500 text-center py-12">Tài liệu Word trống hoặc chỉ chứa hình ảnh nhúng. Bạn có thể bấm Tải về để xem đầy đủ.</div>
              ) : (
                <div className={`${isExpanded ? 'max-w-5xl' : 'max-w-3xl'} mx-auto space-y-2.5 text-sm text-slate-800 leading-relaxed`}>
                  {docxBlocks.map((block, bIdx) => {
                    if (block.type === 'table') {
                      return (
                        <div key={bIdx} className="overflow-x-auto my-3">
                          <table className="w-full border-collapse border border-slate-400 text-xs">
                            <tbody>
                              {block.rows.map((row, rIdx) => (
                                <tr key={rIdx}>
                                  {row.map((cell, cIdx) => {
                                    if (typeof cell === 'string') {
                                      return (
                                        <td key={cIdx} className="border border-slate-400 px-2 py-1.5 align-top whitespace-pre-wrap">
                                          {cell}
                                        </td>
                                      );
                                    }
                                    return (
                                      <td
                                        key={cIdx}
                                        colSpan={cell.colSpan > 1 ? cell.colSpan : undefined}
                                        rowSpan={cell.rowSpan > 1 ? cell.rowSpan : undefined}
                                        style={{
                                          backgroundColor: cell.bgColor || undefined,
                                          verticalAlign: cell.vAlign || 'middle'
                                        }}
                                        className="border border-slate-400 px-2 py-1.5"
                                      >
                                        {cell.paragraphs.length > 0 ? (
                                          <div className="space-y-0.5">
                                            {cell.paragraphs.map((p, pIdx) => (
                                              <DocxParagraph key={pIdx} block={p} inTable />
                                            ))}
                                          </div>
                                        ) : null}
                                      </td>
                                    );
                                  })}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      );
                    }

                    return <DocxParagraph key={bIdx} block={block} />;
                  })}
                </div>
              )}
            </div>
          )}

          {previewKind === 'xlsx' && (
            <div
              className={`w-full overflow-auto rounded-lg border border-slate-200 bg-white p-4 shadow-sm ${
                isExpanded ? 'h-[86vh]' : 'h-[68vh]'
              }`}
            >
              {officeError ? (
                <div className="text-center py-10 space-y-3">
                  <p className="text-xs text-rose-700 font-medium">{officeError}</p>
                  <button
                    type="button"
                    onClick={() => downloadFileOrSummary(enrichedMeta)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Tải file về máy
                  </button>
                </div>
              ) : xlsxSheets === null ? (
                <div className="text-xs text-slate-500 text-center py-12">Đang đọc bảng tính Excel (.xlsx)...</div>
              ) : (() => {
                const activeSheet = xlsxSheets[activeSheetIdx] || xlsxSheets[0];
                const activeRows = activeSheet?.rows || [];
                return (
                  <div className="space-y-2.5">
                    {xlsxSheets.length > 1 && (
                      <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-slate-200">
                        {xlsxSheets.map((sheet, sIdx) => (
                          <button
                            key={`${sheet.name}-${sIdx}`}
                            type="button"
                            onClick={() => setActiveSheetIdx(sIdx)}
                            className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                              sIdx === activeSheetIdx
                                ? 'bg-blue-600 text-white'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            {sheet.name}
                          </button>
                        ))}
                      </div>
                    )}
                    {!hasNonEmptyRows(activeRows) ? (
                      <div className="text-xs text-slate-500 text-center py-12">Bảng tính Excel trống.</div>
                    ) : (
                      <table className="w-full border-collapse border border-slate-200 text-xs">
                        <tbody>
                          {activeRows.slice(0, 200).map((row, rIdx) => (
                            <tr key={rIdx} className={rIdx === 0 ? 'bg-slate-100 font-semibold sticky top-0' : 'hover:bg-slate-50'}>
                              {row.map((cell, cIdx) => (
                                <td key={cIdx} className="border border-slate-200 px-2.5 py-1.5 whitespace-nowrap">
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {previewKind === 'download_only' && (
            <div className="max-w-md w-full bg-white rounded-xl border border-slate-200 p-6 text-center space-y-3 shadow-sm">
              <FileText className="w-10 h-10 text-blue-600 mx-auto" />
              <div className="text-sm font-bold text-slate-900">{file.fileName}</div>
              <p className="text-xs text-slate-600">
                Định dạng file này (như <code>.doc</code> cũ hoặc <code>.zip</code>) chưa hỗ trợ xem trực tiếp trên trình duyệt. Bấm <strong>Tải về</strong> để mở trên máy.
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
                  Khi bạn bấm nút <strong>Tải file</strong> và chọn file <strong>PDF / Ảnh / Word (.docx) / Excel (.xlsx)</strong> thật từ máy tính, nội dung file sẽ hiển thị trực tiếp ngay trong khung xem trước này.
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

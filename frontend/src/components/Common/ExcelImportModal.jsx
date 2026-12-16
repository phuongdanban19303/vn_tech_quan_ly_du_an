import React, { useState } from 'react';
import { Upload, Download, AlertTriangle, CheckCircle2, X } from 'lucide-react';
import {
  buildEntityCsvTemplate,
  parseEntityImportRows,
  parseEntityImportText
} from '../../domain/excel-bulk-import.js';
import { readXlsxRowsFromArrayBuffer } from '../../utils/xlsxReader.js';

export function downloadEntityCsvTemplate(entityType, filePrefix = 'mau-import') {
  const csv = buildEntityCsvTemplate(entityType);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filePrefix}-${entityType.toLowerCase()}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export default function ExcelImportModal({
  open,
  entityType,
  title,
  subtitle,
  templateFilePrefix = 'mau-excel',
  context = {},
  previewColumns = [],
  onConfirmImport,
  onClose
}) {
  const [pasteText, setPasteText] = useState('');
  const [preview, setPreview] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  if (!open) return null;

  const handleParsePaste = (text) => {
    setPasteText(text);
    setErrorMsg('');
    if (!text.trim()) {
      setPreview(null);
      return;
    }
    try {
      setPreview(parseEntityImportText(entityType, text, context));
    } catch (err) {
      setPreview(null);
      setErrorMsg(err.message || 'Không thể phân tích nội dung bảng Excel/CSV.');
    }
  };

  const handleFileUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      if (file.name.toLowerCase().endsWith('.xlsx')) {
        const buffer = await file.arrayBuffer();
        const rows = await readXlsxRowsFromArrayBuffer(buffer);
        setPreview(parseEntityImportRows(entityType, rows, context));
      } else {
        const text = await file.text();
        setPasteText(text);
        setPreview(parseEntityImportText(entityType, text, context));
      }
      event.target.value = '';
    } catch (err) {
      setPreview(null);
      setErrorMsg(err.message || 'Không thể đọc file Excel/CSV.');
    }
  };

  const handleConfirm = () => {
    if (!preview || preview.validRows.length === 0) return;
    setErrorMsg('');
    try {
      onConfirmImport(preview.validRows);
      setPasteText('');
      setPreview(null);
      onClose();
    } catch (err) {
      setErrorMsg(err.message || 'Không thể import dữ liệu.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-3xl bg-white rounded-xl p-5 space-y-4 shadow-xl border border-slate-200 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Chọn file Excel (.xlsx / .csv)
              <input type="file" accept=".xlsx,.csv,.tsv,.txt" className="hidden" onChange={handleFileUpload} />
            </label>
            <button
              type="button"
              onClick={() => downloadEntityCsvTemplate(entityType, templateFilePrefix)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-medium cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Tải File Excel mẫu (.csv)
            </button>
          </div>
          <span className="text-[11px] text-slate-500">Không cần cột file đính kèm (upload trực tiếp sau)</span>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Hoặc Copy–Paste trực tiếp bảng từ Excel (Ctrl+C → Ctrl+V):
          </label>
          <textarea
            rows={4}
            value={pasteText}
            onChange={(e) => handleParsePaste(e.target.value)}
            placeholder="Dán dữ liệu bảng (bao gồm dòng tiêu đề cột) từ Excel vào đây..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {preview && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Hợp lệ: {preview.summary.totalRows} dòng
              </span>
              {preview.errorRows.length > 0 && (
                <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-semibold">
                  Bỏ qua {preview.errorRows.length} dòng lỗi
                </span>
              )}
            </div>

            {preview.validRows.length > 0 && (
              <div className="overflow-x-auto border border-slate-200 rounded-lg max-h-48 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      {previewColumns.map((col) => (
                        <th key={col.key} className="py-1.5 px-2.5 font-semibold">{col.label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {preview.validRows.slice(0, 40).map((row, idx) => (
                      <tr key={idx}>
                        {previewColumns.map((col) => (
                          <td key={col.key} className="py-1.5 px-2.5 text-slate-800">
                            {col.render ? col.render(row) : (row[col.key] ?? '—')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {preview.errorRows.length > 0 && (
              <div className="rounded-lg bg-rose-50/70 border border-rose-200 p-2.5 space-y-1 text-[11px] text-rose-800 max-h-28 overflow-y-auto">
                <div className="font-bold">Chi tiết các dòng lỗi (sẽ được bỏ qua):</div>
                {preview.errorRows.map((err, i) => (
                  <div key={i}>• Dòng {err.rowNumber}: {err.reason}</div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer">
            Hủy
          </button>
          <button
            type="button"
            disabled={!preview || preview.validRows.length === 0}
            onClick={handleConfirm}
            className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
          >
            Xác nhận Import {preview?.validRows?.length || 0} dòng
          </button>
        </div>
      </div>
    </div>
  );
}

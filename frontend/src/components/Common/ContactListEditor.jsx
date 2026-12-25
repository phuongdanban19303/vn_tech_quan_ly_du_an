import React from 'react';
import { Plus, Trash2 } from 'lucide-react';

/**
 * Reusable multi-person (Name + Phone only, no job title) contact editor
 * for Partners (Managers / Drivers) and Locations (Managers / Site Receivers).
 */
export default function ContactListEditor({
  title,
  addLabel = 'Thêm người',
  rows = [],
  onChange,
  namePlaceholder = 'Họ và tên',
  phonePlaceholder = 'Số điện thoại'
}) {
  const safeRows = Array.isArray(rows) ? rows : [];

  const handleAdd = () => {
    onChange([...safeRows, { contactName: '', phone: '' }]);
  };

  const handleUpdate = (idx, field, val) => {
    onChange(safeRows.map((row, i) => (i === idx ? { ...row, [field]: val } : row)));
  };

  const handleRemove = (idx) => {
    onChange(safeRows.filter((_, i) => i !== idx));
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-800">{title}</span>
        <button
          type="button"
          onClick={handleAdd}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-blue-200 hover:bg-blue-50 text-blue-700 text-[11px] font-semibold cursor-pointer"
        >
          <Plus className="w-3 h-3" />
          {addLabel}
        </button>
      </div>

      {safeRows.length === 0 ? (
        <div className="text-[11px] text-slate-400">Chưa có — bấm &quot;{addLabel}&quot; để thêm.</div>
      ) : (
        <div className="space-y-1.5">
          {safeRows.map((row, idx) => (
            <div key={idx} className="flex items-center gap-1.5">
              <input
                type="text"
                aria-label={`${title} - Tên ${idx + 1}`}
                value={row.contactName || ''}
                onChange={(e) => handleUpdate(idx, 'contactName', e.target.value)}
                placeholder={namePlaceholder}
                className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                aria-label={`${title} - SĐT ${idx + 1}`}
                value={row.phone || ''}
                onChange={(e) => handleUpdate(idx, 'phone', e.target.value)}
                placeholder={phonePlaceholder}
                className="w-32 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => handleRemove(idx)}
                aria-label={`Xóa ${title} ${idx + 1}`}
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

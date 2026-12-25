import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Eye,
  Folder,
  Trash2
} from 'lucide-react';
import { formatFileSize, groupFilesByFolder } from '../../utils/fileUploadQueue.js';
import { useConfirm } from '../../contexts/ConfirmContext.jsx';

export default function AttachmentFolderTree({
  files = [],
  onOpenFile,
  onRemoveFile,
  onRemoveFolder,
  canRemove = true
}) {
  const confirm = useConfirm();
  const [collapsed, setCollapsed] = useState(() => new Set());
  const groups = useMemo(() => groupFilesByFolder(files), [files]);

  if (!Array.isArray(files) || files.length === 0) {
    return null;
  }

  const toggleFolder = (folderPath) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(folderPath)) next.delete(folderPath);
      else next.add(folderPath);
      return next;
    });
  };

  const rootGroup = groups.find((g) => g.folderPath === '');
  const folderGroups = groups.filter((g) => g.folderPath !== '');

  const renderFileRow = (file, idx) => {
    const label = file.fileName || file.name || `Tệp ${idx + 1}`;
    return (
      <div
        key={file.id || file.fileId || `${label}-${idx}`}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs max-w-full"
      >
        <button
          type="button"
          onClick={() => onOpenFile?.(file)}
          className="inline-flex items-center gap-1.5 text-slate-800 hover:text-blue-700 font-medium truncate cursor-pointer"
          title={file.relativePath || label}
        >
          <Eye className="w-3.5 h-3.5 text-blue-600 shrink-0" />
          <span className="truncate max-w-[240px]">{label}</span>
          {file.version ? <span className="text-[10px] text-slate-400">(v{file.version})</span> : null}
          {file.sizeBytes ? <span className="text-[10px] text-slate-400 tabular-nums">{formatFileSize(file.sizeBytes)}</span> : null}
        </button>
        {canRemove && onRemoveFile && (
          <button
            type="button"
            onClick={async () => {
              const ok = await confirm({
                title: 'Xác nhận xóa file',
                message: `Bạn có chắc chắn muốn xóa file "${label}"? Thao tác này không thể hoàn tác.`
              });
              if (ok) onRemoveFile(file);
            }}
            aria-label={`Xóa file ${label}`}
            className="text-slate-400 hover:text-rose-600 p-0.5 rounded cursor-pointer shrink-0"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-2">
      {rootGroup && (
        <div className="flex flex-wrap gap-1.5">
          {rootGroup.items.map((file, idx) => renderFileRow(file, idx))}
        </div>
      )}

      {folderGroups.map((group) => {
        const isClosed = collapsed.has(group.folderPath);
        return (
          <div key={group.folderPath} className="rounded-lg border border-indigo-100 bg-indigo-50/30 overflow-hidden">
            <div className="w-full px-3 py-1.5 flex items-center justify-between gap-2 text-left text-xs font-semibold text-indigo-900 hover:bg-indigo-50">
              <button
                type="button"
                onClick={() => toggleFolder(group.folderPath)}
                className="flex-1 inline-flex items-center gap-1.5 min-w-0 text-left cursor-pointer"
              >
                {isClosed ? <ChevronRight className="w-3.5 h-3.5 shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 shrink-0" />}
                <Folder className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span className="truncate">{group.folderPath}</span>
              </button>
              <div className="inline-flex items-center gap-1.5 shrink-0">
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white border border-indigo-200 text-indigo-700">
                  {group.items.length} file
                </span>
                {canRemove && (onRemoveFolder || onRemoveFile) && (
                  <button
                    type="button"
                    aria-label={`Xóa thư mục ${group.folderPath}`}
                    title={`Xóa toàn bộ thư mục "${group.folderPath}"`}
                    onClick={async () => {
                      const ok = await confirm({
                        title: 'Xác nhận xóa thư mục',
                        message: `Bạn có chắc chắn muốn xóa thư mục "${group.folderPath}" (${group.items.length} file)? Thao tác này không thể hoàn tác.`
                      });
                      if (!ok) return;
                      if (onRemoveFolder) {
                        onRemoveFolder(group.folderPath, group.items);
                      } else if (onRemoveFile) {
                        for (const f of group.items) {
                          await onRemoveFile(f);
                        }
                      }
                    }}
                    className="text-slate-400 hover:text-rose-600 p-0.5 rounded cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {!isClosed && (
              <div className="p-2 flex flex-wrap gap-1.5 bg-white border-t border-indigo-100">
                {group.items.map((file, idx) => renderFileRow(file, idx))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

import React, { useRef, useState } from 'react';
import { Eye, FileText, Trash2, Upload } from 'lucide-react';
import type { AppUser } from '../../contexts/AuthContext';
import {
  type AttachmentItem,
  createHardCopyAttachment,
  hasHardCopyAttachment,
  openAttachmentFile,
  uploadTaskFile
} from '../../utils/taskHelpers';

interface FileUploadSectionProps {
  label?: string;
  files: AttachmentItem[];
  currentUser?: AppUser | null;
  onChange: (nextFiles: AttachmentItem[]) => void;
  onHardCopyAdded?: () => void;
}

export default function FileUploadSection({
  label = 'Tệp đính kèm',
  files,
  currentUser,
  onChange,
  onHardCopyAdded
}: FileUploadSectionProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const safeFiles = Array.isArray(files) ? files : [];
  const hasHardCopy = hasHardCopyAttachment(safeFiles);

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    if (selected.length === 0) return;
    setError('');
    setUploading(true);
    try {
      const uploadedItems: AttachmentItem[] = [];
      for (const file of selected) {
        const item = await uploadTaskFile(file);
        uploadedItems.push(item);
      }
      onChange([...safeFiles, ...uploadedItems]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tải file thất bại.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleHardCopy = () => {
    if (hasHardCopy) return;
    const hc = createHardCopyAttachment(currentUser?.id || '', currentUser?.fullName || '');
    onChange([...safeFiles, hc]);
    onHardCopyAdded?.();
  };

  return (
    <div className="space-y-2 text-xs">
      <div className="font-semibold text-slate-700">
        {label} ({safeFiles.length})
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-2.5">
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 bg-white text-blue-700 font-semibold cursor-pointer disabled:opacity-50"
        >
          <Upload className="w-3.5 h-3.5" />
          {uploading ? 'Đang tải...' : 'Tải file'}
        </button>

        <button
          type="button"
          disabled={hasHardCopy || uploading}
          onClick={handleHardCopy}
          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
            hasHardCopy
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
              : 'bg-amber-50 border-amber-300 text-amber-800'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          {hasHardCopy ? 'Đã nhận ✓' : 'Đã nhận'}
        </button>

        <input
          ref={inputRef}
          type="file"
          multiple
          className="hidden"
          onChange={handleFilesSelected}
        />
      </div>

      {error && <div className="text-[11px] text-rose-600">{error}</div>}

      {safeFiles.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {safeFiles.map((att, idx) => {
            const name = att.fileName || att.originalFileName || `Tệp #${idx + 1}`;
            const isHc = att.storageRef === 'hardcopy://physical' || att.fileType === 'HARD_COPY';
            return (
              <div
                key={att.id || att.fileId || idx}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 border border-slate-200 text-[11px] max-w-full"
              >
                <button
                  type="button"
                  onClick={() => !isHc && openAttachmentFile(att)}
                  className="inline-flex items-center gap-1 text-slate-800 font-medium truncate cursor-pointer"
                >
                  <Eye className="w-3 h-3 text-blue-600 shrink-0" />
                  <span className="truncate max-w-[180px]">{name}</span>
                </button>
                <button
                  type="button"
                  aria-label={`Xóa tệp ${name}`}
                  onClick={() =>
                    onChange(
                      safeFiles.filter(
                        (f, i) => (f.id || f.fileId || i) !== (att.id || att.fileId || idx)
                      )
                    )
                  }
                  className="p-0.5 text-rose-500 hover:text-rose-700 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FolderUp,
  Loader2,
  RotateCcw,
  Trash2,
  Upload,
  X,
  FileText
} from 'lucide-react';
import {
  DEFAULT_UPLOAD_CONCURRENCY,
  formatFileSize,
  groupFilesByFolder,
  prepareUploadEntries,
  readDroppedEntries,
  uploadBatchWithConcurrency
} from '../../utils/fileUploadQueue.js';

function supportsDirectoryUpload() {
  if (typeof document === 'undefined') return true;
  const input = document.createElement('input');
  return 'webkitdirectory' in input;
}

export default function SmartFileUploader({
  accept = '',
  buttonLabel = 'Tải file',
  folderButtonLabel = 'Chọn thư mục',
  hint = 'Kéo thả file hoặc nguyên thư mục vào đây',
  fileInputAriaLabel = 'Chọn nhiều file',
  disabled = false,
  existingFiles = [],
  concurrency = DEFAULT_UPLOAD_CONCURRENCY,
  compact = true,
  allowHardCopy = true,
  hardCopyButtonLabel = 'Đã nhận',
  hardCopyLabel = 'Đã nhận (Bản cứng)',
  hardCopyButtonClass = 'bg-amber-50 border-amber-300 hover:bg-amber-100 text-amber-800',
  onUploadFile,
  onError
}) {
  const fileInputRef = useRef(null);
  const folderInputRef = useRef(null);
  const abortRef = useRef(null);
  const canPickFolder = useMemo(() => supportsDirectoryUpload(), []);

  const [dragging, setDragging] = useState(false);
  const [singleBusy, setSingleBusy] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [phase, setPhase] = useState('preview'); // preview | uploading | done
  const [queueData, setQueueData] = useState({
    valid: [],
    duplicates: [],
    rejected: [],
    ignoredJunkCount: 0,
    totalValidBytes: 0
  });
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [includeDuplicates, setIncludeDuplicates] = useState(false);
  const [statusMap, setStatusMap] = useState({});
  const [errorMap, setErrorMap] = useState({});
  const [collapsedFolders, setCollapsedFolders] = useState(() => new Set());
  const [progress, setProgress] = useState({ completed: 0, total: 0 });
  const [inlineNotice, setInlineNotice] = useState('');

  const allSelectableEntries = useMemo(
    () => (includeDuplicates ? [...queueData.valid, ...queueData.duplicates] : queueData.valid),
    [includeDuplicates, queueData]
  );

  const folderGroups = useMemo(
    () => groupFilesByFolder(allSelectableEntries),
    [allSelectableEntries]
  );

  const hasHardCopy = useMemo(
    () =>
      (Array.isArray(existingFiles) ? existingFiles : []).some(
        (f) =>
          f?.mimeType === 'application/x-hard-copy' ||
          f?.storageRef === 'hardcopy://physical' ||
          f?.fileType === 'HARD_COPY' ||
          f?.fileName === hardCopyLabel ||
          f?.originalFileName === hardCopyLabel
      ),
    [existingFiles, hardCopyLabel]
  );

  const resetInputs = () => {
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (folderInputRef.current) folderInputRef.current.value = '';
  };

  const closeModal = () => {
    if (phase === 'uploading') {
      abortRef.current?.abort();
    }
    setModalOpen(false);
    setPhase('preview');
    setStatusMap({});
    setErrorMap({});
    setProgress({ completed: 0, total: 0 });
    resetInputs();
  };

  const handleIncomingItems = async (rawItems) => {
    setInlineNotice('');
    const prepared = prepareUploadEntries(rawItems, {
      acceptedExtensions: accept,
      existingFiles
    });

    const totalPicked = prepared.valid.length + prepared.duplicates.length + prepared.rejected.length;
    if (totalPicked === 0) {
      const msg = prepared.ignoredJunkCount > 0
        ? `Thư mục chỉ có ${prepared.ignoredJunkCount} file rác hệ thống, không có file hợp lệ.`
        : 'Không tìm thấy file hợp lệ để tải lên.';
      setInlineNotice(msg);
      onError?.(msg);
      resetInputs();
      return;
    }

    const isSimpleSingle = prepared.valid.length === 1
      && prepared.duplicates.length === 0
      && prepared.rejected.length === 0
      && prepared.ignoredJunkCount === 0
      && !prepared.valid[0].folderPath;

    if (isSimpleSingle && typeof onUploadFile === 'function') {
      const entry = prepared.valid[0];
      setSingleBusy(true);
      try {
        await onUploadFile(entry.file, { relativePath: entry.relativePath, folderPath: entry.folderPath });
      } catch (err) {
        const msg = err?.message || 'Tải file thất bại.';
        setInlineNotice(msg);
        onError?.(msg);
      } finally {
        setSingleBusy(false);
        resetInputs();
      }
      return;
    }

    setQueueData(prepared);
    setSelectedIds(new Set(prepared.valid.map((x) => x.id)));
    setIncludeDuplicates(false);
    setStatusMap({});
    setErrorMap({});
    setCollapsedFolders(new Set());
    setPhase('preview');
    setProgress({ completed: 0, total: 0 });
    setModalOpen(true);
    resetInputs();
  };

  const handleFileChange = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    await handleIncomingItems(
      files.map((file) => ({ file, relativePath: file.webkitRelativePath || '' }))
    );
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    if (disabled || singleBusy) return;
    const dropped = await readDroppedEntries(e.dataTransfer);
    if (dropped.length === 0) return;
    await handleIncomingItems(dropped);
  };

  const runUpload = async (entriesToUpload) => {
    if (!entriesToUpload.length || typeof onUploadFile !== 'function') return;
    const controller = new AbortController();
    abortRef.current = controller;
    setPhase('uploading');
    setProgress({ completed: 0, total: entriesToUpload.length });

    setStatusMap((prev) => {
      const next = { ...prev };
      for (const entry of entriesToUpload) next[entry.id] = 'queued';
      return next;
    });
    setErrorMap((prev) => {
      const next = { ...prev };
      for (const entry of entriesToUpload) delete next[entry.id];
      return next;
    });

    await uploadBatchWithConcurrency(
      entriesToUpload,
      async (entry) => onUploadFile(entry.file, { relativePath: entry.relativePath, folderPath: entry.folderPath }),
      {
        concurrency,
        signal: controller.signal,
        onProgress: ({ entryId, status, errorMessage, completed, total }) => {
          setStatusMap((prev) => ({ ...prev, [entryId]: status }));
          if (status === 'error' && errorMessage) {
            setErrorMap((prev) => ({ ...prev, [entryId]: errorMessage }));
          }
          setProgress({ completed, total });
        }
      }
    );

    abortRef.current = null;
    setPhase('done');
  };

  const handleAddHardCopy = async () => {
    if (!onUploadFile || disabled || singleBusy || hasHardCopy) return;
    setSingleBusy(true);
    setInlineNotice('');
    try {
      const hardCopyFile = new File([hardCopyLabel], `${hardCopyLabel}.txt`, {
        type: 'application/x-hard-copy'
      });
      Object.defineProperty(hardCopyFile, '__isHardCopy', { value: true });
      await onUploadFile(hardCopyFile, { relativePath: '', isHardCopy: true });
    } catch (err) {
      const msg = err?.message || 'Không thể đánh dấu bản cứng.';
      setInlineNotice(msg);
      onError?.(msg);
    } finally {
      setSingleBusy(false);
    }
  };

  const handleStartUpload = () => {
    const chosen = allSelectableEntries.filter((e) => selectedIds.has(e.id));
    if (chosen.length === 0) return;
    runUpload(chosen);
  };

  const handleRetryFailed = () => {
    const failedEntries = allSelectableEntries.filter((e) => statusMap[e.id] === 'error');
    if (failedEntries.length === 0) return;
    runUpload(failedEntries);
  };

  const toggleEntry = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleFolderSelect = (items) => {
    const ids = items.map((x) => x.id);
    const allChecked = ids.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (allChecked) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  };

  const toggleFolderCollapse = (folderPath) => {
    setCollapsedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderPath)) next.delete(folderPath);
      else next.add(folderPath);
      return next;
    });
  };

  const handleToggleDuplicates = (checked) => {
    setIncludeDuplicates(checked);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const dup of queueData.duplicates) {
        if (checked) next.add(dup.id);
        else next.delete(dup.id);
      }
      return next;
    });
  };

  const selectedCount = allSelectableEntries.filter((e) => selectedIds.has(e.id)).length;
  const failedCount = allSelectableEntries.filter((e) => statusMap[e.id] === 'error').length;
  const successCount = allSelectableEntries.filter((e) => statusMap[e.id] === 'success').length;
  const pct = progress.total > 0 ? Math.round((progress.completed / progress.total) * 100) : 0;

  return (
    <div className="space-y-1.5">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed transition ${
          compact ? 'px-2.5 py-2' : 'px-4 py-3.5'
        } ${
          dragging
            ? 'border-blue-500 bg-blue-50/70'
            : 'border-slate-300 bg-slate-50/60 hover:border-blue-400'
        } ${disabled ? 'opacity-60 pointer-events-none' : ''}`}
      >
        {(hint || singleBusy) && (
          <div className="flex items-center gap-2 text-[11px] text-slate-600 min-w-0">
            {singleBusy ? (
              <Loader2 className="w-3.5 h-3.5 text-blue-600 animate-spin shrink-0" />
            ) : (
              <Upload className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            )}
            <span className="truncate">
              {singleBusy ? 'Đang tải file lên...' : hint}
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={disabled || singleBusy}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-blue-200 hover:bg-blue-50 text-blue-700 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-3 h-3" />
            {buttonLabel}
          </button>

          {canPickFolder && (
            <button
              type="button"
              disabled={disabled || singleBusy}
              onClick={() => folderInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-indigo-200 hover:bg-indigo-50 text-indigo-700 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
            >
              <FolderUp className="w-3 h-3" />
              {folderButtonLabel}
            </button>
          )}

          {allowHardCopy && onUploadFile && (
            <button
              type="button"
              disabled={disabled || singleBusy || hasHardCopy}
              onClick={handleAddHardCopy}
              title={hasHardCopy ? 'Đã xác nhận nhận bản cứng' : hardCopyButtonLabel}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                hasHardCopy ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : hardCopyButtonClass
              }`}
            >
              <FileText className="w-3 h-3" />
              {hasHardCopy ? `${hardCopyButtonLabel} ✓` : hardCopyButtonLabel}
            </button>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          aria-label={fileInputAriaLabel}
          multiple
          accept={accept || undefined}
          className="hidden"
          onChange={handleFileChange}
        />
        <input
          ref={folderInputRef}
          type="file"
          aria-label="Chọn thư mục"
          multiple
          webkitdirectory=""
          directory=""
          className="hidden"
          onChange={handleFileChange}
        />
      </div>

      {inlineNotice && (
        <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1 flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{inlineNotice}</span>
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Tải lên nhiều file và thư mục"
        >
          <div className="w-full max-w-2xl max-h-[85vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
            {/* Header */}
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {phase === 'preview'
                    ? 'Xem trước danh sách file tải lên'
                    : phase === 'uploading'
                      ? 'Đang tải lên...'
                      : 'Hoàn tất tải lên'}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Hợp lệ: <strong>{queueData.valid.length}</strong> file ({formatFileSize(queueData.totalValidBytes)})
                  {queueData.duplicates.length > 0 && ` · Trùng: ${queueData.duplicates.length}`}
                  {queueData.rejected.length > 0 && ` · Không hợp lệ: ${queueData.rejected.length}`}
                  {queueData.ignoredJunkCount > 0 && ` · Bỏ qua ${queueData.ignoredJunkCount} file rác`}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Đóng cửa sổ tải file"
                className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Progress Bar */}
            {(phase === 'uploading' || phase === 'done') && (
              <div className="px-5 py-3 border-b border-slate-100 bg-blue-50/40 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>
                    Đã xử lý {progress.completed}/{progress.total} file ({pct}%)
                  </span>
                  <span className="text-[11px] text-slate-600">
                    Thành công: <strong className="text-emerald-700">{successCount}</strong>
                    {failedCount > 0 && (
                      <> · Lỗi: <strong className="text-rose-700">{failedCount}</strong></>
                    )}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-200 ${failedCount > 0 && phase === 'done' ? 'bg-amber-500' : 'bg-blue-600'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            )}

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
              {queueData.duplicates.length > 0 && phase === 'preview' && (
                <label className="flex items-center gap-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeDuplicates}
                    onChange={(e) => handleToggleDuplicates(e.target.checked)}
                    className="rounded border-amber-400"
                  />
                  <span>
                    Phát hiện <strong>{queueData.duplicates.length}</strong> file trùng tên &amp; dung lượng (tích vào nếu muốn tải lại).
                  </span>
                </label>
              )}

              {folderGroups.map((group) => {
                const isCollapsed = collapsedFolders.has(group.folderPath);
                const allChecked = group.items.every((item) => selectedIds.has(item.id));
                return (
                  <div key={group.folderPath || '__root__'} className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-3 py-2 bg-slate-50 border-b border-slate-100 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => toggleFolderCollapse(group.folderPath)}
                        className="flex items-center gap-1.5 font-bold text-slate-800 cursor-pointer min-w-0"
                      >
                        {isCollapsed ? <ChevronRight className="w-3.5 h-3.5 shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 shrink-0" />}
                        <span className="truncate">{group.folderLabel}</span>
                        <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-semibold text-slate-600">
                          {group.items.length} file
                        </span>
                      </button>

                      {phase === 'preview' && (
                        <button
                          type="button"
                          onClick={() => toggleFolderSelect(group.items)}
                          className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer shrink-0"
                        >
                          {allChecked ? 'Bỏ chọn cả thư mục' : 'Chọn cả thư mục'}
                        </button>
                      )}
                    </div>

                    {!isCollapsed && (
                      <div className="divide-y divide-slate-100">
                        {group.items.map((entry) => {
                          const st = statusMap[entry.id];
                          const errMsg = errorMap[entry.id];
                          return (
                            <div key={entry.id} className="px-3 py-2 flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                {phase === 'preview' && (
                                  <input
                                    type="checkbox"
                                    checked={selectedIds.has(entry.id)}
                                    onChange={() => toggleEntry(entry.id)}
                                    className="rounded border-slate-300 shrink-0"
                                  />
                                )}
                                <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <div className="min-w-0">
                                  <div className="font-medium text-slate-800 truncate">{entry.fileName}</div>
                                  {errMsg && <div className="text-[11px] text-rose-600">{errMsg}</div>}
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <span className="text-[11px] text-slate-400 tabular-nums">{formatFileSize(entry.sizeBytes)}</span>
                                {st === 'uploading' && <Loader2 className="w-3.5 h-3.5 text-blue-600 animate-spin" />}
                                {st === 'success' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                                {st === 'error' && <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />}
                                {st === 'queued' && <span className="text-[10px] text-slate-400">Chờ</span>}
                                {phase === 'preview' && (
                                  <button
                                    type="button"
                                    onClick={() => toggleEntry(entry.id)}
                                    aria-label={`Bỏ file ${entry.fileName}`}
                                    className="p-1 rounded hover:bg-slate-100 text-slate-400 hover:text-rose-600 cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

              {queueData.rejected.length > 0 && (
                <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 space-y-1.5">
                  <div className="text-[11px] font-bold text-rose-800">
                    File bị loại ({queueData.rejected.length}):
                  </div>
                  {queueData.rejected.map((rej, idx) => (
                    <div key={`${rej.relativePath}-${idx}`} className="text-[11px] text-rose-700 flex items-center justify-between gap-2">
                      <span className="truncate font-medium">{rej.relativePath || rej.fileName}</span>
                      <span className="shrink-0">{rej.reason}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-end gap-2">
              {phase === 'preview' && (
                <>
                  <button
                    type="button"
                    onClick={closeModal}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    disabled={selectedCount === 0}
                    onClick={handleStartUpload}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Bắt đầu tải lên ({selectedCount} file)
                  </button>
                </>
              )}

              {phase === 'uploading' && (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="px-3 py-1.5 rounded-lg border border-rose-300 bg-white hover:bg-rose-50 text-xs font-semibold text-rose-700 cursor-pointer"
                >
                  Hủy tải lên
                </button>
              )}

              {phase === 'done' && (
                <>
                  {failedCount > 0 && (
                    <button
                      type="button"
                      onClick={handleRetryFailed}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Thử lại file lỗi ({failedCount})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={closeModal}
                    className="px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    Đóng
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

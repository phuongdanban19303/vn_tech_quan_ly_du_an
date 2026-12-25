import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  FolderKanban,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X
} from 'lucide-react';
import PaginationBar from '../Common/PaginationBar.jsx';
import { usePagination } from '../../hooks/usePagination.js';
import { useConfirm } from '../../contexts/ConfirmContext.jsx';

export const PINNED_PROJECTS_STORAGE_KEY = 'vntech_pinned_projects_v1';

const COMPLETED_STATUSES = new Set(['completed', 'done', 'closed', 'archived', 'accepted']);

function isCompletedProject(project) {
  const status = String(project?.status || '').trim().toLowerCase();
  return COMPLETED_STATUSES.has(status);
}

function readPinnedIds() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PINNED_PROJECTS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
  } catch {
    return [];
  }
}

function writePinnedIds(ids) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PINNED_PROJECTS_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage errors
  }
}

export default function ProjectPickerModal({
  open,
  projects = [],
  activeProjectId = '',
  isLeader = false,
  onSelectProject,
  onCreateNew,
  onEditProject,
  onDeleteProject,
  onClose
}) {
  const confirmDelete = useConfirm();
  const [search, setSearch] = useState('');
  const [filterTab, setFilterTab] = useState('all'); // all | pinned | active | completed
  const [pinnedIds, setPinnedIds] = useState(() => readPinnedIds());

  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);

  const togglePin = (projectId) => {
    setPinnedIds((prev) => {
      const next = prev.includes(projectId)
        ? prev.filter((id) => id !== projectId)
        : [projectId, ...prev];
      writePinnedIds(next);
      return next;
    });
  };

  const counts = useMemo(() => {
    let pinned = 0;
    let active = 0;
    let completed = 0;
    for (const proj of projects || []) {
      if (!proj) continue;
      if (pinnedSet.has(proj.id)) pinned += 1;
      if (isCompletedProject(proj)) completed += 1;
      else active += 1;
    }
    return { all: (projects || []).length, pinned, active, completed };
  }, [projects, pinnedSet]);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (projects || [])
      .filter((proj) => {
        if (!proj) return false;
        const done = isCompletedProject(proj);
        if (filterTab === 'pinned' && !pinnedSet.has(proj.id)) return false;
        if (filterTab === 'active' && done) return false;
        if (filterTab === 'completed' && !done) return false;
        if (q) {
          const text = [proj.code, proj.name, proj.investorName, proj.description]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!text.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const aPin = pinnedSet.has(a.id) ? 1 : 0;
        const bPin = pinnedSet.has(b.id) ? 1 : 0;
        if (aPin !== bPin) return bPin - aPin;
        const aActive = a.id === activeProjectId ? 1 : 0;
        const bActive = b.id === activeProjectId ? 1 : 0;
        if (aActive !== bActive) return bActive - aActive;
        return String(a.code || '').localeCompare(String(b.code || ''));
      });
  }, [projects, search, filterTab, pinnedSet, activeProjectId]);

  const pagination = usePagination(filteredProjects, {
    defaultPageSize: 9,
    resetKey: `${search}|${filterTab}|${open}`
  });

  if (!open) return null;

  const tabs = [
    { id: 'all', label: `Tất cả (${counts.all})` },
    { id: 'pinned', label: `Đã ghim (${counts.pinned})` },
    { id: 'active', label: `Đang triển khai (${counts.active})` },
    { id: 'completed', label: `Hoàn thành (${counts.completed})` }
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Chọn dự án triển khai"
    >
      <div
        className="w-full max-w-5xl max-h-[88vh] bg-slate-50 rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-white border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
              <FolderKanban className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Chọn Dự án Triển khai</h2>
              <p className="text-[11px] text-slate-500">
                Hiển thị đầy đủ mã, tên và trạng thái dự án để tránh chọn nhầm · Ghim ★ các dự án hay làm
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onCreateNew && (
              <button
                type="button"
                onClick={onCreateNew}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tạo mới dự án
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng bảng chọn dự án"
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search & Filter Tabs */}
        <div className="px-5 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo mã hoặc tên dự án..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white pl-9 pr-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  filterTab === tab.id
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Card Grid Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {filteredProjects.length === 0 ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-xl p-10 text-center text-xs text-slate-500">
              Không tìm thấy dự án nào khớp bộ lọc hiện tại.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {pagination.pageItems.map((proj) => {
                const isActive = proj.id === activeProjectId;
                const isPinned = pinnedSet.has(proj.id);
                const done = isCompletedProject(proj);
                const realProjectId = proj.projectId || null;
                const realBidId = proj.bidPackageId || null;

                return (
                  <div
                    key={proj.id}
                    className={`relative rounded-xl border p-4 bg-white transition flex flex-col justify-between gap-3 hover:shadow-md ${
                      isActive
                        ? 'border-blue-500 ring-2 ring-blue-500/20 bg-blue-50/20'
                        : 'border-slate-200 hover:border-blue-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[11px] font-bold tracking-wide">
                        {proj.code}
                      </span>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${
                            done
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-sky-50 text-sky-700 border-sky-200'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${done ? 'bg-emerald-500' : 'bg-sky-500'}`}
                          />
                          {done ? 'Hoàn thành' : 'Đang triển khai'}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            togglePin(proj.id);
                          }}
                          aria-label={isPinned ? `Bỏ ghim dự án ${proj.code}` : `Ghim dự án ${proj.code}`}
                          title={isPinned ? 'Bỏ ghim dự án' : 'Ghim dự án lên đầu'}
                          className={`p-1 rounded-md hover:bg-amber-50 cursor-pointer ${
                            isPinned ? 'text-amber-500' : 'text-slate-300 hover:text-amber-400'
                          }`}
                        >
                          <Star className={`w-3.5 h-3.5 ${isPinned ? 'fill-amber-400' : ''}`} />
                        </button>
                        {isLeader && realProjectId && onEditProject && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onClose?.();
                              onEditProject(proj.linkedProject || { id: realProjectId, code: proj.code, name: proj.name });
                            }}
                            aria-label={`Chỉnh sửa dự án ${proj.code}`}
                            title="Chỉnh sửa dự án"
                            className="p-1 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {isLeader && (realProjectId || realBidId) && onDeleteProject && (
                          <button
                            type="button"
                            onClick={async (e) => {
                              e.stopPropagation();
                              const ok = await confirmDelete({
                                title: realProjectId ? 'Xác nhận xóa dự án' : 'Xác nhận xóa gói thầu',
                                message: `Xóa "${proj.name}" (${proj.code}) cùng toàn bộ dữ liệu liên quan?`,
                                confirmLabel: realProjectId ? 'Xóa dự án' : 'Xóa gói thầu'
                              });
                              if (ok) {
                                onDeleteProject(proj);
                              }
                            }}
                            aria-label={`Xóa dự án ${proj.code}`}
                            title={realProjectId ? 'Xóa dự án' : 'Xóa gói thầu'}
                            className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onSelectProject?.(proj.id);
                        onClose?.();
                      }}
                      className="text-left space-y-1.5 cursor-pointer flex-1"
                    >
                      <div className="text-xs font-bold text-slate-900 leading-snug hover:text-blue-700">
                        {proj.name}
                      </div>
                      {proj.investorName && (
                        <div className="text-[11px] text-slate-500 line-clamp-1">
                          Chủ đầu tư: {proj.investorName}
                        </div>
                      )}
                    </button>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                      {isActive ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-blue-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Đang chọn
                        </span>
                      ) : (
                        <span className="text-slate-400">Nhấn vào thẻ để mở</span>
                      )}
                      <span className="text-slate-400">Esc để đóng</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <PaginationBar
            {...pagination}
            pageSizeOptions={[9, 18, 36]}
            itemLabel="dự án"
            onPageChange={pagination.setPage}
            onPageSizeChange={pagination.setPageSize}
          />
        </div>
      </div>
    </div>
  );
}

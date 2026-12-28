import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  FolderKanban,
  Gavel,
  Lock,
  Pencil,
  Plus,
  Search,
  Trash2,
  Truck,
  CheckCircle2
} from 'lucide-react';
import { formatVnd } from '../utils/formatters.js';
import { ENTITY_STAGES } from '../utils/workspaceContext.js';
import PaginationBar from '../components/Common/PaginationBar.jsx';
import { usePagination } from '../hooks/usePagination.js';
import { useConfirm } from '../contexts/ConfirmContext.jsx';

const STAGE_TABS = [
  { id: 'ALL', label: 'Tất cả' },
  { id: ENTITY_STAGES.BIDDING, label: 'Đang đấu thầu' },
  { id: ENTITY_STAGES.EXECUTION, label: 'Đang triển khai' },
  { id: ENTITY_STAGES.COMPLETED, label: 'Hoàn thành' }
];

const STAGE_META = {
  [ENTITY_STAGES.BIDDING]: {
    label: 'GĐ1 · Đấu thầu',
    cls: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    icon: Gavel
  },
  [ENTITY_STAGES.EXECUTION]: {
    label: 'GĐ2 · Triển khai',
    cls: 'bg-sky-50 text-sky-700 border-sky-200',
    icon: Truck
  },
  [ENTITY_STAGES.COMPLETED]: {
    label: 'Hoàn thành',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: CheckCircle2
  }
};

export default function ProjectsHubPage({
  entities = [],
  searchQuery = '',
  isLeader = true,
  onOpenEntity,
  onCreateNew,
  onCreateBidPackage,
  onEditProject,
  onDeleteProject
}) {
  const confirm = useConfirm();
  const [typeFilter, setTypeFilter] = useState('ALL'); // ALL | project | contract
  const [stageFilter, setStageFilter] = useState('ALL');
  const [localQuery, setLocalQuery] = useState('');

  const counts = useMemo(() => {
    let bidding = 0;
    let execution = 0;
    let completed = 0;
    for (const e of entities) {
      if (e.stage === ENTITY_STAGES.BIDDING) bidding += 1;
      else if (e.stage === ENTITY_STAGES.COMPLETED) completed += 1;
      else execution += 1;
    }
    return { total: entities.length, bidding, execution, completed };
  }, [entities]);

  const effectiveQuery = (localQuery || searchQuery || '').trim().toLowerCase();

  const filtered = useMemo(() => {
    return (entities || []).filter((entity) => {
      if (!entity) return false;
      if (typeFilter !== 'ALL' && (entity.recordType || 'project') !== typeFilter) return false;
      if (stageFilter !== 'ALL' && entity.stage !== stageFilter) return false;
      if (effectiveQuery) {
        const hay = [entity.code, entity.name, entity.linkedBid?.period].filter(Boolean).join(' ').toLowerCase();
        if (!hay.includes(effectiveQuery)) return false;
      }
      return true;
    });
  }, [entities, typeFilter, stageFilter, effectiveQuery]);

  const pagination = usePagination(filtered, {
    defaultPageSize: 12,
    resetKey: `${typeFilter}|${stageFilter}|${effectiveQuery}`
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <FolderKanban className="w-5 h-5 text-blue-600" />
            Dự án &amp; Hợp đồng
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Dự án chạy đủ quy trình đấu thầu &amp; triển khai; Hợp đồng không qua dự thầu và tùy chọn các bước áp dụng.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onCreateNew?.('contract')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Tạo Hợp đồng
          </button>
          <button
            type="button"
            onClick={() => onCreateNew?.('project')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Tạo mới Dự án
          </button>
        </div>
      </div>

      {/* KPI Filter Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { id: 'ALL', label: 'Tổng cộng', val: counts.total, cls: 'text-slate-900' },
          { id: ENTITY_STAGES.BIDDING, label: 'Đang đấu thầu (GĐ1)', val: counts.bidding, cls: 'text-indigo-700' },
          { id: ENTITY_STAGES.EXECUTION, label: 'Đang triển khai (GĐ2)', val: counts.execution, cls: 'text-sky-700' },
          { id: ENTITY_STAGES.COMPLETED, label: 'Đã hoàn thành', val: counts.completed, cls: 'text-emerald-700' }
        ].map((card) => (
          <button
            key={card.id}
            type="button"
            onClick={() => setStageFilter(card.id)}
            className={`text-left bg-white rounded-xl border p-3.5 transition cursor-pointer hover:shadow-sm ${
              stageFilter === card.id ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-slate-200'
            }`}
          >
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{card.label}</div>
            <div className={`text-xl font-bold mt-0.5 tabular-nums ${card.cls}`}>{card.val}</div>
          </button>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'ALL', label: 'Tất cả loại' },
            { id: 'project', label: 'Dự án' },
            { id: 'contract', label: 'Hợp đồng' }
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTypeFilter(t.id)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                typeFilter === t.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
              }`}
            >
              {t.label}
            </button>
          ))}
          <span className="h-4 w-px bg-slate-200 mx-1" />
          {STAGE_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStageFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                stageFilter === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={localQuery}
            onChange={(e) => setLocalQuery(e.target.value)}
            placeholder="Tìm theo mã hoặc tên dự án..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white text-xs"
          />
        </div>
      </div>

      {/* Card Grid */}
      {pagination.pageItems.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <FolderKanban className="w-8 h-8 text-slate-300 mx-auto" />
          <div className="text-sm font-semibold text-slate-800">Chưa có dự án hoặc hợp đồng phù hợp</div>
          <p className="text-xs text-slate-500">
            Bấm &quot;Tạo mới Dự án&quot; hoặc &quot;Tạo Hợp đồng&quot; để bắt đầu.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {pagination.pageItems.map((entity) => {
            const baseMeta = STAGE_META[entity.stage] || STAGE_META[ENTITY_STAGES.BIDDING];
            const meta = entity.recordType === 'contract' && entity.stage === ENTITY_STAGES.BIDDING
              ? { ...baseMeta, label: 'GĐ1 · Chuẩn bị HĐ' }
              : baseMeta;
            const StageIcon = meta.icon;
            const budget = entity.linkedProject?.totalBudget || entity.linkedBid?.step4?.contractValue || entity.linkedBid?.step2?.estimatedAmount || 0;
            return (
              <div
                key={entity.key}
                role="button"
                tabIndex={0}
                onClick={() => onOpenEntity?.(entity)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpenEntity?.(entity);
                  }
                }}
                className="text-left bg-white rounded-xl border border-slate-200 hover:border-blue-400 hover:shadow-md p-4 transition cursor-pointer flex flex-col justify-between gap-3 group"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono text-[11px] font-bold text-slate-500 group-hover:text-blue-700 truncate">
                        {entity.code}
                      </span>
                      <span className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold shrink-0 ${
                        entity.recordType === 'contract'
                          ? 'bg-teal-50 text-teal-700 border-teal-200'
                          : 'bg-slate-50 text-slate-600 border-slate-200'
                      }`}>
                        {entity.recordType === 'contract' ? 'Hợp đồng' : 'Dự án'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold shrink-0 ${meta.cls}`}>
                        <StageIcon className="w-3 h-3" />
                        {meta.label}
                      </span>
                      {isLeader && entity.projectId && onEditProject && (
                        <button
                          type="button"
                          title="Chỉnh sửa dự án"
                          aria-label={`Chỉnh sửa dự án ${entity.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditProject(entity.linkedProject || { id: entity.projectId, code: entity.code, name: entity.name });
                          }}
                          className="p-1 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {isLeader && (entity.projectId || entity.bidPackageId) && onDeleteProject && (
                        <button
                          type="button"
                          title={entity.projectId ? 'Xóa dự án' : 'Xóa gói thầu'}
                          aria-label={`Xóa dự án ${entity.name}`}
                          onClick={async (e) => {
                            e.stopPropagation();
                            const ok = await confirm({
                              title: entity.projectId ? 'Xác nhận xóa dự án' : 'Xác nhận xóa gói thầu',
                              message: `Xóa "${entity.name}" (${entity.code}) cùng toàn bộ dữ liệu liên quan?`,
                              confirmLabel: entity.projectId ? 'Xóa dự án' : 'Xóa gói thầu'
                            });
                            if (ok) {
                              onDeleteProject(entity);
                            }
                          }}
                          className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="text-sm font-bold text-slate-900 group-hover:text-blue-700 line-clamp-2 leading-snug">
                    {entity.name}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px]">
                  <div className="text-slate-500 tabular-nums truncate">
                    {budget > 0 ? formatVnd(budget) : (entity.linkedBid?.period ? `Kỳ ${entity.linkedBid.period}` : 'Chưa cập nhật giá trị')}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!entity.isExecutionUnlocked && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold">
                        <Lock className="w-2.5 h-2.5" />
                        GĐ2 khóa mềm
                      </span>
                    )}
                    <span className="inline-flex items-center gap-0.5 text-blue-600 font-semibold group-hover:translate-x-0.5 transition">
                      Mở <ArrowRight className="w-3 h-3" />
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <PaginationBar
        {...pagination}
        itemLabel="dự án / hợp đồng"
        onPageChange={pagination.setPage}
        onPageSizeChange={pagination.setPageSize}
      />
    </div>
  );
}

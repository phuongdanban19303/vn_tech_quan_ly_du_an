import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  BarChart3,
  Building2,
  ClipboardCheck,
  FileText,
  FolderKanban,
  FolderTree,
  Gavel,
  GitFork,
  LayoutDashboard,
  ListTodo,
  Lock,
  Package,
  PieChart,
  Plus,
  StickyNote,
  Truck,
  UserCheck,
  Users,
  X
} from 'lucide-react';
import ProjectPickerModal from './ProjectPickerModal.jsx';

const COMPANY_PROJECT_NAV = [
  { id: 'projects_hub', label: 'Dự án & Hợp đồng', icon: FolderKanban },
  { id: 'portfolio', label: 'Báo cáo tổng quan Các dự án', icon: BarChart3, leaderOnly: true }
];

const DAILY_NAV = [
  { id: 'daily_overview', label: 'Tổng quan công việc hàng ngày', icon: PieChart },
  { id: 'daily_tickets', label: 'Tổng hợp Ticket', icon: StickyNote },
  { id: 'daily_tasks', label: 'Giao và nhận việc hàng ngày', icon: ClipboardCheck },
  { id: 'my_daily_tasks', label: 'Việc hàng ngày của tôi', icon: UserCheck },
  { id: 'daily_documents', label: 'Quản lý tài liệu hàng ngày', icon: FileText }
];

const MASTER_NAV = [
  { id: 'products', label: 'Danh mục Sản phẩm (SP gốc)', icon: Package },
  { id: 'partners', label: 'Nhà thầu / NCC / Thợ', icon: Building2 },
  { id: 'users', label: 'Nhân sự & Phân quyền', icon: Users, leaderOnly: true }
];

const STAGE_BADGE = {
  bidding: { label: 'GĐ1 Đang đấu thầu', cls: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/30' },
  execution: { label: 'GĐ2 Đang triển khai', cls: 'bg-sky-500/20 text-sky-200 border-sky-400/30' },
  completed: { label: 'Đã hoàn thành', cls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30' }
};

export default function Sidebar({
  projects = [],
  unifiedEntities = [],
  activeEntity = null,
  activeProjectId = '',
  onSelectProject,
  onSelectEntity,
  onExitEntity,
  onOpenNewProject,
  onEditProject,
  onDeleteProject,
  activeTab,
  onSelectTab,
  mobileOpen,
  onCloseMobile,
  isLeader = true
}) {
  const [pickerOpen, setPickerOpen] = useState(false);

  const companyItems = COMPANY_PROJECT_NAV.filter((item) => !item.leaderOnly || isLeader);
  const masterItems = MASTER_NAV.filter((item) => !item.leaderOnly || isLeader);

  const pickerProjects = useMemo(() => {
    if (Array.isArray(unifiedEntities) && unifiedEntities.length > 0) {
      return unifiedEntities.map((e) => ({
        id: e.key,
        projectId: e.projectId || null,
        bidPackageId: e.bidPackageId || null,
        linkedProject: e.linkedProject || null,
        code: e.code,
        name: e.name,
        status: e.stage === 'completed' ? 'completed' : 'in_progress'
      }));
    }
    return projects.map((p) => ({
      ...p,
      projectId: p.id,
      linkedProject: p
    }));
  }, [unifiedEntities, projects]);

  const handlePickerSelect = (selectedId) => {
    if (onSelectEntity && Array.isArray(unifiedEntities) && unifiedEntities.length > 0) {
      const target = unifiedEntities.find((e) => e.key === selectedId);
      if (target) {
        onSelectEntity(target);
        return;
      }
    }
    onSelectProject?.(selectedId);
  };

  const renderNavButton = (item) => {
    const Icon = item.icon;
    const isActive = activeTab === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          onSelectTab(item.id);
          onCloseMobile?.();
        }}
        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
          isActive
            ? 'bg-blue-600 text-white'
            : 'text-slate-300 hover:bg-slate-800 hover:text-white'
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Icon className="w-4 h-4 shrink-0" />
          <span className="truncate">{item.label}</span>
        </span>
        {item.locked && (
          <Lock
            className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-amber-200' : 'text-amber-400'}`}
            aria-label="Khóa mềm — chưa ký hợp đồng GĐ1"
          />
        )}
      </button>
    );
  };

  const contextNavItems = useMemo(() => {
    if (!activeEntity) return [];
    const isContract = activeEntity.recordType === 'contract';
    const g1Count = Array.isArray(activeEntity.enabledG1Steps)
      ? activeEntity.enabledG1Steps.length
      : (isContract ? 3 : 4);
    const g2Count = Array.isArray(activeEntity.enabledG2Steps)
      ? activeEntity.enabledG2Steps.length
      : 4;
    const items = [];
    items.push({ id: 'dashboard', label: isContract ? 'Tổng quan Hợp đồng' : 'Tổng quan Dự án', icon: LayoutDashboard });
    items.push({ id: 'tasks', label: 'Theo dõi công việc', icon: ListTodo });
    if (activeEntity.bidPackageId && g1Count > 0) {
      items.push({
        id: 'bidding',
        label: isContract ? `GĐ1: Chuẩn bị & Ký HĐ (${g1Count} bước)` : `GĐ1: Đấu thầu (${g1Count} bước)`,
        icon: Gavel
      });
    }
    if (g2Count > 0) {
      items.push({
        id: 'fulfillment',
        label: `GĐ2: Triển khai (${g2Count} bước)`,
        icon: Truck,
        locked: !activeEntity.isExecutionUnlocked
      });
    }
    items.push({
      id: 'order_tracking',
      label: 'Theo dõi đơn hàng',
      icon: GitFork,
      locked: !activeEntity.isExecutionUnlocked
    });
    items.push({
      id: 'locations',
      label: 'Cây Địa điểm Triển khai',
      icon: FolderTree,
      locked: !activeEntity.projectId
    });
    items.push({ id: 'documents', label: isContract ? 'Tài liệu Hợp đồng' : 'Tài liệu Dự án', icon: FileText });
    return items;
  }, [activeEntity]);

  const rawStageMeta = activeEntity ? (STAGE_BADGE[activeEntity.stage] || STAGE_BADGE.bidding) : null;
  const stageMeta = rawStageMeta && activeEntity?.recordType === 'contract' && activeEntity?.stage === 'bidding'
    ? { ...rawStageMeta, label: 'GĐ1 Chuẩn bị & Ký HĐ' }
    : rawStageMeta;

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`no-print fixed inset-y-0 left-0 z-40 w-64 bg-slate-900 text-slate-100 flex flex-col border-r border-slate-800 transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:shrink-0 lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="px-4 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-blue-400">
              VN Tech Workspace
            </div>
            <div className="text-sm font-bold text-white">Quản lý Công việc &amp; Dự án</div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1 rounded hover:bg-slate-800 text-slate-400"
            aria-label="Đóng menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-5">
          {/* Group 1 (Always on top in BOTH modes): Daily Tasks */}
          <div className="space-y-1">
            <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Công việc Hàng ngày
            </div>
            {DAILY_NAV.map(renderNavButton)}
          </div>

          {activeEntity ? (
            /* MODE 2: INSIDE A SINGLE PROJECT / BID PACKAGE CONTEXT */
            <div className="pt-3 border-t border-slate-800 space-y-3">
              <button
                type="button"
                onClick={() => {
                  onExitEntity?.();
                  onCloseMobile?.();
                }}
                className="w-full inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-800 transition cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                Tất cả dự án
              </button>

              <button
                type="button"
                aria-label="Đổi nhanh dự án"
                onClick={() => setPickerOpen(true)}
                title={`[${activeEntity.code}] ${activeEntity.name}`}
                className="w-full text-left rounded-xl bg-slate-800 hover:bg-slate-700/90 border border-slate-700 hover:border-blue-500/70 p-2.5 space-y-1.5 transition cursor-pointer group"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-mono text-[11px] font-bold text-blue-300 truncate">
                    {activeEntity.code}
                  </span>
                  <ArrowLeftRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-white shrink-0" />
                </div>
                <div className="text-xs font-semibold text-white line-clamp-2 leading-snug">
                  {activeEntity.name}
                </div>
                {stageMeta && (
                  <span className={`inline-flex px-2 py-0.5 rounded-full border text-[10px] font-semibold ${stageMeta.cls}`}>
                    {stageMeta.label}
                  </span>
                )}
              </button>

              <div className="space-y-1 pt-1">
                <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {activeEntity.recordType === 'contract' ? 'Không gian Hợp đồng' : 'Không gian Dự án'}
                </div>
                {contextNavItems.map(renderNavButton)}
              </div>
            </div>
          ) : (
            /* MODE 1: COMPANY-WIDE OVERVIEW (NO PROJECT SELECTED) */
            <div className="pt-3 border-t border-slate-800 space-y-1">
              <div className="flex items-center justify-between px-2 pb-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Dự án &amp; Gói thầu
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onOpenNewProject?.();
                    onCloseMobile?.();
                  }}
                  className="inline-flex items-center gap-0.5 text-[11px] text-blue-400 hover:text-blue-300 font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Mới
                </button>
              </div>
              {companyItems.map(renderNavButton)}
            </div>
          )}

          {/* Master data stays easy to reach in both modes */}
          <div className="pt-3 border-t border-slate-800 space-y-1">
            <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {isLeader ? 'Danh mục Nền (Tạo trước)' : 'Danh mục Tra cứu'}
            </div>
            {masterItems.map(renderNavButton)}
          </div>
        </nav>

        <div className="p-3 border-t border-slate-800 text-[11px] text-slate-400">
          Hệ thống Quản lý Dự án · Java 21 + PostgreSQL
        </div>
      </aside>

      <ProjectPickerModal
        open={pickerOpen}
        projects={pickerProjects}
        activeProjectId={activeEntity?.key || activeProjectId}
        isLeader={isLeader}
        onSelectProject={handlePickerSelect}
        onCreateNew={() => {
          setPickerOpen(false);
          onOpenNewProject?.();
          onCloseMobile?.();
        }}
        onEditProject={onEditProject}
        onDeleteProject={onDeleteProject}
        onClose={() => setPickerOpen(false)}
      />
    </>
  );
}

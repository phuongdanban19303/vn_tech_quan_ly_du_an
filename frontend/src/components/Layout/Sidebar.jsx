import React, { useState } from 'react';
import {
  LayoutDashboard,
  ListTodo,
  BarChart3,
  Truck,
  Package,
  FolderTree,
  Building2,
  Users,
  Gavel,
  Plus,
  X,
  ClipboardCheck,
  UserCheck,
  PieChart,
  FileText,
  ArrowLeftRight
} from 'lucide-react';
import ProjectPickerModal from './ProjectPickerModal.jsx';

const COMPANY_NAV = [
  { id: 'bidding', label: 'Đấu thầu & Nhận dự án', icon: Gavel },
  { id: 'tasks', label: 'Kế hoạch & Giao việc', icon: ListTodo },
  { id: 'documents', label: 'Quản lý Tài liệu Dự án', icon: FileText },
  { id: 'portfolio', label: 'Báo cáo tổng Các dự án', icon: BarChart3 }
];

const DAILY_NAV = [
  { id: 'daily_overview', label: 'Tổng quan công việc hàng ngày', icon: PieChart },
  { id: 'daily_tasks', label: 'Giao và nhận việc hàng ngày', icon: ClipboardCheck },
  { id: 'my_daily_tasks', label: 'Việc hàng ngày của tôi', icon: UserCheck },
  { id: 'daily_documents', label: 'Quản lý tài liệu hàng ngày', icon: FileText }
];

const PROJECT_NAV = [
  { id: 'dashboard', label: 'Tổng quan Dự án', icon: LayoutDashboard },
  { id: 'locations', label: 'Cây Địa điểm Triển khai', icon: FolderTree },
  { id: 'fulfillment', label: 'Quy trình Cấp hàng (5 Bước)', icon: Truck }
];

const MASTER_NAV = [
  { id: 'products', label: 'Danh mục Sản phẩm (SP gốc)', icon: Package },
  { id: 'partners', label: 'Nhà thầu / NCC / Thợ', icon: Building2 },
  { id: 'users', label: 'Nhân sự & Phân quyền', icon: Users }
];

export default function Sidebar({
  projects,
  activeProjectId,
  onSelectProject,
  onOpenNewProject,
  activeTab,
  onSelectTab,
  mobileOpen,
  onCloseMobile,
  isLeader = true
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const companyItems = isLeader ? COMPANY_NAV : COMPANY_NAV.filter((item) => item.id !== 'portfolio');
  const activeProject = projects.find((p) => p.id === activeProjectId) || null;
  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`no-print fixed inset-y-0 left-0 z-40 w-64 bg-slate-900 text-slate-100 flex flex-col border-r border-slate-800 transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:shrink-0 lg:translate-x-0 ${mobileOpen ? 'translate-x-0' : '-translate-x-full'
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

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-5">
          {/* Group 1: Standalone Daily Tasks (unrelated to Projects) */}
          <div className="space-y-1">
            <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Công việc Hàng ngày
            </div>
            {DAILY_NAV.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectTab(item.id);
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${isActive
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Group 2: Company-wide & Pre-Project (above Project Switcher) */}
          <div className="pt-3 border-t border-slate-800 space-y-1">
            <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Toàn Công ty &amp; Tiền Dự án
            </div>
            {companyItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectTab(item.id);
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${isActive
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Group 2: Single Project Space with Project Switcher */}
          <div className="pt-3 border-t border-slate-800 space-y-2.5">
            <div className="space-y-2">
              <div className="flex items-center justify-between px-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Triển khai Dự án
                </span>
                {isLeader && (
                  <button
                    type="button"
                    onClick={onOpenNewProject}
                    className="inline-flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 font-medium cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Mới
                  </button>
                )}
              </div>
              <div className="px-1 space-y-1">
                <div className="text-[11px] text-slate-400 px-1">Dự án đang theo dõi</div>
                <button
                  type="button"
                  aria-label="Chọn dự án"
                  disabled={projects.length === 0}
                  onClick={() => setPickerOpen(true)}
                  title={activeProject ? `[${activeProject.code}] ${activeProject.name}` : 'Chưa được phân dự án'}
                  className="w-full text-left rounded-lg bg-slate-800 hover:bg-slate-700/90 border border-slate-700 hover:border-blue-500/70 px-2.5 py-2 transition disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer group"
                >
                  {activeProject ? (
                    <div className="space-y-0.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0" />
                          <span className="font-mono text-[11px] font-bold text-blue-300 truncate">
                            {activeProject.code}
                          </span>
                        </span>
                        <ArrowLeftRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-white shrink-0" />
                      </div>
                      <div className="text-xs font-medium text-white truncate">
                        {activeProject.name}
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs font-medium text-slate-400">Chưa được phân dự án</div>
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-1">
              {PROJECT_NAV.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectTab(item.id);
                      onCloseMobile();
                    }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${isActive
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Group 3: Master Data (Leader only) */}
          {isLeader && (
            <div className="pt-3 border-t border-slate-800 space-y-1">
              <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Danh mục Nền (Tạo trước)
              </div>
              {MASTER_NAV.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectTab(item.id);
                      onCloseMobile();
                    }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${isActive
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </nav>

        <div className="p-3 border-t border-slate-800 text-[11px] text-slate-400">
          Hệ thống Quản lý Dự án · Java 21 + PostgreSQL
        </div>
      </aside>

      <ProjectPickerModal
        open={pickerOpen}
        projects={projects}
        activeProjectId={activeProjectId}
        onSelectProject={onSelectProject}
        onClose={() => setPickerOpen(false)}
      />
    </>
  );
}

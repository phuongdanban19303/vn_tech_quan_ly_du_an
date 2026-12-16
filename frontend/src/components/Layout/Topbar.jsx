import React, { useRef } from 'react';
import { Menu, Search, Download, Upload, RotateCcw } from 'lucide-react';

const TAB_TITLES = {
  portfolio: 'Báo cáo tổng Các dự án (Toàn Công ty)',
  bidding: 'Quy trình Đấu thầu & Nhận Dự án (4 Bước)',
  dashboard: 'Tổng quan Dự án',
  fulfillment: 'Quy trình Cấp hàng & Thi công (5 Bước)',
  allocations: 'Hàng hóa & Phân bổ Dự án (Có LĐ / Không LĐ)',
  locations: 'Cây Địa điểm Triển khai',
  products: 'Danh mục Sản phẩm / Thiết bị',
  partners: 'Danh mục Nhà thầu, NCC & Thợ thi công',
  users: 'Danh mục Nhân sự & Vai trò động'
};

export default function Topbar({
  activeProject,
  activeTab,
  searchQuery,
  onSearchChange,
  onExportJson,
  onImportJson,
  onResetSeed,
  onOpenMobileMenu
}) {
  const fileInputRef = useRef(null);

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      onImportJson(String(reader.result || ''));
      event.target.value = '';
    };
    reader.readAsText(file, 'utf-8');
  };

  return (
    <header className="no-print sticky top-0 z-20 bg-white border-b border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700"
          aria-label="Mở menu"
        >
          <Menu className="w-4 h-4" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 truncate">
            {activeTab === 'portfolio' || activeTab === 'bidding' ? (
              <span>Toàn Công ty &amp; Tiền Dự án</span>
            ) : (
              <>
                <span>{activeProject?.code || 'DA'}</span>
                <span>/</span>
                <span className="truncate">{activeProject?.name || 'Dự án'}</span>
              </>
            )}
          </div>
          <h1 className="text-base font-bold text-slate-900 truncate">
            {TAB_TITLES[activeTab] || 'Hệ thống Quản lý Dự án'}
          </h1>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm nhanh bước, thiết bị..."
            className="w-44 sm:w-56 pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <button
          type="button"
          onClick={onExportJson}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Xuất JSON
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          Nhập JSON
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={handleFileChange}
        />

        <button
          type="button"
          onClick={onResetSeed}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-xs font-medium text-amber-800 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Khôi phục mẫu YB04
        </button>
      </div>
    </header>
  );
}

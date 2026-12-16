import React, { useMemo, useState } from 'react';
import { createDataStore } from './services/dataStore.js';
import Sidebar from './components/Layout/Sidebar.jsx';
import Topbar from './components/Layout/Topbar.jsx';
import FileViewerModal from './components/Common/FileViewerModal.jsx';
import { FileViewerProvider } from './contexts/FileViewerContext.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import PortfolioReportPage from './pages/PortfolioReportPage.jsx';
import FulfillmentPage from './pages/FulfillmentPage.jsx';
import AllocationsPage from './pages/AllocationsPage.jsx';
import LocationsPage from './pages/LocationsPage.jsx';
import PartnersPage from './pages/PartnersPage.jsx';
import UsersPage from './pages/UsersPage.jsx';
import BiddingPage from './pages/BiddingPage.jsx';

export default function App() {
  const store = useMemo(() => createDataStore(), []);
  const [, setVersion] = useState(0);
  const refresh = () => setVersion((v) => v + 1);

  const state = store.getState();
  const [activeProjectId, setActiveProjectId] = useState(() => state.projects[0]?.id || '');
  const [activeTab, setActiveTab] = useState('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [viewingFile, setViewingFile] = useState(null);
  const [showNewProject, setShowNewProject] = useState(false);
  const [newProjectForm, setNewProjectForm] = useState({
    code: '',
    name: '',
    leaderId: state.users[0]?.id || '',
    totalBudget: 0,
    externalCostBudget: 0,
    description: ''
  });

  const activeProject = state.projects.find((p) => p.id === activeProjectId) || state.projects[0];
  const projectAllocations = state.allocations.filter((a) => a.projectId === activeProject?.id);
  const projectProcurements = (state.procurements || []).filter((p) => p.projectId === activeProject?.id);
  const projectDeliveries = (state.deliveries || []).filter((d) => d.projectId === activeProject?.id);
  const projectConstructions = (state.constructions || []).filter((c) => c.projectId === activeProject?.id);
  const projectAcceptance = activeProject ? store.getOrInitAcceptance(activeProject.id) : null;
  const projectOverviewReport = activeProject
    ? store.getProjectOverviewReport(activeProject.id, { now: '2026-12-16T10:00:00+07:00' })
    : null;

  const notify = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const runAction = (fn, successMsg, fallbackErr = 'Thao tác không hợp lệ.') => {
    try {
      const result = fn();
      refresh();
      if (successMsg) notify(successMsg);
      return result;
    } catch (err) {
      notify(err?.message || fallbackErr, 'error');
      throw err;
    }
  };

  const runBidAction = (fn, successMsg) => {
    try {
      const result = fn();
      refresh();
      if (successMsg) notify(successMsg);
      return result;
    } catch (err) {
      notify(err?.message || 'Thao tác gói thầu không hợp lệ.', 'error');
      return null;
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([store.exportJson()], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `du-an-yen-bai-04-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    notify('Đã xuất dữ liệu JSON.');
  };

  const handleImportJson = (text) => {
    try {
      const next = store.importJson(text);
      setActiveProjectId(next.projects[0]?.id || '');
      refresh();
      notify('Đã nhập dữ liệu JSON thành công.');
    } catch {
      notify('File JSON không hợp lệ.', 'error');
    }
  };

  const handleResetSeed = () => {
    const next = store.resetToSeed();
    setActiveProjectId(next.projects[0]?.id || '');
    refresh();
    notify('Đã khôi phục dữ liệu mẫu Gói thầu 04 Yên Bài.');
  };

  const handleCreateProject = (e) => {
    e.preventDefault();
    try {
      const created = store.addProject({
        ...newProjectForm,
        totalBudget: Number(newProjectForm.totalBudget || 0),
        externalCostBudget: Number(newProjectForm.externalCostBudget || 0)
      });
      setActiveProjectId(created.id);
      setShowNewProject(false);
      setNewProjectForm({
        code: '',
        name: '',
        leaderId: state.users[0]?.id || '',
        totalBudget: 0,
        externalCostBudget: 0,
        description: ''
      });
      refresh();
      notify(`Đã tạo dự án "${created.name}".`);
    } catch (err) {
      notify(err.message || 'Không thể tạo dự án.', 'error');
    }
  };

  return (
    <FileViewerProvider onOpenFile={(fileMeta) => setViewingFile(fileMeta)}>
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        projects={state.projects}
        activeProjectId={activeProject?.id || ''}
        onSelectProject={(id) => setActiveProjectId(id)}
        onOpenNewProject={() => setShowNewProject(true)}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Topbar
          activeProject={activeProject}
          activeTab={activeTab}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onExportJson={handleExportJson}
          onImportJson={handleImportJson}
          onResetSeed={handleResetSeed}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        {toast && (
          <div className="no-print px-4 pt-3">
            <div
              className={`rounded-lg px-3.5 py-2 text-xs font-medium border ${
                toast.type === 'error'
                  ? 'bg-rose-50 text-rose-800 border-rose-200'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-200'
              }`}
            >
              {toast.message}
            </div>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6">
          {activeTab === 'portfolio' && (
            <PortfolioReportPage
              getPortfolioReport={(filters) => store.getPortfolioReport(filters)}
              onOpenProject={(projectId) => {
                setActiveProjectId(projectId);
                setActiveTab('dashboard');
              }}
            />
          )}

          {activeTab === 'dashboard' && activeProject && (
            <DashboardPage
              project={activeProject}
              overviewReport={projectOverviewReport}
              users={state.users}
              onNavigateTab={setActiveTab}
            />
          )}

          {activeTab === 'fulfillment' && activeProject && (
            <FulfillmentPage
              project={activeProject}
              allocations={projectAllocations}
              products={state.products}
              partners={state.partners}
              locations={state.locations}
              users={state.users}
              procurements={projectProcurements}
              deliveries={projectDeliveries}
              constructions={projectConstructions}
              acceptance={projectAcceptance}
              onCreateProcurement={(input) =>
                runAction(() => store.addProcurement(activeProject.id, input), 'Đã tạo Lô nhập mua (Bước 1).')
              }
              onBulkImportProcurements={(rows) => {
                const res = store.bulkAddProcurements(activeProject.id, rows);
                refresh();
                notify(`Đã import ${res.added} lô nhập mua${res.skipped ? ` (bỏ qua ${res.skipped} dòng trùng/lỗi)` : ''}.`);
              }}
              onUpdateProcurement={(batchId, patch) =>
                runAction(() => store.editProcurement(batchId, patch), 'Đã cập nhật Lô nhập mua.')
              }
              onAddProcurementFile={(batchId, docInput) =>
                runAction(() => store.addProcurementFile(batchId, docInput), 'Đã tải chứng từ nhập mua.')
              }
              onCreateDelivery={(input) =>
                runAction(() => store.addDelivery(activeProject.id, input), 'Đã tạo đợt giao nhận (Bước 2).')
              }
              onBulkImportDeliveries={(rows) => {
                const res = store.bulkAddDeliveries(activeProject.id, rows);
                refresh();
                notify(`Đã import ${res.added} đợt giao nhận${res.skipped ? ` (bỏ qua ${res.skipped} dòng trùng/lỗi)` : ''}.`);
              }}
              onUpdateDelivery={(batchId, patch) =>
                runAction(() => store.editDelivery(batchId, patch), 'Đã cập nhật đợt giao nhận & đồng bộ Bước 3.')
              }
              onAddDeliveryFile={(batchId, fileInput) =>
                runAction(() => store.addDeliveryFile(batchId, fileInput), 'Đã tải Biên bản giao nhận.')
              }
              onCreateConstruction={(input) =>
                runAction(() => store.addConstruction(activeProject.id, input), 'Đã tạo phiếu thi công (Bước 4).')
              }
              onBulkImportConstructions={(rows) => {
                const res = store.bulkAddConstructions(activeProject.id, rows);
                refresh();
                notify(`Đã import ${res.added} phiếu thi công${res.skipped ? ` (bỏ qua ${res.skipped} dòng trùng/lỗi)` : ''}.`);
              }}
              onUpdateConstruction={(taskId, patch) =>
                runAction(() => store.editConstruction(taskId, patch), 'Đã cập nhật phiếu thi công.')
              }
              onAddCommitmentFile={(taskId, fileInput) =>
                runAction(() => store.addConstructionCommitment(taskId, fileInput), 'Đã tải Văn bản cam kết thanh toán NCTM.')
              }
              onUpdateAcceptanceMeta={(patch) =>
                runAction(() => store.editAcceptanceMeta(activeProject.id, patch), 'Đã cập nhật thông tin BGNThu.')
              }
              onAddAcceptanceDoc={(input) =>
                runAction(() => store.addAcceptanceDoc(activeProject.id, input), 'Đã thêm hạng mục hồ sơ nghiệm thu.')
              }
              onUploadAcceptanceFile={(docId, fileInput) =>
                runAction(() => store.uploadAcceptanceDocFile(activeProject.id, docId, fileInput), 'Đã tải file hồ sơ nghiệm thu.')
              }
              onUpdateAcceptanceDocStatus={(docId, patch) =>
                runAction(() => store.updateAcceptanceDocStatus(activeProject.id, docId, patch), 'Đã cập nhật trạng thái duyệt hồ sơ.')
              }
              onCompleteAcceptance={() =>
                runAction(() => store.completeAcceptance(activeProject.id), 'Đã hoàn tất Bàn giao Nghiệm thu dự án!')
              }
            />
          )}

          {activeTab === 'allocations' && activeProject && (
            <AllocationsPage
              project={activeProject}
              allocations={projectAllocations}
              products={state.products}
              deliveries={projectDeliveries}
              locations={state.locations}
              searchQuery={searchQuery}
              onImportBom={(rows, options) =>
                runAction(
                  () => store.importProjectBom(activeProject.id, rows, options),
                  `Đã nhập thành công ${rows.length} mặt hàng vào Bảng kê Dự án.`
                )
              }
              onUpdateClassification={(aid, patch) =>
                runAction(() => store.updateAllocationClassification(aid, patch), 'Đã cập nhật phân loại LĐ / Nguồn gốc.')
              }
            />
          )}

          {activeTab === 'locations' && activeProject && (
            <LocationsPage
              project={activeProject}
              locations={state.locations}
              allocations={projectAllocations}
              products={state.products}
              deliveries={projectDeliveries}
              constructions={projectConstructions}
              onAddLocation={(input) => {
                const res = store.addLocation(input);
                refresh();
                notify(`Đã thêm địa điểm "${res.name}".`);
                return res;
              }}
              onBulkImportLocations={(rows) => {
                const res = store.bulkAddLocations(activeProject.id, rows);
                refresh();
                notify(`Đã import ${res.added} địa điểm vào cây${res.skipped ? ` (bỏ qua ${res.skipped} dòng trùng/lỗi)` : ''}.`);
              }}
            />
          )}

          {activeTab === 'partners' && (
            <PartnersPage
              partners={state.partners}
              searchQuery={searchQuery}
              onAddPartner={(input) => {
                store.addPartner(input);
                refresh();
                notify('Đã thêm đối tác mới vào danh mục.');
              }}
              onBulkImportPartners={(rows) => {
                const res = store.bulkAddPartners(rows);
                refresh();
                notify(`Đã import ${res.added} đối tác${res.skipped ? ` (bỏ qua ${res.skipped} dòng trùng/lỗi)` : ''}.`);
              }}
              onEditPartner={(id, patch) => {
                store.editPartner(id, patch);
                refresh();
                notify('Đã cập nhật thông tin đối tác.');
              }}
            />
          )}

          {activeTab === 'users' && (
            <UsersPage
              users={state.users}
              projects={state.projects}
              steps={state.steps}
              procurements={state.procurements || []}
              deliveries={state.deliveries || []}
              constructions={state.constructions || []}
              acceptances={state.acceptances || []}
              onAddUser={(input) => {
                store.addUser(input);
                refresh();
                notify('Đã thêm nhân sự mới.');
              }}
              onBulkImportUsers={(rows) => {
                const res = store.bulkAddUsers(rows);
                refresh();
                notify(`Đã import ${res.added} nhân sự${res.skipped ? ` (bỏ qua ${res.skipped} dòng lỗi)` : ''}.`);
              }}
            />
          )}

          {activeTab === 'bidding' && (
            <BiddingPage
              bidPackages={state.bidPackages || []}
              users={state.users}
              onCreatePackage={(input) =>
                runBidAction(() => store.addBidPackage(input), 'Đã tạo thư mục gói thầu mới.')
              }
              onUpdateStep1={(bidId, patch) =>
                runBidAction(() => store.updateBidStep1(bidId, patch), 'Đã cập nhật Bước 1 (Báo giá).')
              }
              onAddStep1File={(bidId, fileInput) =>
                runBidAction(() => store.addBidStep1File(bidId, fileInput), 'Đã tải file báo giá.')
              }
              onUpdateStep2={(bidId, patch) =>
                runBidAction(() => store.updateBidStep2(bidId, patch), 'Đã cập nhật Bước 2 (Lập dự toán).')
              }
              onAddStep2File={(bidId, fileInput) =>
                runBidAction(() => store.addBidStep2File(bidId, fileInput), 'Đã tải file dự toán.')
              }
              onInitStep3={(bidId, input) =>
                runBidAction(() => store.initBidStep3(bidId, input), 'Đã khởi tạo Bước 3 (Checklist 6 hồ sơ).')
              }
              onUpdateStep3={(bidId, patch) =>
                runBidAction(() => store.updateBidStep3(bidId, patch), 'Đã cập nhật khung thời gian Bước 3.')
              }
              onAddStep3Doc={(bidId, input) =>
                runBidAction(() => store.addBidStep3Doc(bidId, input), 'Đã thêm hồ sơ bổ sung.')
              }
              onUpdateStep3Doc={(bidId, docId, patch) =>
                runBidAction(() => store.updateBidStep3Doc(bidId, docId, patch), 'Đã cập nhật hạn nội bộ hồ sơ.')
              }
              onUploadStep3DocFile={(bidId, docId, fileInput) =>
                runBidAction(() => store.uploadBidStep3DocFile(bidId, docId, fileInput), 'Đã tải lên hồ sơ Bước 3.')
              }
              onRemoveStep3DocFile={(bidId, docId, fileId) =>
                runBidAction(() => store.removeBidStep3DocFile(bidId, docId, fileId), 'Đã xóa phiên bản file.')
              }
              onReviewStep3Doc={(bidId, docId, input) =>
                runBidAction(() => store.reviewBidStep3Doc(bidId, docId, input), 'Đã cập nhật trạng thái rà soát hồ sơ.')
              }
              onUnlockStep3Doc={(bidId, docId, input) =>
                runBidAction(() => store.unlockBidStep3Doc(bidId, docId, input), 'Leader đã mở khóa hồ sơ để chỉnh sửa.')
              }
              onFinalizeStep3={(bidId, input) =>
                runBidAction(() => store.finalizeStep3(bidId, input), 'Đã chốt kết quả Bước 3.')
              }
              onUpdateStep4={(bidId, patch) =>
                runBidAction(() => store.updateBidStep4(bidId, patch), 'Đã cập nhật Bước 4 (Ký hợp đồng).')
              }
              onAddStep4File={(bidId, fileInput) =>
                runBidAction(() => store.addBidStep4File(bidId, fileInput), 'Đã tải file hợp đồng.')
              }
              onConvertToProject={(bidId) => {
                const res = runBidAction(
                  () => store.convertBidToProject(bidId),
                  'Đã chuyển giao gói thầu thành Dự án triển khai.'
                );
                if (res?.project?.id) {
                  setActiveProjectId(res.project.id);
                }
              }}
              onOpenLinkedProject={(projectId) => {
                setActiveProjectId(projectId);
                setActiveTab('dashboard');
              }}
            />
          )}
        </main>
      </div>

      {showNewProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form onSubmit={handleCreateProject} className="w-full max-w-md bg-white rounded-xl p-5 space-y-3 shadow-xl border border-slate-200">
            <h3 className="text-base font-bold text-slate-900">Tạo dự án phân phối thiết bị mới</h3>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mã dự án *</label>
                <input
                  type="text"
                  required
                  value={newProjectForm.code}
                  onChange={(e) => setNewProjectForm({ ...newProjectForm, code: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tên dự án *</label>
                <input
                  type="text"
                  required
                  value={newProjectForm.name}
                  onChange={(e) => setNewProjectForm({ ...newProjectForm, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Leader phụ trách</label>
                <select
                  value={newProjectForm.leaderId}
                  onChange={(e) => setNewProjectForm({ ...newProjectForm, leaderId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
                >
                  {state.users.map((u) => (
                    <option key={u.id} value={u.id}>{u.fullName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Giá trị HĐ (đ)</label>
                <input
                  type="number"
                  min="0"
                  value={newProjectForm.totalBudget}
                  onChange={(e) => setNewProjectForm({ ...newProjectForm, totalBudget: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Định mức CP ngoài</label>
                <input
                  type="number"
                  min="0"
                  value={newProjectForm.externalCostBudget}
                  onChange={(e) => setNewProjectForm({ ...newProjectForm, externalCostBudget: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Mô tả</label>
              <textarea
                rows={2}
                value={newProjectForm.description}
                onChange={(e) => setNewProjectForm({ ...newProjectForm, description: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowNewProject(false)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer">Hủy</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">Tạo dự án</button>
            </div>
          </form>
        </div>
      )}
      <FileViewerModal
        file={viewingFile}
        users={state.users}
        onClose={() => setViewingFile(null)}
      />
    </div>
    </FileViewerProvider>
  );
}

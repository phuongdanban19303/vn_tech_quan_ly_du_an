import React, { useMemo, useState } from 'react';
import { createDataStore } from './services/dataStore.js';
import {
  getAccessibleBidPackages,
  getAccessibleProjects,
  isLeader as checkIsLeader
} from './domain/auth-rbac.js';
import Sidebar from './components/Layout/Sidebar.jsx';
import Topbar from './components/Layout/Topbar.jsx';
import FileViewerModal from './components/Common/FileViewerModal.jsx';
import { FileViewerProvider } from './contexts/FileViewerContext.jsx';
import { AuthProvider } from './contexts/AuthContext.jsx';
import LoginPage from './pages/LoginPage.jsx';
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
  const currentUser = store.getCurrentUser();
  const leaderMode = checkIsLeader(currentUser);
  const accessibleProjects = currentUser ? getAccessibleProjects(currentUser, state) : [];
  const accessibleBidPackages = currentUser ? getAccessibleBidPackages(currentUser, state) : [];

  const [activeProjectId, setActiveProjectId] = useState(() => accessibleProjects[0]?.id || state.projects[0]?.id || '');
  const [activeTab, setActiveTab] = useState('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [viewingFile, setViewingFile] = useState(null);
  const [showNewProject, setShowNewProject] = useState(false);
  const [allowManualProject, setAllowManualProject] = useState(false);
  const [newProjectForm, setNewProjectForm] = useState({
    sourceBidPackageId: '',
    code: '',
    name: '',
    leaderId: state.users[0]?.id || '',
    totalBudget: 0,
    externalCostBudget: 0,
    description: ''
  });

  const signedAvailableBids = (state.bidPackages || []).filter(
    (pkg) =>
      (pkg.overallStatus === 'won_contract_signed' || pkg.step4?.signStatus === 'da_ky') &&
      !pkg.linkedProjectId
  );

  const countBidFiles = (pkg) => {
    if (!pkg) return 0;
    const s1 = pkg.step1?.files?.length || 0;
    const s2 = pkg.step2?.files?.length || 0;
    const s3 = (pkg.step3?.documents || []).reduce((sum, d) => sum + (d.files?.length || 0), 0);
    const s4 = pkg.step4?.files?.length || 0;
    return s1 + s2 + s3 + s4;
  };

  const applyBidPackageToProjectForm = (bidId) => {
    const pkg = signedAvailableBids.find((b) => b.id === bidId);
    if (!pkg) {
      setNewProjectForm((prev) => ({
        ...prev,
        sourceBidPackageId: '',
        code: '',
        name: '',
        totalBudget: 0,
        description: ''
      }));
      return;
    }
    const contractInfo = [
      pkg.step4?.contractNumber ? `Số HĐ: ${pkg.step4.contractNumber}` : '',
      pkg.step4?.counterpartyName ? `Chủ đầu tư: ${pkg.step4.counterpartyName}` : '',
      pkg.step4?.note || ''
    ]
      .filter(Boolean)
      .join(' · ');

    setNewProjectForm((prev) => ({
      ...prev,
      sourceBidPackageId: pkg.id,
      code: pkg.code,
      name: pkg.displayName || pkg.baseName || '',
      totalBudget: Number(pkg.step4?.contractValue || 0),
      description: contractInfo
    }));
  };

  const handleOpenNewProjectModal = () => {
    const firstBid = signedAvailableBids[0] || null;
    setAllowManualProject(!firstBid);
    if (firstBid) {
      const contractInfo = [
        firstBid.step4?.contractNumber ? `Số HĐ: ${firstBid.step4.contractNumber}` : '',
        firstBid.step4?.counterpartyName ? `Chủ đầu tư: ${firstBid.step4.counterpartyName}` : '',
        firstBid.step4?.note || ''
      ]
        .filter(Boolean)
        .join(' · ');
      setNewProjectForm({
        sourceBidPackageId: firstBid.id,
        code: firstBid.code,
        name: firstBid.displayName || firstBid.baseName || '',
        leaderId: currentUser?.id || state.users[0]?.id || '',
        totalBudget: Number(firstBid.step4?.contractValue || 0),
        externalCostBudget: 0,
        description: contractInfo
      });
    } else {
      setNewProjectForm({
        sourceBidPackageId: '',
        code: '',
        name: '',
        leaderId: currentUser?.id || state.users[0]?.id || '',
        totalBudget: 0,
        externalCostBudget: 0,
        description: ''
      });
    }
    setShowNewProject(true);
  };

  const activeProject = accessibleProjects.find((p) => p.id === activeProjectId) || accessibleProjects[0] || null;
  const effectiveTab = !leaderMode && ['portfolio', 'partners', 'users'].includes(activeTab)
    ? 'dashboard'
    : activeTab;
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
        sourceBidPackageId: allowManualProject ? null : (newProjectForm.sourceBidPackageId || null),
        totalBudget: Number(newProjectForm.totalBudget || 0),
        externalCostBudget: Number(newProjectForm.externalCostBudget || 0)
      });
      setActiveProjectId(created.id);
      setShowNewProject(false);
      setNewProjectForm({
        sourceBidPackageId: '',
        code: '',
        name: '',
        leaderId: state.users[0]?.id || '',
        totalBudget: 0,
        externalCostBudget: 0,
        description: ''
      });
      refresh();
      notify(
        created.sourceBidPackageId
          ? `Đã tạo dự án "${created.name}" và tự động kế thừa toàn bộ tài liệu & hợp đồng Đấu thầu sang Bước 5.`
          : `Đã tạo dự án "${created.name}".`
      );
    } catch (err) {
      notify(err.message || 'Không thể tạo dự án.', 'error');
    }
  };

  const handleLogin = (identifier, password) => {
    const loggedIn = store.login(identifier, password);
    const nextProjects = getAccessibleProjects(loggedIn, store.getState());
    setActiveProjectId(nextProjects[0]?.id || '');
    setActiveTab('dashboard');
    refresh();
    notify(`Xin chào ${loggedIn.fullName}!`);
  };

  const handleQuickLogin = (userId) => {
    const loggedIn = store.loginAsUserId(userId);
    const nextProjects = getAccessibleProjects(loggedIn, store.getState());
    setActiveProjectId(nextProjects[0]?.id || '');
    setActiveTab('dashboard');
    refresh();
    notify(`Đã đăng nhập với tài khoản ${loggedIn.fullName}.`);
  };

  const handleLogout = () => {
    store.logout();
    setShowNewProject(false);
    setViewingFile(null);
    refresh();
  };

  if (!currentUser) {
    return (
      <LoginPage
        users={state.users}
        onLogin={handleLogin}
        onQuickLogin={handleQuickLogin}
      />
    );
  }

  return (
    <AuthProvider
      currentUser={currentUser}
      onToggleAttachmentApproval={(scope, entityId, fileId, shouldApprove) =>
        runAction(
          () => store.toggleAttachmentApproval(scope, entityId, fileId, shouldApprove),
          shouldApprove ? 'Leader đã duyệt và khóa file tài liệu.' : 'Leader đã mở khóa file tài liệu.'
        )
      }
      onRemoveAttachment={(scope, entityId, fileId) =>
        runAction(
          () => store.removeAttachment(scope, entityId, fileId),
          'Đã xóa file tài liệu.'
        )
      }
    >
    <FileViewerProvider onOpenFile={(fileMeta) => setViewingFile(fileMeta)}>
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        projects={accessibleProjects}
        activeProjectId={activeProject?.id || ''}
        onSelectProject={(id) => setActiveProjectId(id)}
        onOpenNewProject={handleOpenNewProjectModal}
        activeTab={effectiveTab}
        onSelectTab={setActiveTab}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        isLeader={leaderMode}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Topbar
          activeProject={activeProject}
          activeTab={effectiveTab}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onResetSeed={handleResetSeed}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          currentUser={currentUser}
          isLeader={leaderMode}
          onLogout={handleLogout}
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
          {!activeProject && ['dashboard', 'fulfillment', 'allocations', 'locations'].includes(effectiveTab) && (
            <div className="max-w-lg mx-auto mt-12 rounded-2xl bg-white border border-slate-200 p-6 text-center space-y-2 shadow-sm">
              <h2 className="text-base font-bold text-slate-900">Chưa có dự án được phân công</h2>
              <p className="text-xs text-slate-600">
                Bạn chưa được phân công vào dự án nào. Vui lòng liên hệ Leader dự án để được gán quyền truy cập dự án hoặc kiểm tra mục Đấu thầu &amp; Nhận dự án.
              </p>
            </div>
          )}

          {effectiveTab === 'portfolio' && leaderMode && (
            <PortfolioReportPage
              getPortfolioReport={(filters) => store.getPortfolioReport(filters)}
              onOpenProject={(projectId) => {
                setActiveProjectId(projectId);
                setActiveTab('dashboard');
              }}
            />
          )}

          {effectiveTab === 'dashboard' && activeProject && (
            <DashboardPage
              project={activeProject}
              overviewReport={projectOverviewReport}
              users={state.users}
              setupStats={{
                locationCount: state.locations.filter((l) => l.projectId === activeProject.id && l.active !== false).length,
                allocationCount: projectAllocations.length,
                procurementCount: projectProcurements.length
              }}
              onNavigateTab={setActiveTab}
            />
          )}

          {effectiveTab === 'fulfillment' && activeProject && (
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

          {effectiveTab === 'allocations' && activeProject && (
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

          {effectiveTab === 'locations' && activeProject && (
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

          {effectiveTab === 'partners' && leaderMode && (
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

          {effectiveTab === 'users' && leaderMode && (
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
              onUpdateUserRole={(userId, systemRole) =>
                runAction(() => store.updateUserRole(userId, systemRole), 'Đã cập nhật vai trò hệ thống.')
              }
              onUpdateProjectMembers={(projectId, memberIds) =>
                runAction(() => store.updateProjectMembers(projectId, memberIds), 'Đã cập nhật danh sách nhân sự được phân vào dự án.')
              }
              onBulkImportUsers={(rows) => {
                const res = store.bulkAddUsers(rows);
                refresh();
                notify(`Đã import ${res.added} nhân sự${res.skipped ? ` (bỏ qua ${res.skipped} dòng lỗi)` : ''}.`);
              }}
            />
          )}

          {effectiveTab === 'bidding' && (
            <BiddingPage
              bidPackages={accessibleBidPackages}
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
                runBidAction(() => store.finalizeBidStep3(bidId, input), 'Đã chốt kết quả Bước 3.')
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
          <form onSubmit={handleCreateProject} className="w-full max-w-lg bg-white rounded-xl p-5 space-y-3 shadow-xl border border-slate-200">
            <h3 className="text-base font-bold text-slate-900">Tạo dự án triển khai mới</h3>

            {/* Source Signed Bid Package Selector */}
            <div className="rounded-xl bg-blue-50/70 border border-blue-200 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-blue-900">
                  Chọn từ Gói thầu đã ký Hợp đồng ({signedAvailableBids.length})
                </label>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowManualProject}
                    onChange={(e) => {
                      const manual = e.target.checked;
                      setAllowManualProject(manual);
                      if (manual) {
                        setNewProjectForm((prev) => ({ ...prev, sourceBidPackageId: '' }));
                      } else if (signedAvailableBids[0]) {
                        applyBidPackageToProjectForm(signedAvailableBids[0].id);
                      }
                    }}
                  />
                  Tạo dự án lẻ (không qua đấu thầu)
                </label>
              </div>

              {!allowManualProject && (
                signedAvailableBids.length > 0 ? (
                  <>
                    <select
                      aria-label="Chọn gói thầu đã ký hợp đồng"
                      required
                      value={newProjectForm.sourceBidPackageId}
                      onChange={(e) => applyBidPackageToProjectForm(e.target.value)}
                      className="w-full rounded-lg border border-blue-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800"
                    >
                      <option value="">-- Chọn gói thầu đã ký hợp đồng --</option>
                      {signedAvailableBids.map((pkg) => (
                        <option key={pkg.id} value={pkg.id}>
                          [{pkg.code}] {pkg.displayName} ({countBidFiles(pkg)} file hồ sơ &amp; HĐ)
                        </option>
                      ))}
                    </select>
                    {newProjectForm.sourceBidPackageId && (
                      <div className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                        Tự động kế thừa toàn bộ <strong>{countBidFiles(signedAvailableBids.find((b) => b.id === newProjectForm.sourceBidPackageId))} file tài liệu &amp; Hợp đồng</strong> từ Bước 1–4 Đấu thầu vào <strong>Bước 5 (Bàn giao Nghiệm thu)</strong>.
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2">
                    Hiện không còn gói thầu nào đã ký Hợp đồng chưa chuyển giao. Hãy hoàn tất ký Hợp đồng ở mục <strong>Đấu thầu &amp; Nhận dự án</strong> hoặc tích chọn <em>Tạo dự án lẻ</em>.
                  </div>
                )
              )}
            </div>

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
    </AuthProvider>
  );
}

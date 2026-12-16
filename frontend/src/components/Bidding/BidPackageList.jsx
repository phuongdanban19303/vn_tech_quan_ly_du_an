import React, { useMemo, useState } from 'react';
import { FolderKanban, Plus, AlertTriangle, CheckCircle2, FileText, Search, Eye, ArrowRight } from 'lucide-react';
import {
  OVERALL_BID_STATUS_LABELS,
  SLA_RATING_LABELS,
  formatDurationDaysHours,
  formatVnDateTime
} from '../../utils/biddingFormatters.js';
import { formatVnd } from '../../utils/formatters.js';
import { evaluateStep3Bidding } from '../../domain/bidding-step3-sla.js';
import { buildBidDisplayName, formatFolderPeriodVn } from '../../domain/bidding-common.js';
import { useAuth } from '../../contexts/AuthContext.jsx';

function resolveCurrentStepNumber(pkg) {
  if (pkg.overallStatus === 'step4_contracting' || pkg.overallStatus === 'won_contract_signed') return 4;
  if (pkg.overallStatus === 'step3_bidding' || pkg.overallStatus === 'step3_rejected') return 3;
  if (pkg.overallStatus === 'step2_estimating') return 2;
  return 1;
}

function getCurrentStepSummary(pkg, step3Eval) {
  const stepNum = resolveCurrentStepNumber(pkg);
  if (stepNum === 1) {
    const sendLabel = pkg.step1?.sendStatus === 'da_gui' ? 'Đã gửi' : 'Chưa gửi';
    const resLabel = pkg.step1?.result === 'thanh_cong'
      ? 'Thành công'
      : pkg.step1?.result === 'bi_tu_choi'
        ? 'Bị từ chối'
        : 'Chờ kết quả';
    return { stepNum, line1: `Báo giá: ${sendLabel}`, line2: `${resLabel} · ${pkg.step1?.files?.length || 0} file` };
  }
  if (stepNum === 2) {
    const st = pkg.step2?.status === 'completed' ? 'Hoàn thành' : 'Đang lập dự toán';
    return { stepNum, line1: st, line2: `${pkg.step2?.files?.length || 0} file dự toán` };
  }
  if (stepNum === 3) {
    const reqDocs = (pkg.step3?.requiredDocuments || []).filter((d) => d.isRequired !== false);
    const doneDocs = reqDocs.filter((d) => d.files?.length > 0).length;
    const slaMeta = SLA_RATING_LABELS[step3Eval?.slaRating || pkg.step3?.slaRating || 'CHUA_HOAN_THANH'];
    return {
      stepNum,
      line1: `Hồ sơ: ${doneDocs}/${reqDocs.length}`,
      line2: slaMeta.label
    };
  }
  const signLabel = pkg.step4?.signStatus === 'da_ky' ? 'Đã ký Hợp đồng' : 'Chờ ký Hợp đồng';
  return { stepNum, line1: signLabel, line2: `${pkg.step4?.files?.length || 0} file hợp đồng` };
}

export default function BidPackageList({
  bidPackages,
  users,
  onSelectPackage,
  onCreatePackage
}) {
  const [periodFilter, setPeriodFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const { isLeader } = useAuth();
  const [query, setQuery] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [inspectPkgId, setInspectPkgId] = useState(null);
  const [form, setForm] = useState({
    code: '',
    baseName: '',
    createdBy: users.find((u) => u.active !== false)?.id || '',
    createdAt: new Date().toISOString().slice(0, 16)
  });

  const userMap = useMemo(() => new Map(users.map((u) => [u.id, u.fullName])), [users]);
  const nowIso = new Date().toISOString();

  const enriched = useMemo(() => {
    return bidPackages.map((pkg) => {
      const step3Eval = pkg.overallStatus === 'step3_bidding' && pkg.step3?.submissionDeadline
        ? evaluateStep3Bidding(pkg.step3, nowIso)
        : null;
      const hasAlert = Boolean(
        step3Eval && step3Eval.alerts.some((a) => a.severity === 'critical' || a.severity === 'warning')
      );
      return { pkg, step3Eval, hasAlert };
    });
  }, [bidPackages, nowIso]);

  const periods = useMemo(
    () => Array.from(new Set(bidPackages.map((p) => p.folderPeriod))).sort().reverse(),
    [bidPackages]
  );

  const filtered = enriched.filter(({ pkg }) => {
    if (periodFilter && pkg.folderPeriod !== periodFilter) return false;
    if (statusFilter && pkg.overallStatus !== statusFilter) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      return `${pkg.code} ${pkg.displayName}`.toLowerCase().includes(q);
    }
    return true;
  });

  const inspectedItem = enriched.find((x) => x.pkg.id === inspectPkgId) || null;

  const previewName = useMemo(() => {
    if (!form.baseName.trim()) return 'Ví dụ: Gói thầu Phúc Lộc – 12/2026';
    try {
      const period = formatFolderPeriodVn(`${form.createdAt}:00+07:00`);
      return buildBidDisplayName(form.baseName, period);
    } catch {
      return form.baseName;
    }
  }, [form.baseName, form.createdAt]);

  const kpi = {
    total: bidPackages.length,
    step3Active: bidPackages.filter((p) => p.overallStatus === 'step3_bidding').length,
    alertCount: enriched.filter((x) => x.hasAlert).length,
    signedCount: bidPackages.filter((p) => p.overallStatus === 'won_contract_signed').length
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onCreatePackage({
      code: form.code,
      baseName: form.baseName,
      createdBy: form.createdBy,
      createdAt: `${form.createdAt}:00+07:00`
    });
    setForm({
      code: '',
      baseName: '',
      createdBy: users.find((u) => u.active !== false)?.id || '',
      createdAt: new Date().toISOString().slice(0, 16)
    });
    setShowCreateModal(false);
  };

  return (
    <div className="space-y-5">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Tổng thư mục gói thầu</span>
            <FolderKanban className="w-4 h-4 text-blue-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900">{kpi.total}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Đang thực hiện đấu thầu</span>
            <FileText className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-amber-700">{kpi.step3Active}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Gói có cảnh báo hạn B3</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-rose-700">{kpi.alertCount}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Đã ký hợp đồng</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-emerald-700">{kpi.signedCount}</div>
        </div>
      </div>

      {/* Filters & Create button */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mã hoặc tên gói thầu..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <select
            aria-label="Lọc theo tháng năm"
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
          >
            <option value="">Tất cả tháng/năm</option>
            {periods.map((p) => (
              <option key={p} value={p}>
                Tháng {p}
              </option>
            ))}
          </select>

          <select
            aria-label="Lọc theo trạng thái gói thầu"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
          >
            <option value="">Tất cả trạng thái</option>
            {Object.entries(OVERALL_BID_STATUS_LABELS).map(([key, cfg]) => (
              <option key={key} value={key}>
                {cfg.label}
              </option>
            ))}
          </select>
        </div>

        {isLeader && (
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tạo thư mục Gói thầu mới
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                <th className="px-4 py-3">Mã / Thư mục Gói thầu</th>
                <th className="px-4 py-3">Tháng/Năm</th>
                <th className="px-4 py-3">Tiến trình</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3">Liên kết Dự án</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.map(({ pkg, step3Eval }) => {
                const statusMeta = OVERALL_BID_STATUS_LABELS[pkg.overallStatus] || OVERALL_BID_STATUS_LABELS.step1_quoting;
                const summary = getCurrentStepSummary(pkg, step3Eval);

                return (
                  <tr key={pkg.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3">
                      <div className="font-mono text-[11px] text-slate-500">{pkg.code}</div>
                      <button
                        type="button"
                        onClick={() => onSelectPackage(pkg.id)}
                        className="font-semibold text-slate-900 hover:text-blue-600 text-left cursor-pointer"
                      >
                        {pkg.displayName}
                      </button>
                      <div className="text-[11px] text-slate-400">
                        Tạo lúc: {formatVnDateTime(pkg.createdAt)}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-700">{pkg.folderPeriod}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex px-2 py-0.5 rounded-full border text-[11px] font-medium ${statusMeta.badgeClass}`}>
                        {statusMeta.label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setInspectPkgId(pkg.id)}
                        className="text-left rounded-lg border border-slate-200 hover:border-blue-300 hover:bg-blue-50/60 px-2.5 py-1.5 transition-colors cursor-pointer group"
                        title="Nhấn để xem chi tiết bước hiện tại"
                      >
                        <div className="flex items-center gap-1.5 font-semibold text-slate-800 group-hover:text-blue-700">
                          <Eye className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600" />
                          <span>{summary.line1}</span>
                        </div>
                        <div className="text-[11px] text-slate-500">{summary.line2}</div>
                        {step3Eval?.alerts?.some((a) => a.severity === 'critical') && (
                          <div className="text-[11px] text-rose-600 font-medium">
                            Có cảnh báo khẩn / trễ hạn hồ sơ
                          </div>
                        )}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      {pkg.linkedProjectId ? (
                        <span className="inline-flex px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-medium">
                          Đã tạo dự án ({pkg.linkedProjectId})
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onSelectPackage(pkg.id)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 font-medium cursor-pointer"
                      >
                        Mở quy trình
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    Không tìm thấy gói thầu phù hợp bộ lọc.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal xem nhanh thông tin bước hiện tại khi bấm vào cột Trạng thái */}
      {inspectedItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-lg p-5 space-y-4 text-xs">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <div className="text-[11px] font-mono text-slate-500">{inspectedItem.pkg.code}</div>
                <h3 className="text-sm font-bold text-slate-900">
                  Chi tiết Bước {resolveCurrentStepNumber(inspectedItem.pkg)} — {inspectedItem.pkg.displayName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectPkgId(null)}
                className="text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Đóng
              </button>
            </div>

            {(() => {
              const { pkg, step3Eval } = inspectedItem;
              const stepNum = resolveCurrentStepNumber(pkg);

              if (stepNum === 1) {
                return (
                  <div className="space-y-2">
                    <div><strong>Người báo giá:</strong> {userMap.get(pkg.step1.assigneeId) || 'Chưa gán'}</div>
                    <div><strong>Thời gian:</strong> {pkg.step1.startDate || '—'} → {pkg.step1.dueDate || '—'}</div>
                    <div><strong>Trạng thái gửi:</strong> {pkg.step1.sendStatus === 'da_gui' ? 'Đã gửi' : 'Chưa gửi'}</div>
                    <div><strong>Kết quả:</strong> {pkg.step1.result === 'thanh_cong' ? 'Thành công' : pkg.step1.result === 'bi_tu_choi' ? 'Bị từ chối' : 'Chờ kết quả'}</div>
                    <div>
                      <strong>File báo giá ({pkg.step1.files.length}):</strong>{' '}
                      {pkg.step1.files.map((f) => f.fileName).join(', ') || 'Chưa có file'}
                    </div>
                  </div>
                );
              }

              if (stepNum === 2) {
                return (
                  <div className="space-y-2">
                    <div><strong>Người lập dự toán:</strong> {userMap.get(pkg.step2.assigneeId) || 'Chưa gán'}</div>
                    <div><strong>Giá trị dự toán:</strong> {formatVnd(pkg.step2.estimatedAmount)}</div>
                    <div><strong>Thời gian:</strong> {pkg.step2.startDate || '—'} → {pkg.step2.dueDate || '—'}</div>
                    <div>
                      <strong>File dự toán ({pkg.step2.files.length}):</strong>{' '}
                      {pkg.step2.files.map((f) => f.fileName).join(', ') || 'Chưa có file'}
                    </div>
                  </div>
                );
              }

              if (stepNum === 3) {
                return (
                  <div className="space-y-2.5">
                    <div><strong>Người đấu thầu:</strong> {userMap.get(pkg.step3.assigneeId) || 'Chưa gán'}</div>
                    <div>
                      <strong>Thời gian CĐT cho phép:</strong> {pkg.step3.biddingDurationDays || '—'} ngày
                      {step3Eval?.remainingHoursToDeadline !== null && step3Eval?.remainingHoursToDeadline !== undefined && (
                        <span> (Còn {formatDurationDaysHours(step3Eval.remainingHoursToDeadline)})</span>
                      )}
                    </div>
                    <div className="font-semibold text-slate-800 pt-1">Tiến độ các bộ hồ sơ:</div>
                    <div className="space-y-1 max-h-52 overflow-y-auto pr-1">
                      {pkg.step3.requiredDocuments.map((d) => (
                        <div key={d.id} className="flex items-center justify-between rounded border border-slate-100 bg-slate-50 px-2.5 py-1.5">
                          <span className="font-medium text-slate-800">{d.name}</span>
                          <span className={d.files?.length > 0 ? 'text-emerald-700 font-semibold' : 'text-rose-600 font-medium'}>
                            {d.status === 'approved' ? 'Đã duyệt (Khóa)' : d.files?.length > 0 ? 'Đã tải file' : 'Chưa có file'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              }

              return (
                <div className="space-y-2">
                  <div><strong>Người ký:</strong> {userMap.get(pkg.step4.signerId) || 'Chưa gán'}</div>
                  <div><strong>Chủ đầu tư / Đối tác:</strong> {pkg.step4.counterpartyName || '—'}</div>
                  <div><strong>Giá trị hợp đồng:</strong> {formatVnd(pkg.step4.contractValue)}</div>
                  <div><strong>Thời gian ký:</strong> {formatVnDateTime(pkg.step4.signedAt)}</div>
                  <div><strong>Trạng thái:</strong> {pkg.step4.signStatus === 'da_ky' ? 'Đã ký' : 'Chờ ký'}</div>
                  <div>
                    <strong>File hợp đồng ({pkg.step4.files.length}):</strong>{' '}
                    {pkg.step4.files.map((f) => f.fileName).join(', ') || 'Chưa có file'}
                  </div>
                </div>
              );
            })()}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setInspectPkgId(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 font-medium cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = inspectedItem.pkg.id;
                  setInspectPkgId(null);
                  onSelectPackage(id);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
              >
                <span>Đi tới thao tác Bước {resolveCurrentStepNumber(inspectedItem.pkg)}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal tạo gói thầu mới */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Tạo Thư mục Gói thầu Mới</h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Đóng
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Mã gói thầu *</label>
                <input
                  required
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  placeholder="VD: BID-202612-004"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tên gói thầu *</label>
                <input
                  required
                  value={form.baseName}
                  onChange={(e) => setForm({ ...form, baseName: e.target.value })}
                  placeholder="VD: Gói thầu Phúc Lộc"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Thời điểm tạo thư mục</label>
                <input
                  type="datetime-local"
                  required
                  value={form.createdAt}
                  onChange={(e) => setForm({ ...form, createdAt: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                />
              </div>
              <div className="rounded-lg bg-blue-50 border border-blue-200 px-3 py-2 text-blue-800">
                Tên thư mục tự động: <strong className="font-semibold">{previewName}</strong>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Người tạo / Phụ trách B1</label>
                <select
                  value={form.createdBy}
                  onChange={(e) => setForm({ ...form, createdBy: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 bg-white"
                >
                  {users.filter((u) => u.active !== false).map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
              >
                Tạo gói thầu
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

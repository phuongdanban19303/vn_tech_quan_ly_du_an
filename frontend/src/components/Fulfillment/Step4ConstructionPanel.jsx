import React, { useState } from 'react';
import { Plus, Upload, CheckCircle2, AlertTriangle, Users, FileText, Wrench } from 'lucide-react';
import { CONSTRUCTION_STATUSES } from '../../domain/fulfillment-construction.js';
import { getLeafLocations } from '../../domain/partners-locations.js';
import { formatVnd } from '../../utils/formatters.js';
import LocationTreeSelect from '../Common/LocationTreeSelect.jsx';

const CONSTRUCTION_STATUS_META = {
  [CONSTRUCTION_STATUSES.DANG_NHAN_LAM]: { label: 'Đang nhận làm', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  [CONSTRUCTION_STATUSES.DA_XONG]: { label: 'Đã xong', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  [CONSTRUCTION_STATUSES.KHONG_LAM_DUOC]: { label: 'Không làm được', cls: 'bg-rose-50 text-rose-700 border-rose-200' }
};

export default function Step4ConstructionPanel({
  project,
  constructions,
  allocations,
  products,
  partners,
  locations,
  users,
  onCreateConstruction,
  onUpdateConstruction,
  onAddCommitmentFile
}) {
  const projectLocations = locations.filter((l) => l.projectId === project.id && l.active !== false);
  const leafLocations = getLeafLocations(project.id, locations);
  const locMap = new Map(projectLocations.map((l) => [l.id, l]));
  const installers = partners.filter((p) => p.type === 'INSTALLER');
  const installerMap = new Map(installers.map((i) => [i.id, i]));
  const userMap = new Map(users.map((u) => [u.id, u]));
  const productMap = new Map(products.map((p) => [p.id, p]));
  const installableAllocs = allocations.filter((a) => a.requiresInstallation !== false);
  const allocMap = new Map(allocations.map((a) => [a.id, a]));

  const [showCreate, setShowCreate] = useState(false);
  const [failModalTask, setFailModalTask] = useState(null);
  const [failReason, setFailReason] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [form, setForm] = useState({
    code: `TC-${project.code}-${String(constructions.length + 1).padStart(2, '0')}`,
    assigneeId: users[0]?.id || '',
    locationNodeId: leafLocations[0]?.id || '',
    installerId: installers[0]?.id || '',
    allocationId: installableAllocs[0]?.id || '',
    qty: installableAllocs[0]?.totalQty || 1,
    promisedHandoverAt: '',
    usesExternalWorkers: false,
    workerName: '',
    workerPhone: '',
    laborCost: 0,
    allowanceName: '',
    allowanceAmount: 0,
    note: ''
  });

  const handleCreate = (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const allowanceExtraCosts = form.allowanceName.trim()
        ? [{ name: form.allowanceName.trim(), amount: Number(form.allowanceAmount || 0) }]
        : [];
      const externalWorkers = form.usesExternalWorkers
        ? [{ fullName: form.workerName, phone: form.workerPhone }]
        : [];

      onCreateConstruction({
        code: form.code,
        assigneeId: form.assigneeId,
        locationNodeId: form.locationNodeId,
        installerId: form.installerId || null,
        usesExternalWorkers: form.usesExternalWorkers,
        externalWorkers,
        promisedHandoverAt: form.promisedHandoverAt || null,
        laborCost: Number(form.laborCost || 0),
        allowanceExtraCosts,
        items: [{ allocationId: form.allocationId, qty: Number(form.qty) }],
        note: form.note
      });
      setShowCreate(false);
    } catch (err) {
      setErrorMsg(err.message || 'Không thể tạo phiếu thi công.');
    }
  };

  const handleMarkDone = (task) => {
    setErrorMsg('');
    try {
      onUpdateConstruction(task.id, {
        constructionStatus: CONSTRUCTION_STATUSES.DA_XONG,
        completedAt: task.completedAt || new Date().toISOString().slice(0, 10),
        handoverConfirmed: true
      });
    } catch (err) {
      setErrorMsg(err.message || 'Không thể chốt hoàn thành thi công.');
    }
  };

  const handleSubmitFail = (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      onUpdateConstruction(failModalTask.id, {
        constructionStatus: CONSTRUCTION_STATUSES.KHONG_LAM_DUOC,
        issueReason: failReason
      });
      setFailModalTask(null);
      setFailReason('');
    } catch (err) {
      setErrorMsg(err.message || 'Không thể cập nhật trạng thái.');
    }
  };

  const handleUploadCommitment = (taskId, fileEvent) => {
    const file = fileEvent.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      onAddCommitmentFile(taskId, {
        fileName: file.name,
        sizeBytes: Math.max(file.size || 1024, 1),
        uploadedBy: users[0]?.id
      });
      fileEvent.target.value = '';
    } catch (err) {
      setErrorMsg(err.message || 'Không thể tải văn bản cam kết.');
    }
  };

  const handleQuickCommitment = (taskId) => {
    setErrorMsg('');
    try {
      onAddCommitmentFile(taskId, {
        fileName: `Cam-ket-thanh-toan-NCTM-${taskId}.pdf`,
        sizeBytes: 245000,
        uploadedBy: users[0]?.id
      });
    } catch (err) {
      setErrorMsg(err.message || 'Không thể đính kèm văn bản cam kết.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Bước 4: Thi công / Lắp đặt (Chỉ áp dụng hàng Có LĐ), NCTM & Chi phí</h3>
          <p className="text-xs text-slate-500">
            Theo dõi đúng 3 trạng thái: <strong>Đang nhận làm</strong> · <strong>Đã xong</strong> · <strong>Không làm được</strong>. Khi thuê Nhân công thuê ngoài (NCTM) bắt buộc có <strong>Họ tên + SĐT</strong> và <strong>Cam kết thanh toán</strong>.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setErrorMsg('');
            setShowCreate(true);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Tạo phiếu thi công
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {constructions.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-8 text-center text-xs text-slate-500">
          Chưa có phiếu thi công nào cho hàng Có lắp đặt.
        </div>
      ) : (
        <div className="space-y-3">
          {constructions.map((task) => {
            const st = CONSTRUCTION_STATUS_META[task.constructionStatus] || CONSTRUCTION_STATUS_META.dang_nhan_lam;
            const loc = locMap.get(task.locationNodeId);
            const installer = installerMap.get(task.installerId);
            const assignee = userMap.get(task.assigneeId);
            const allowanceSum = (task.allowanceExtraCosts || []).reduce((s, c) => s + (c.amount || 0), 0);
            const missingNctmDoc = task.usesExternalWorkers && (!task.paymentCommitmentFiles || task.paymentCommitmentFiles.length === 0);

            return (
              <div key={task.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-900">{task.code}</span>
                      <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${st.cls}`}>
                        {st.label}
                      </span>
                      {task.usesExternalWorkers && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 text-[11px] font-semibold">
                          <Users className="w-3 h-3" />
                          Có NCTM ({task.externalWorkers?.length || 0} thợ)
                        </span>
                      )}
                      {missingNctmDoc && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-semibold">
                          Thiếu Cam kết thanh toán NCTM
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-700">
                      <strong>Điểm thi công:</strong> {loc?.name || task.locationNodeId} •{' '}
                      <strong>Đối tác thi công:</strong> {installer?.name || 'Thuê NCTM trực tiếp'}
                    </div>
                    <div className="text-xs text-slate-600">
                      <strong>Giám sát phụ trách:</strong> {assignee?.fullName || task.assigneeId} •{' '}
                      <span>Cam kết bàn giao: <strong>{task.promisedHandoverAt || '—'}</strong></span>
                      {task.completedAt && <span className="ml-2 text-emerald-700">• Hoàn thành: <strong>{task.completedAt}</strong></span>}
                    </div>
                  </div>

                  {/* Cost Summary */}
                  <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs min-w-[220px] space-y-0.5">
                    <div className="flex justify-between text-slate-600">
                      <span>Chi phí thuê thợ:</span>
                      <span className="tabular-nums font-medium">{formatVnd(task.laborCost || 0)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Phụ cấp &amp; phát sinh ({(task.allowanceExtraCosts || []).length}):</span>
                      <span className="tabular-nums font-medium">{formatVnd(allowanceSum)}</span>
                    </div>
                    <div className="flex justify-between border-t border-slate-200 pt-1 font-bold text-slate-900">
                      <span>Tổng CP thi công:</span>
                      <span className="tabular-nums text-blue-700">{formatVnd(task.totalConstructionCost || 0)}</span>
                    </div>
                  </div>
                </div>

                {task.constructionStatus === CONSTRUCTION_STATUSES.KHONG_LAM_DUOC && task.issueReason && (
                  <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-900">
                    <strong>Lý do Không làm được (cần Leader điều phối):</strong> {task.issueReason}
                  </div>
                )}

                {/* Items & Allowance tags */}
                <div className="flex flex-wrap gap-1.5">
                  {(task.items || []).map((it, idx) => {
                    const al = allocMap.get(it.allocationId);
                    const p = al ? productMap.get(al.productId) : null;
                    return (
                      <span key={idx} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-800 font-medium">
                        <Wrench className="w-3 h-3" />
                        {p?.name || it.allocationId} ×{it.qty}
                      </span>
                    );
                  })}
                  {(task.allowanceExtraCosts || []).map((c) => (
                    <span key={c.id} className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px]">
                      {c.name}: <strong>{formatVnd(c.amount)}</strong>
                    </span>
                  ))}
                </div>

                {/* NCTM Section */}
                {task.usesExternalWorkers && (
                  <div className="rounded-lg bg-purple-50/50 border border-purple-200 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="space-y-1">
                      <div className="font-semibold text-purple-900">Danh sách Nhân công thuê ngoài (NCTM):</div>
                      <div className="flex flex-wrap gap-2">
                        {(task.externalWorkers || []).map((w, idx) => (
                          <span key={idx} className="px-2 py-0.5 rounded bg-white border border-purple-200 text-slate-800">
                            {w.fullName} — <strong>{w.phone}</strong>
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {(task.paymentCommitmentFiles || []).length > 0 ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <FileText className="w-3.5 h-3.5" />
                          {task.paymentCommitmentFiles[task.paymentCommitmentFiles.length - 1].fileName}
                        </span>
                      ) : (
                        <span className="text-rose-700 font-medium">Chưa có Cam kết thanh toán</span>
                      )}
                      <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-purple-300 bg-white hover:bg-purple-50 text-xs font-medium text-purple-800 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        Tải Cam kết
                        <input type="file" className="hidden" onChange={(e) => handleUploadCommitment(task.id, e)} />
                      </label>
                      {missingNctmDoc && (
                        <button
                          type="button"
                          onClick={() => handleQuickCommitment(task.id)}
                          className="px-2.5 py-1 rounded-lg bg-purple-700 text-white text-xs font-medium cursor-pointer"
                        >
                          +Cam kết mẫu
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* 3 Status Actions */}
                <div className="border-t border-slate-100 pt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-slate-500">{task.note || 'Chuyển trạng thái thi công:'}</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {task.constructionStatus !== CONSTRUCTION_STATUSES.DANG_NHAN_LAM && (
                      <button
                        type="button"
                        onClick={() => onUpdateConstruction(task.id, { constructionStatus: CONSTRUCTION_STATUSES.DANG_NHAN_LAM })}
                        className="px-2.5 py-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold cursor-pointer"
                      >
                        Đang nhận làm
                      </button>
                    )}
                    {task.constructionStatus !== CONSTRUCTION_STATUSES.KHONG_LAM_DUOC && (
                      <button
                        type="button"
                        onClick={() => {
                          setFailModalTask(task);
                          setFailReason(task.issueReason || '');
                        }}
                        className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
                      >
                        Không làm được
                      </button>
                    )}
                    {task.constructionStatus !== CONSTRUCTION_STATUSES.DA_XONG && (
                      <button
                        type="button"
                        onClick={() => handleMarkDone(task)}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Đã xong &amp; Xác nhận bàn giao
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Create Construction */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form onSubmit={handleCreate} className="w-full max-w-lg bg-white rounded-xl p-5 space-y-3 shadow-xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-slate-900">Tạo phiếu Thi công / Lắp đặt (Bước 4 — Chỉ hàng Có LĐ)</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mã phiếu *</label>
                <input type="text" required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Giám sát phụ trách (1 người) *</label>
                <select required value={form.assigneeId} onChange={(e) => setForm({ ...form, assigneeId: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white">
                  {users.map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Điểm thi công (Nút lá) *</label>
              <LocationTreeSelect locations={projectLocations} value={form.locationNodeId} onChange={(val) => setForm({ ...form, locationNodeId: val })} leafOnly ariaLabel="Điểm thi công" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Đối tác thi công</label>
                <select value={form.installerId} onChange={(e) => setForm({ ...form, installerId: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white">
                  <option value="">— Thuê NCTM trực tiếp —</option>
                  {installers.map((ins) => <option key={ins.id} value={ins.id}>{ins.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày thợ cam kết bàn giao</label>
                <input type="date" value={form.promisedHandoverAt} onChange={(e) => setForm({ ...form, promisedHandoverAt: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs" />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Hàng hóa Có lắp đặt *</label>
                <select
                  required
                  value={form.allocationId}
                  onChange={(e) => {
                    const al = allocMap.get(e.target.value);
                    setForm({ ...form, allocationId: e.target.value, qty: al?.totalQty || 1 });
                  }}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
                >
                  {installableAllocs.map((a) => {
                    const p = productMap.get(a.productId);
                    return <option key={a.id} value={a.id}>{p?.name || a.id} (KL {a.totalQty})</option>;
                  })}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Số lượng *</label>
                <input type="number" min="1" required value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs tabular-nums" />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-purple-800 pt-1">
              <input type="checkbox" checked={form.usesExternalWorkers} onChange={(e) => setForm({ ...form, usesExternalWorkers: e.target.checked })} />
              Sử dụng Nhân công thuê ngoài (NCTM)
            </label>
            {form.usesExternalWorkers && (
              <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-purple-50 border border-purple-200">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Họ tên thợ NCTM *</label>
                  <input type="text" required value={form.workerName} onChange={(e) => setForm({ ...form, workerName: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">SĐT thợ NCTM *</label>
                  <input type="text" required value={form.workerPhone} onChange={(e) => setForm({ ...form, workerPhone: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white" />
                </div>
              </div>
            )}

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">CP Thi công / Thợ (đ)</label>
                <input type="number" min="0" value={form.laborCost} onChange={(e) => setForm({ ...form, laborCost: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs tabular-nums" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Khoản phụ cấp / phát sinh</label>
                <input type="text" value={form.allowanceName} onChange={(e) => setForm({ ...form, allowanceName: e.target.value })} placeholder="Đi lại, vật tư phụ..." className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Số tiền phụ cấp (đ)</label>
                <input type="number" min="0" value={form.allowanceAmount} onChange={(e) => setForm({ ...form, allowanceAmount: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs tabular-nums" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer">Hủy</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">Lưu phiếu thi công</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Issue Reason for Không làm được */}
      {failModalTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form onSubmit={handleSubmitFail} className="w-full max-w-md bg-white rounded-xl p-5 space-y-3 shadow-xl border border-slate-200">
            <h3 className="text-base font-bold text-rose-800">Báo trạng thái "Không làm được" — {failModalTask.code}</h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Lý do vướng mắc (bắt buộc để Leader điều phối) *</label>
              <textarea
                rows={3}
                required
                value={failReason}
                onChange={(e) => setFailReason(e.target.value)}
                placeholder="VD: Chưa có điện 3 pha, thiếu mặt bằng lắp đặt..."
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setFailModalTask(null)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer">Hủy</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer">Xác nhận Không làm được</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

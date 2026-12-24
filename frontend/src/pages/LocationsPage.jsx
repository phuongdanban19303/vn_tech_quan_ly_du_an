import React, { useState, useEffect } from 'react';
import { FolderTree, Plus, Phone, ChevronRight, ChevronDown, FileSpreadsheet, Pencil, UserCheck } from 'lucide-react';
import {
  LOCATION_CONTACT_TYPES,
  LOCATION_LEVELS,
  getDescendantIds,
  getLocationPath,
  isLeafLocation,
  splitLocationContacts
} from '../domain/partners-locations.js';
import { IMPORT_ENTITY_TYPES } from '../domain/excel-bulk-import.js';
import { rollupEquipmentsByLocation } from '../domain/allocations.js';
import { LOCATION_LEVEL_LABELS } from '../utils/formatters.js';
import LocationTreeSelect from '../components/Common/LocationTreeSelect.jsx';
import ExcelImportModal from '../components/Common/ExcelImportModal.jsx';
import ContactListEditor from '../components/Common/ContactListEditor.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';

export default function LocationsPage({
  project,
  locations,
  allocations,
  products,
  deliveries = [],
  constructions = [],
  onAddLocation,
  onEditLocation,
  onBulkImportLocations
}) {
  const { isLeader } = useAuth();
  const projectNodes = locations.filter((l) => l.projectId === project.id && l.active !== false);
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [collapsedIds, setCollapsedIds] = useState(() => new Set());
  const [showLocModal, setShowLocModal] = useState(false);
  const [editingLoc, setEditingLoc] = useState(null);
  const [showImport, setShowImport] = useState(false);
  const [formError, setFormError] = useState('');

  const [locForm, setLocForm] = useState({
    parentId: '',
    code: '',
    name: '',
    levelType: LOCATION_LEVELS.FACILITY,
    managerRows: [],
    receiverRows: [],
    address: ''
  });

  useEffect(() => {
    if (selectedNodeId && (selectedNodeId === '__PROJECT__' || projectNodes.some((n) => n.id === selectedNodeId))) {
      return;
    }
    const defaultNode = projectNodes.find((n) => n.code === 'TH-VH-PH2') || projectNodes[0];
    setSelectedNodeId(defaultNode ? defaultNode.id : '__PROJECT__');
  }, [project.id, projectNodes.length]);

  const toggleCollapse = (id) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const renderTreeNodes = (parentId = null, depth = 0) => {
    const children = projectNodes.filter((n) => (n.parentId || null) === parentId);
    return children.map((node) => {
      const hasChildren = projectNodes.some((n) => n.parentId === node.id);
      const isSelected = selectedNodeId === node.id;
      const isCollapsed = collapsedIds.has(node.id);
      const rollup = rollupEquipmentsByLocation(node.id, projectNodes, allocations, products);

      return (
        <div key={node.id} className={depth > 0 ? 'pl-4 ml-2 border-l border-slate-200' : ''}>
          <div
            onClick={() => setSelectedNodeId(node.id)}
            className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg cursor-pointer text-xs transition-colors ${
              isSelected
                ? 'bg-blue-600 text-white font-semibold'
                : 'hover:bg-slate-100 text-slate-800'
            }`}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              {hasChildren ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleCollapse(node.id);
                  }}
                  className="p-0.5 rounded hover:bg-black/10 shrink-0"
                  aria-label="Mở rộng nhánh"
                >
                  {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              ) : (
                <span className="w-4 h-4 flex items-center justify-center shrink-0">
                  <span className={`w-2 h-2 rounded-full ${isSelected ? 'bg-white' : 'bg-emerald-500'}`} />
                </span>
              )}
              <span className="truncate">{node.name}</span>
            </div>

            <span
              className={`px-1.5 py-0.5 rounded text-[10px] tabular-nums shrink-0 ${
                isSelected ? 'bg-white text-blue-700' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {rollup.totalQty} TB
            </span>
          </div>

          {hasChildren && !isCollapsed && (
            <div className="mt-0.5 space-y-0.5">{renderTreeNodes(node.id, depth + 1)}</div>
          )}
        </div>
      );
    });
  };

  const selectedNode = projectNodes.find((n) => n.id === selectedNodeId) || null;
  const breadcrumb = selectedNode ? getLocationPath(selectedNode.id, projectNodes) : [];
  const rolledData = selectedNode
    ? rollupEquipmentsByLocation(selectedNode.id, projectNodes, allocations, products)
    : {
        isDirect: false,
        leafCount: projectNodes.filter((n) => isLeafLocation(n.id, projectNodes)).length,
        totalQty: allocations.reduce((s, a) => s + a.totalQty, 0),
        items: allocations.map((a) => {
          const p = products.find((item) => item.id === a.productId);
          return {
            productId: a.productId,
            sku: p?.sku || '',
            name: p?.name || a.productId,
            unit: p?.unit || '',
            unitPriceVat: a.unitPriceVat,
            qty: a.totalQty,
            amount: a.totalQty * a.unitPriceVat,
            sources: []
          };
        })
      };

  const scopeNodeIds = new Set(
    selectedNode
      ? [selectedNode.id, ...getDescendantIds(selectedNode.id, projectNodes)]
      : projectNodes.map((n) => n.id)
  );
  const scopedDeliveries = deliveries.filter((d) => d.projectId === project.id && scopeNodeIds.has(d.locationNodeId));
  const scopedConstructions = constructions.filter((c) => c.projectId === project.id && scopeNodeIds.has(c.locationNodeId));
  const scopedOffsiteQty = scopedDeliveries.reduce(
    (sum, d) => sum + (d.items || []).reduce((s2, it) => s2 + (it.offsiteStoredQty || 0), 0),
    0
  );
  const scopedDoneConstructions = scopedConstructions.filter((c) => c.constructionStatus === 'da_xong').length;

  const openAddLoc = () => {
    setFormError('');
    setEditingLoc(null);
    setLocForm({
      parentId: selectedNode ? selectedNode.id : '',
      code: '',
      name: '',
      levelType: LOCATION_LEVELS.FACILITY,
      managerRows: [],
      receiverRows: [],
      address: ''
    });
    setShowLocModal(true);
  };

  const openEditLoc = (node) => {
    if (!node) return;
    setFormError('');
    setEditingLoc(node);
    const { managers, receivers } = splitLocationContacts(node.contacts);
    setLocForm({
      parentId: node.parentId || '',
      code: node.code || '',
      name: node.name || '',
      levelType: node.levelType || LOCATION_LEVELS.FACILITY,
      managerRows: managers,
      receiverRows: receivers,
      address: node.address || ''
    });
    setShowLocModal(true);
  };

  const handleSaveLocation = async (e) => {
    e.preventDefault();
    setFormError('');
    try {
      const contacts = [
        ...(locForm.managerRows || [])
          .filter((r) => r.contactName && r.contactName.trim())
          .map((r) => ({ contactName: r.contactName.trim(), contactRole: LOCATION_CONTACT_TYPES.MANAGER, phone: (r.phone || '').trim() })),
        ...(locForm.receiverRows || [])
          .filter((r) => r.contactName && r.contactName.trim())
          .map((r) => ({ contactName: r.contactName.trim(), contactRole: LOCATION_CONTACT_TYPES.RECEIVER, phone: (r.phone || '').trim() }))
      ];
      if (editingLoc && onEditLocation) {
        await onEditLocation(editingLoc.id, {
          parentId: locForm.parentId || null,
          code: locForm.code,
          name: locForm.name,
          address: locForm.address,
          contacts
        });
      } else {
        const created = await onAddLocation({
          projectId: project.id,
          parentId: locForm.parentId || null,
          code: locForm.code,
          name: locForm.name,
          levelType: locForm.levelType,
          address: locForm.address,
          contacts
        });
        if (created?.id) {
          setSelectedNodeId(created.id);
        }
      }
      setShowLocModal(false);
    } catch (err) {
      setFormError(err.message || 'Không thể lưu địa điểm.');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* Left: Tree */}
      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <FolderTree className="w-4 h-4 text-blue-600" />
            <h2 className="text-sm font-bold text-slate-900">Cây Địa điểm Triển khai</h2>
          </div>
          <div className="flex items-center gap-1.5">
            {onBulkImportLocations && (
              <button
                type="button"
                onClick={() => setShowImport(true)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                title="Import cây địa điểm từ Excel / CSV"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Excel
              </button>
            )}
            <button
              type="button"
              onClick={openAddLoc}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Thêm cấp
            </button>
          </div>
        </div>

        {/* Project Root Node */}
        <div
          onClick={() => setSelectedNodeId('__PROJECT__')}
          className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg cursor-pointer text-xs font-semibold ${
            selectedNodeId === '__PROJECT__'
              ? 'bg-blue-600 text-white'
              : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-200'
          }`}
        >
          <span className="truncate">[Toàn dự án] {project.name}</span>
          <span className="text-[11px] shrink-0 tabular-nums">
            {allocations.reduce((s, a) => s + a.totalQty, 0)} TB
          </span>
        </div>

        <div className="space-y-1">{renderTreeNodes(null, 0)}</div>
      </div>

      {/* Right: Node Detail + Roll-up Equipment */}
      <div className="lg:col-span-8 space-y-4 min-w-0">
        {formError && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">{formError}</div>
        )}

        {/* Selected Node Header */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
            <span>{project.name}</span>
            {breadcrumb.map((b) => (
              <React.Fragment key={b.id}>
                <span>/</span>
                <button
                  type="button"
                  onClick={() => setSelectedNodeId(b.id)}
                  className="hover:underline text-slate-700 font-medium cursor-pointer"
                >
                  {b.name}
                </button>
              </React.Fragment>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-xs font-semibold">
                  {selectedNode ? LOCATION_LEVEL_LABELS[selectedNode.levelType] : 'Cấp Toàn dự án'}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-xs">
                  {rolledData.isDirect
                    ? 'Nút lá — gán thiết bị trực tiếp'
                    : `Tự động cộng gộp từ ${rolledData.leafCount} cơ sở bên dưới`}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">
                  {selectedNode ? selectedNode.name : project.name}
                </h3>
                {isLeader && selectedNode && onEditLocation && (
                  <button
                    type="button"
                    onClick={() => openEditLoc(selectedNode)}
                    aria-label={`Chỉnh sửa địa điểm ${selectedNode.name}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-blue-600 cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    Chỉnh sửa
                  </button>
                )}
              </div>
              {selectedNode?.address && (
                <div className="text-xs text-slate-500 mt-0.5">{selectedNode.address}</div>
              )}
            </div>

            {selectedNode && selectedNode.contacts?.length > 0 && (() => {
              const { managers, receivers } = splitLocationContacts(selectedNode.contacts);
              return (
                <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs space-y-1.5">
                  {managers.length > 0 && (
                    <div className="space-y-0.5">
                      <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                        <UserCheck className="w-3 h-3 text-blue-600" /> Người quản lý địa điểm:
                      </div>
                      {managers.map((c, idx) => (
                        <div key={`mgr-${idx}`} className="font-semibold text-slate-800">
                          {c.contactName}{c.phone ? ` — ${c.phone}` : ''}
                        </div>
                      ))}
                    </div>
                  )}
                  {receivers.length > 0 && (
                    <div className="space-y-0.5">
                      <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                        <Phone className="w-3 h-3 text-emerald-600" /> Người tiếp nhận bàn giao:
                      </div>
                      {receivers.map((c, idx) => (
                        <div key={`rec-${idx}`} className="font-semibold text-slate-800">
                          {c.contactName}{c.phone ? ` — ${c.phone}` : ''}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Delivery & Construction quick status */}
          {(scopedDeliveries.length > 0 || scopedConstructions.length > 0) && (
            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-800 font-semibold">
                Giao nhận: {scopedDeliveries.filter((d) => d.status === 'delivered').length}/{scopedDeliveries.length} đợt
              </span>
              {scopedOffsiteQty > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 font-semibold">
                  Gửi kho tạm: {scopedOffsiteQty} SP
                </span>
              )}
              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 font-semibold">
                Thi công: {scopedDoneConstructions}/{scopedConstructions.length} phiếu xong
              </span>
            </div>
          )}
        </div>

        {/* Rolled-up Equipment */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-slate-900">Thiết bị thuộc phạm vi cấp đang chọn</h4>
              <p className="text-xs text-slate-500">
                {rolledData.isDirect
                  ? 'Danh sách gán trực tiếp tại cơ sở này.'
                  : `Tự cộng dồn toàn bộ thiết bị của ${rolledData.leafCount} nút con bên dưới.`}
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-xs font-bold text-slate-800 tabular-nums">
              {rolledData.items.length} mặt hàng • {rolledData.totalQty.toLocaleString('vi-VN')} sản phẩm
            </span>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg max-h-96 overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2 px-3 font-semibold">Tên hàng hóa</th>
                  <th className="py-2 px-3 font-semibold">Ký mã hiệu</th>
                  <th className="py-2 px-3 font-semibold text-right">Số lượng</th>
                  <th className="py-2 px-3 font-semibold">ĐVT</th>
                  <th className="py-2 px-3 font-semibold">Phân loại LĐ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rolledData.items.map((item) => {
                  const alloc = allocations.find((a) => a.productId === item.productId);
                  const needsInstall = alloc ? alloc.requiresInstallation !== false : true;
                  return (
                    <tr key={item.productId} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-medium text-slate-900">{item.name}</td>
                      <td className="py-2 px-3 font-mono text-slate-500">{item.sku}</td>
                      <td className="py-2 px-3 text-right font-bold tabular-nums">{item.qty.toLocaleString('vi-VN')}</td>
                      <td className="py-2 px-3">{item.unit}</td>
                      <td className="py-2 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            needsInstall ? 'bg-blue-50 text-blue-700' : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {needsInstall ? 'Có LĐ' : 'Không LĐ'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {rolledData.items.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-500">
                      Chưa có thiết bị phân bổ vào địa điểm này.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Add / Edit Location Modal */}
      {showLocModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form onSubmit={handleSaveLocation} className="w-full max-w-lg bg-white rounded-xl p-5 space-y-3 shadow-xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-slate-900">
              {editingLoc ? `Chỉnh sửa địa điểm: ${editingLoc.name}` : 'Thêm cấp / Điểm triển khai mới'}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mã điểm <span className="text-rose-500">*</span></label>
                <input
                  type="text"
                  required
                  value={locForm.code}
                  onChange={(e) => setLocForm({ ...locForm, code: e.target.value })}
                  placeholder="VD: DIEM-C"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Cấp địa điểm</label>
                <select
                  disabled={Boolean(editingLoc)}
                  value={locForm.levelType}
                  onChange={(e) => setLocForm({ ...locForm, levelType: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white disabled:bg-slate-100"
                >
                  {Object.entries(LOCATION_LEVEL_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Thuộc cấp cha</label>
              <LocationTreeSelect
                locations={editingLoc ? projectNodes.filter((n) => n.id !== editingLoc.id) : projectNodes}
                value={locForm.parentId}
                onChange={(val) => setLocForm({ ...locForm, parentId: val })}
                placeholder="— Cấp gốc (Xã / Trường) —"
                emptyLabel="— Cấp gốc (Xã / Trường) —"
                ariaLabel="Thuộc cấp cha"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tên địa điểm <span className="text-rose-500">*</span></label>
              <input
                type="text"
                required
                value={locForm.name}
                onChange={(e) => setLocForm({ ...locForm, name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>

            <ContactListEditor
              title="Người quản lý (VD: Hiệu trưởng, Hiệu phó)"
              addLabel="Thêm người quản lý"
              rows={locForm.managerRows}
              onChange={(rows) => setLocForm((prev) => ({ ...prev, managerRows: rows }))}
              namePlaceholder="Tên người quản lý"
            />

            <ContactListEditor
              title="Người tiếp nhận bàn giao (VD: Bảo vệ, Cô giáo)"
              addLabel="Thêm người tiếp nhận"
              rows={locForm.receiverRows}
              onChange={(rows) => setLocForm((prev) => ({ ...prev, receiverRows: rows }))}
              namePlaceholder="Tên người tiếp nhận"
            />

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowLocModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer">Hủy</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">Lưu địa điểm</button>
            </div>
          </form>
        </div>
      )}
      {onBulkImportLocations && (
        <ExcelImportModal
          open={showImport}
          entityType={IMPORT_ENTITY_TYPES.LOCATION}
          title="Import Cây Địa điểm Triển khai từ Excel / CSV"
          subtitle="Hỗ trợ dựng tự động cây nhiều cấp (Xã → Trường → Phân hiệu → Điểm trường) theo cột Mã cấp cha."
          templateFilePrefix={`cay-dia-diem-${project.code}`}
          previewColumns={[
            { key: 'code', label: 'Mã điểm' },
            { key: 'name', label: 'Tên địa điểm' },
            { key: 'levelType', label: 'Cấp', render: (r) => LOCATION_LEVEL_LABELS[r.levelType] || r.levelType },
            { key: 'parentCode', label: 'Mã cấp cha', render: (r) => r.parentCode || 'Cấp gốc' }
          ]}
          onConfirmImport={(rows) => onBulkImportLocations(rows)}
          onClose={() => setShowImport(false)}
        />
      )}
    </div>
  );
}

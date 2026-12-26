function userNameById(userId, userMap) {
  if (!userId) return '';
  const u = userMap.get(userId);
  return u?.fullName || userId;
}

function partnerNameById(partnerId, partnerMap) {
  if (!partnerId) return '';
  const p = partnerMap.get(partnerId);
  return p?.name || partnerId;
}

function locationNameById(locId, locMap) {
  if (!locId) return '';
  const loc = locMap.get(locId);
  return loc?.name || locId;
}

function normalizeBidStatus(rawStatus, isSigned = false) {
  if (isSigned) return { label: 'Đã ký HĐ', tone: 'emerald' };
  const st = String(rawStatus || '').toLowerCase();
  if (st === 'completed' || st === 'done' || st === 'da_xong' || st === 'da_ky') {
    return { label: 'Hoàn thành', tone: 'emerald' };
  }
  if (st === 'in_progress' || st === 'dang_lam' || st === 'cho_ky') {
    return { label: 'Đang làm', tone: 'blue' };
  }
  return { label: 'Chờ làm', tone: 'slate' };
}

function groupCounts(items, getKey, getLabel) {
  const map = new Map();
  for (const item of items) {
    const key = getKey(item);
    if (!key) continue;
    const prev = map.get(key) || { label: getLabel(item, key), count: 0 };
    prev.count += 1;
    map.set(key, prev);
  }
  return Array.from(map.values());
}

const LEGACY_TEMPLATE_TITLES = new Set([
  'Thu thập bảng kê hàng hóa & gửi báo giá Chủ đầu tư',
  'Lập bảng dự toán chi tiết & kiểm soát giá vốn',
  'Chuẩn bị 6 bộ hồ sơ dự thầu & nộp thầu đúng hạn',
  'Thương thảo ký kết Hợp đồng & chuyển giao Dự án',
  'Rà soát danh mục & định mức hàng hóa hợp đồng',
  'Lập Đơn nhập mua & đặt hàng Nhà cung cấp',
  'Thu thập Hóa đơn đầu vào & CO-CQ / GTCNXX',
  'Điều phối lịch giao nhận đến điểm trường / kho',
  'Cập nhật chi phí vận chuyển & Biên bản giao nhận',
  'Điều phối giao nhận hàng hóa & Biên bản bàn giao',
  'Kiểm tra phân loại hàng Có lắp đặt / Không lắp đặt',
  'Tổ chức thi công lắp đặt & theo dõi tiến độ',
  'Phân công đội thợ / nhân công thi công lắp đặt',
  'Hoàn thiện bộ hồ sơ Bàn giao Nghiệm thu tổng'
]);

export function isLegacySeededTask(task) {
  if (!task || !task.title) return false;
  return LEGACY_TEMPLATE_TITLES.has(String(task.title).trim());
}

/**
 * Computes real-time status, active participants, and real step items across GĐ1 (DT_B1..DT_B4) & GĐ2 (B1..B4).
 */
export function buildStepTrackingMap({
  bidPackage = null,
  project = null,
  procurements = [],
  deliveries = [],
  constructions = [],
  acceptance = null,
  locations = [],
  users = [],
  partners = []
}) {
  const userMap = new Map((users || []).filter(Boolean).map((u) => [u.id, u]));
  const partnerMap = new Map((partners || []).filter(Boolean).map((p) => [p.id, p]));
  const locMap = new Map((locations || []).filter(Boolean).map((l) => [l.id, l]));
  const map = {};

  const s1 = bidPackage?.step1 || {};
  const s1RawIds = [
    s1.assigneeId,
    s1.secondaryAssigneeId,
    ...(Array.isArray(s1.assigneeIds) ? s1.assigneeIds : [])
  ].filter(Boolean);
  const s1Users = [...new Set(s1RawIds.map((id) => userNameById(id, userMap)))];
  const s1Status = normalizeBidStatus(s1.status);
  map.DT_B1 = {
    status: s1Status,
    participants: s1Users.map((name) => ({ name, role: 'Báo giá & tìm NCC' })),
    realItems: bidPackage
      ? [{
          id: 'real-dt-b1',
          code: 'Báo giá',
          title: s1Users.length > 0 ? `Phụ trách: ${s1Users.join(', ')}` : 'Hồ sơ báo giá đầu vào',
          meta: `${(s1.files || []).length} tài liệu${s1.note ? ` • ${s1.note}` : ''}`,
          status: s1Status
        }]
      : []
  };

  const s2 = bidPackage?.step2 || {};
  const s2RawIds = [
    s2.assigneeId,
    s2.secondaryAssigneeId,
    ...(Array.isArray(s2.assigneeIds) ? s2.assigneeIds : [])
  ].filter(Boolean);
  const s2Users = [...new Set(s2RawIds.map((id) => userNameById(id, userMap)))];
  const s2Status = normalizeBidStatus(s2.status);
  map.DT_B2 = {
    status: s2Status,
    participants: s2Users.map((name) => ({ name, role: 'Lập dự toán & giá vốn' })),
    realItems: bidPackage
      ? [{
          id: 'real-dt-b2',
          code: 'Dự toán',
          title: s2Users.length > 0 ? `Phụ trách: ${s2Users.join(', ')}` : 'Bảng dự toán & giá vốn',
          meta: `${(s2.files || []).length} tài liệu${s2.note ? ` • ${s2.note}` : ''}`,
          status: s2Status
        }]
      : []
  };

  const s3 = bidPackage?.step3 || {};
  const s3Docs = Array.isArray(s3.documents) ? s3.documents : [];
  const s3DoneDocs = s3Docs.filter((d) => ['approved', 'completed', 'done'].includes(String(d?.status || '').toLowerCase())).length;
  const s3Participants = [];
  if (s3.assigneeId) {
    s3Participants.push({ name: userNameById(s3.assigneeId, userMap), role: 'Phụ trách chung GĐ3' });
  }
  for (const docGroup of groupCounts(s3Docs, (d) => d?.assigneeId, (d, id) => userNameById(id, userMap))) {
    s3Participants.push({ name: docGroup.label, role: `Phụ trách ${docGroup.count} bộ hồ sơ` });
  }
  const s3Status = s3Docs.length > 0
    ? { label: `${s3DoneDocs}/${s3Docs.length} HS xong`, tone: s3DoneDocs === s3Docs.length ? 'emerald' : 'blue' }
    : normalizeBidStatus(s3.status);
  map.DT_B3 = {
    status: s3Status,
    participants: s3Participants,
    realItems: s3Docs.length > 0
      ? s3Docs.map((doc, idx) => ({
          id: doc.id || `real-dt-b3-${idx}`,
          code: `HS-${idx + 1}`,
          title: doc.name || doc.title || `Hồ sơ #${idx + 1}`,
          meta: [
            doc.assigneeId ? `Phụ trách: ${userNameById(doc.assigneeId, userMap)}` : '',
            `${(doc.files || []).length} file`
          ].filter(Boolean).join(' • '),
          status: normalizeBidStatus(doc.status)
        }))
      : (bidPackage
          ? [{
              id: 'real-dt-b3-empty',
              code: 'Hồ sơ thầu',
              title: s3Participants.length > 0 ? `Phụ trách: ${s3Participants.map((p) => p.name).join(', ')}` : 'Chưa khởi tạo bộ hồ sơ dự thầu',
              meta: s3.submissionDeadline ? `Hạn nộp: ${s3.submissionDeadline}` : 'Mở bước 3 để khởi tạo hồ sơ',
              status: s3Status
            }]
          : [])
  };

  const s4 = bidPackage?.step4 || {};
  const isSigned = s4.signStatus === 'da_ky' || bidPackage?.overallStatus === 'won_contract_signed';
  const s4Signer = s4.signerId || s4.assigneeId;
  const s4Status = normalizeBidStatus(s4.status, isSigned);
  map.DT_B4 = {
    status: s4Status,
    participants: s4Signer ? [{ name: userNameById(s4Signer, userMap), role: 'Ký kết & bàn giao HĐ' }] : [],
    realItems: bidPackage
      ? [{
          id: 'real-dt-b4',
          code: s4.contractNumber || 'Hợp đồng',
          title: s4.counterpartyName ? `Chủ đầu tư: ${s4.counterpartyName}` : 'Hồ sơ ký kết Hợp đồng',
          meta: [
            s4Signer ? `Người ký: ${userNameById(s4Signer, userMap)}` : '',
            `${(s4.files || []).length} file`
          ].filter(Boolean).join(' • '),
          status: s4Status
        }]
      : []
  };

  // GĐ2 Steps (B1..B4)
  const projProcs = project ? (procurements || []).filter((p) => p.projectId === project.id) : (procurements || []);
  const projDels = project ? (deliveries || []).filter((d) => d.projectId === project.id) : (deliveries || []);
  const projCons = project ? (constructions || []).filter((c) => c.projectId === project.id) : (constructions || []);

  const deliveredProcIds = new Set(
    projDels.filter((d) => d.status === 'delivered' && d.procurementBatchId).map((d) => d.procurementBatchId)
  );
  const receivedProcs = projProcs.filter((p) => p.status === 'received' || deliveredProcIds.has(p.id)).length;
  map.B1 = {
    status: projProcs.length === 0
      ? { label: 'Chưa có đơn', tone: 'slate' }
      : { label: `${receivedProcs}/${projProcs.length} đơn đã nhận`, tone: receivedProcs === projProcs.length ? 'emerald' : 'blue' },
    participants: groupCounts(projProcs, (p) => p.assigneeId, (p, id) => userNameById(id, userMap))
      .map((g) => ({ name: g.label, role: `Phụ trách ${g.count} đơn nhập mua` })),
    realItems: projProcs.map((proc) => {
      const isDone = proc.status === 'received' || deliveredProcIds.has(proc.id);
      const supplierName = proc.supplierId ? partnerNameById(proc.supplierId, partnerMap) : '';
      const assigneeName = proc.assigneeId ? userNameById(proc.assigneeId, userMap) : '';
      const locName = proc.locationNodeId ? locationNameById(proc.locationNodeId, locMap) : (proc.hubLocationNote || '');
      return {
        id: `real-b1-${proc.id}`,
        code: proc.code || 'Đơn mua',
        title: proc.batchName || proc.code,
        meta: [
          assigneeName ? `Phụ trách: ${assigneeName}` : '',
          supplierName ? `NCC: ${supplierName}` : '',
          locName ? `Giao tại: ${locName}` : '',
          `${(proc.items || []).length} mặt hàng`,
          proc.supplierPromisedAt ? `Hẹn giao: ${proc.supplierPromisedAt}` : ''
        ].filter(Boolean).join(' • '),
        status: isDone ? { label: 'Đã nhận hàng', tone: 'emerald' } : { label: 'Đang về / Chờ nhận', tone: 'blue' }
      };
    })
  };

  const doneDels = projDels.filter((d) => d.status === 'delivered').length;
  map.B2 = {
    status: projDels.length === 0
      ? { label: 'Chưa có đợt giao', tone: 'slate' }
      : { label: `${doneDels}/${projDels.length} đợt hoàn tất`, tone: doneDels === projDels.length ? 'emerald' : 'blue' },
    participants: groupCounts(projDels, (d) => d.assigneeId, (d, id) => userNameById(id, userMap))
      .map((g) => ({ name: g.label, role: `Phụ trách ${g.count} đợt giao nhận` })),
    realItems: projDels.map((del) => {
      const isDone = del.status === 'delivered';
      const assigneeName = del.assigneeId ? userNameById(del.assigneeId, userMap) : '';
      const locName = del.locationNodeId ? locationNameById(del.locationNodeId, locMap) : (del.hubLocationNote || '');
      return {
        id: `real-b2-${del.id}`,
        code: del.code || 'Giao nhận',
        title: del.batchName || del.code,
        meta: [
          assigneeName ? `Phụ trách: ${assigneeName}` : '',
          locName ? `Điểm giao: ${locName}` : '',
          del.plannedDeliveryAt ? `Ngày giao: ${del.plannedDeliveryAt}` : '',
          `${(del.items || []).length} mặt hàng`
        ].filter(Boolean).join(' • '),
        status: isDone
          ? { label: del.deliveryDestinationType === 'INSTALL_SITE' ? 'Đã bàn giao' : 'Đã nhận', tone: 'emerald' }
          : { label: 'Đang giao', tone: 'blue' }
      };
    })
  };

  const doneCons = projCons.filter((c) => c.status === 'DA_XONG').length;
  const b3Participants = [];
  for (const g of groupCounts(projCons, (c) => c.assigneeId, (c, id) => userNameById(id, userMap))) {
    b3Participants.push({ name: g.label, role: `Giám sát ${g.count} phiếu thi công` });
  }
  for (const g of groupCounts(projCons, (c) => c.installerId, (c, id) => partnerNameById(id, partnerMap))) {
    b3Participants.push({ name: g.label, role: `Đội thợ thi công ${g.count} phiếu` });
  }
  map.B3 = {
    status: projCons.length === 0
      ? { label: 'Chưa có phiếu TC', tone: 'slate' }
      : { label: `${doneCons}/${projCons.length} phiếu xong`, tone: doneCons === projCons.length ? 'emerald' : 'blue' },
    participants: b3Participants,
    realItems: projCons.map((tc) => {
      const isDone = tc.status === 'DA_XONG';
      const assigneeName = tc.assigneeId ? userNameById(tc.assigneeId, userMap) : '';
      const installerName = tc.installerId ? partnerNameById(tc.installerId, partnerMap) : '';
      const locName = tc.locationNodeId ? locationNameById(tc.locationNodeId, locMap) : '';
      return {
        id: `real-b3-${tc.id}`,
        code: tc.code || 'Thi công',
        title: tc.workTitle || tc.code,
        meta: [
          assigneeName ? `Giám sát: ${assigneeName}` : '',
          installerName ? `Đội thợ: ${installerName}` : '',
          locName ? `Điểm LĐ: ${locName}` : '',
          tc.promisedHandoverAt ? `Cam kết: ${tc.promisedHandoverAt}` : ''
        ].filter(Boolean).join(' • '),
        status: isDone ? { label: 'Đã xong', tone: 'emerald' } : { label: 'Đang nhận làm', tone: 'blue' }
      };
    })
  };

  const accDocs = Array.isArray(acceptance?.documents) ? acceptance.documents : [];
  const accApproved = accDocs.filter((d) => d?.status === 'approved' || d?.status === 'completed').length;
  const accParticipants = groupCounts(accDocs, (d) => d?.assigneeId, (d, id) => userNameById(id, userMap))
    .map((g) => ({ name: g.label, role: `Phụ trách ${g.count} hồ sơ NT` }));
  if (accParticipants.length === 0 && acceptance?.assigneeId) {
    accParticipants.push({ name: userNameById(acceptance.assigneeId, userMap), role: 'Phụ trách nghiệm thu' });
  }
  map.B4 = {
    status: accDocs.length === 0
      ? { label: 'Chờ nghiệm thu', tone: 'slate' }
      : { label: `${accApproved}/${accDocs.length} HS duyệt`, tone: accApproved === accDocs.length ? 'emerald' : 'blue' },
    participants: accParticipants,
    realItems: accDocs.map((doc, idx) => {
      const isDone = doc?.status === 'approved' || doc?.status === 'completed';
      const assigneeName = doc?.assigneeId ? userNameById(doc.assigneeId, userMap) : '';
      return {
        id: doc.id || `real-b4-${idx}`,
        code: `NT-${idx + 1}`,
        title: doc.title || doc.name || `Hồ sơ nghiệm thu #${idx + 1}`,
        meta: [
          assigneeName ? `Phụ trách: ${assigneeName}` : '',
          `${(doc.files || []).length} file`
        ].filter(Boolean).join(' • '),
        status: isDone ? { label: 'Đã duyệt', tone: 'emerald' } : { label: 'Chờ duyệt / Đang làm', tone: 'blue' }
      };
    })
  };

  return map;
}

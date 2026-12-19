import {
  DomainError,
  ERROR_CODES,
  requireNonEmptyString,
  requireObject
} from './errors.js';
import { OVERALL_BID_STATUSES } from './bidding-common.js';
import { FULFILLMENT_STATUSES } from './allocations.js';
import { PROCUREMENT_STATUSES } from './fulfillment-procurement.js';
import { DELIVERY_STATUSES, evaluateBatchClassificationGate } from './fulfillment-delivery.js';
import { CONSTRUCTION_STATUSES } from './fulfillment-construction.js';
import {
  ACCEPTANCE_APPROVAL_STATUSES,
  ACCEPTANCE_OVERALL_STATUSES
} from './fulfillment-acceptance.js';
import {
  PROJECT_TASK_STATUSES,
  PROJECT_TASK_STEP_LABELS
} from './project-tasks.js';

export const OVERLOAD_THRESHOLD_PERCENT = 40;
export const DEFAULT_EXTERNAL_COST_ALERT_RATIO_PERCENT = 8;
export const TOP_EXTRA_ITEMS_LIMIT = 8;

const VALID_PERIOD_FILTERS = Object.freeze(['all', 'month', 'quarter', 'year']);

function safePercent(part, total, decimals = 0) {
  if (!total || total <= 0 || !Number.isFinite(part)) {
    return 0;
  }
  const raw = (part / total) * 100;
  return decimals > 0 ? Number(raw.toFixed(decimals)) : Math.round(raw);
}

function isDatePast(dateString, nowMs) {
  if (!dateString || typeof dateString !== 'string') {
    return false;
  }
  const parsed = Date.parse(dateString);
  if (Number.isNaN(parsed)) {
    return false;
  }
  return parsed < nowMs;
}

function matchesPeriod(dateString, period, nowDate) {
  if (period === 'all' || !dateString) {
    return true;
  }
  const parsed = Date.parse(dateString);
  if (Number.isNaN(parsed)) {
    return true;
  }
  const target = new Date(parsed);
  if (target.getUTCFullYear() !== nowDate.getUTCFullYear()) {
    return false;
  }
  if (period === 'year') {
    return true;
  }
  if (period === 'month') {
    return target.getUTCMonth() === nowDate.getUTCMonth();
  }
  if (period === 'quarter') {
    return Math.floor(target.getUTCMonth() / 3) === Math.floor(nowDate.getUTCMonth() / 3);
  }
  return true;
}

function isBidStep1Done(step1) {
  return Boolean(step1 && (step1.result === 'thanh_cong' || step1.status === 'approved'));
}

function isBidStep2Done(step2) {
  return Boolean(step2 && step2.status === 'completed');
}

function isBidStep3Done(step3) {
  return Boolean(step3 && (step3.result === 'duyet' || step3.status === 'approved'));
}

function isBidStep4Done(step4) {
  return Boolean(step4 && (step4.signStatus === 'da_ky' || step4.status === 'signed'));
}

function getBidStep3Docs(step3) {
  if (!step3) {
    return [];
  }
  if (Array.isArray(step3.requiredDocuments)) {
    return step3.requiredDocuments;
  }
  if (Array.isArray(step3.documents)) {
    return step3.documents;
  }
  return [];
}

function extractPreProjectTasks(bidPackages, projectMap, nowMs, projectTasks = []) {
  const tasks = [];
  const bidMap = new Map((bidPackages || []).filter(Boolean).map((b) => [b.id, b]));

  for (const bid of bidPackages) {
    if (!bid) {
      continue;
    }
    const linkedProject = bid.linkedProjectId ? projectMap.get(bid.linkedProjectId) : null;
    const projectId = linkedProject ? linkedProject.id : bid.id;
    const projectName = linkedProject ? linkedProject.name : (bid.displayName || bid.baseName || bid.code);

    if (bid.step1 && bid.step1.assigneeId) {
      const done = isBidStep1Done(bid.step1);
      const sent = bid.step1.sendStatus === 'da_gui' || bid.step1.status === 'sent';
      tasks.push({
        id: `${bid.id}-s1`,
        userId: bid.step1.assigneeId,
        projectId,
        projectName,
        phase: 'PRE_PROJECT',
        stepLabel: 'Tiền DA · B1 Báo giá',
        title: `Báo giá (${bid.code})`,
        progressPercent: done ? 100 : (sent ? 70 : 30),
        status: bid.step1.result && bid.step1.result !== 'pending' ? bid.step1.result : (bid.step1.sendStatus || bid.step1.status || 'in_progress'),
        dueDate: bid.step1.dueDate || null,
        isCompleted: done,
        isOverdue: !done && isDatePast(bid.step1.dueDate, nowMs)
      });
    }

    if (bid.step2 && bid.step2.assigneeId) {
      const done = isBidStep2Done(bid.step2);
      tasks.push({
        id: `${bid.id}-s2`,
        userId: bid.step2.assigneeId,
        projectId,
        projectName,
        phase: 'PRE_PROJECT',
        stepLabel: 'Tiền DA · B2 Dự toán',
        title: `Lập dự toán (${bid.code})`,
        progressPercent: done ? 100 : (bid.step2.status === 'in_progress' ? 50 : 0),
        status: bid.step2.status || 'not_started',
        dueDate: bid.step2.dueDate || null,
        isCompleted: done,
        isOverdue: !done && isDatePast(bid.step2.dueDate, nowMs)
      });
    }

    const step3Docs = getBidStep3Docs(bid.step3);
    for (const doc of step3Docs) {
      const docOwnerId = doc?.ownerId || doc?.assigneeId;
      if (!doc || !docOwnerId) {
        continue;
      }
      const docStatus = doc.status || doc.reviewStatus || 'missing';
      const done = docStatus === 'approved';
      const hasFiles = Array.isArray(doc.files) && doc.files.length > 0;
      const dueDate = doc.targetDueAt || bid.step3.submissionDeadline || null;
      tasks.push({
        id: `${bid.id}-s3-${doc.id}`,
        userId: docOwnerId,
        projectId,
        projectName,
        phase: 'PRE_PROJECT',
        stepLabel: 'Tiền DA · B3 Đấu thầu',
        title: `${doc.name} (${bid.code})`,
        progressPercent: done ? 100 : (hasFiles ? 60 : 0),
        status: docStatus,
        dueDate,
        isCompleted: done,
        isOverdue: !done && isDatePast(dueDate, nowMs)
      });
    }

    const step4Started = Boolean(
      bid.step4 &&
      (bid.step4.signStatus === 'da_ky' ||
        bid.step4.status === 'signed' ||
        bid.step4.status === 'in_progress' ||
        bid.step4.signerId ||
        isBidStep3Done(bid.step3))
    );
    if (step4Started) {
      const assigneeId = bid.step4.signerId || bid.createdBy || bid.ownerId;
      if (assigneeId) {
        const done = isBidStep4Done(bid.step4);
        tasks.push({
          id: `${bid.id}-s4`,
          userId: assigneeId,
          projectId,
          projectName,
          phase: 'PRE_PROJECT',
          stepLabel: 'Tiền DA · B4 Ký HĐ',
          title: `Ký hợp đồng (${bid.code})`,
          progressPercent: done ? 100 : 50,
          status: bid.step4.signStatus || bid.step4.status || 'cho_ky',
          dueDate: bid.step4.expectedSignDate || null,
          isCompleted: done,
          isOverdue: !done && isDatePast(bid.step4.expectedSignDate, nowMs)
        });
      }
    }
  }

  for (const pTask of projectTasks || []) {
    if (!pTask || !pTask.assigneeId) {
      continue;
    }
    const isPrePhase = pTask.phase === 'PRE_PROJECT' || String(pTask.stepCode || '').startsWith('DT_');
    if (!isPrePhase) {
      continue;
    }
    const linkedBid = pTask.bidPackageId ? bidMap.get(pTask.bidPackageId) : null;
    const directProject = pTask.projectId ? projectMap.get(pTask.projectId) : null;
    const bidProject = linkedBid?.linkedProjectId ? projectMap.get(linkedBid.linkedProjectId) : null;
    const resolvedProject = directProject || bidProject;
    if (!linkedBid && !resolvedProject) {
      continue;
    }

    const done = pTask.status === PROJECT_TASK_STATUSES.COMPLETED;
    const progressPercent = done ? 100 : (pTask.status === PROJECT_TASK_STATUSES.IN_PROGRESS ? 50 : 0);
    tasks.push({
      id: `pre-ptask-${pTask.id}`,
      userId: pTask.assigneeId,
      bidPackageId: pTask.bidPackageId || null,
      projectId: resolvedProject ? resolvedProject.id : linkedBid.id,
      projectName: resolvedProject
        ? resolvedProject.name
        : (linkedBid.displayName || linkedBid.baseName || linkedBid.code),
      phase: 'PRE_PROJECT',
      stepLabel: `Kế hoạch ĐT · ${PROJECT_TASK_STEP_LABELS[pTask.stepCode] || pTask.stepCode}`,
      title: pTask.title,
      progressPercent,
      status: pTask.status,
      dueDate: pTask.dueDate || null,
      isCompleted: done,
      isOverdue: !done && isDatePast(pTask.dueDate, nowMs)
    });
  }

  return tasks;
}

function extractExecutionTasks(projects, procurements, deliveries, constructions, acceptances, nowMs, projectTasks = []) {
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const tasks = [];

  for (const batch of procurements) {
    if (!batch || !batch.assigneeId || !projectMap.has(batch.projectId)) {
      continue;
    }
    const project = projectMap.get(batch.projectId);
    const done = batch.status === PROCUREMENT_STATUSES.RECEIVED;
    const progressPercent = done ? 100 : (batch.status === PROCUREMENT_STATUSES.IN_TRANSIT ? 60 : 25);
    tasks.push({
      id: `exec-proc-${batch.id}`,
      userId: batch.assigneeId,
      projectId: project.id,
      projectName: project.name,
      phase: 'EXECUTION',
      stepLabel: 'Triển khai · B1 Nhập mua',
      title: batch.batchName ? `${batch.code} · ${batch.batchName}` : `Nhập mua ${batch.code}`,
      progressPercent,
      status: batch.status,
      dueDate: batch.supplierPromisedAt || null,
      isCompleted: done,
      isOverdue: !done && isDatePast(batch.supplierPromisedAt, nowMs)
    });
  }

  for (const delivery of deliveries) {
    if (!delivery || !delivery.assigneeId || !projectMap.has(delivery.projectId)) {
      continue;
    }
    const project = projectMap.get(delivery.projectId);
    const done = delivery.status === DELIVERY_STATUSES.DELIVERED;
    const progressPercent = done ? 100 : (delivery.status === DELIVERY_STATUSES.IN_DELIVERY ? 60 : 20);
    tasks.push({
      id: `exec-del-${delivery.id}`,
      userId: delivery.assigneeId,
      projectId: project.id,
      projectName: project.name,
      phase: 'EXECUTION',
      stepLabel: 'Triển khai · B2 Giao nhận',
      title: delivery.batchName ? `${delivery.code} · ${delivery.batchName}` : `Giao nhận ${delivery.code}`,
      progressPercent,
      status: delivery.status,
      dueDate: delivery.plannedDeliveryAt || null,
      isCompleted: done,
      isOverdue: !done && isDatePast(delivery.plannedDeliveryAt, nowMs)
    });
  }

  for (const task of constructions) {
    if (!task || !task.assigneeId || !projectMap.has(task.projectId)) {
      continue;
    }
    const project = projectMap.get(task.projectId);
    const done = task.constructionStatus === CONSTRUCTION_STATUSES.DA_XONG && Boolean(task.handoverConfirmed);
    const progressPercent = done
      ? 100
      : (task.constructionStatus === CONSTRUCTION_STATUSES.DANG_NHAN_LAM ? 50 : 0);
    tasks.push({
      id: `exec-con-${task.id}`,
      userId: task.assigneeId,
      projectId: project.id,
      projectName: project.name,
      phase: 'EXECUTION',
      stepLabel: 'Triển khai · B4 Thi công',
      title: task.workTitle ? `${task.code} · ${task.workTitle}` : `Thi công ${task.code}`,
      progressPercent,
      status: task.constructionStatus,
      dueDate: task.promisedHandoverAt || null,
      isCompleted: done,
      isOverdue: !done && isDatePast(task.promisedHandoverAt, nowMs)
    });
  }

  for (const dossier of acceptances) {
    if (!dossier || !dossier.assigneeId || !projectMap.has(dossier.projectId)) {
      continue;
    }
    const project = projectMap.get(dossier.projectId);
    const docs = Array.isArray(dossier.documents) ? dossier.documents : [];
    const requiredDocs = docs.filter((d) => d && d.isRequired);
    const approvedDocs = requiredDocs.filter((d) => d.approvalStatus === ACCEPTANCE_APPROVAL_STATUSES.DA_DUOC_DUYET).length;
    const done = dossier.acceptanceStatus === ACCEPTANCE_OVERALL_STATUSES.COMPLETED;
    const progressPercent = done
      ? 100
      : (requiredDocs.length > 0 ? Math.round((approvedDocs / requiredDocs.length) * 90) : 0);

    tasks.push({
      id: `exec-acc-${dossier.id}`,
      userId: dossier.assigneeId,
      projectId: project.id,
      projectName: project.name,
      phase: 'EXECUTION',
      stepLabel: 'Triển khai · B5 Nghiệm thu',
      title: `Bàn giao nghiệm thu ${project.code}`,
      progressPercent,
      status: dossier.acceptanceStatus,
      dueDate: project.dueDate || null,
      isCompleted: done,
      isOverdue: !done && isDatePast(project.dueDate, nowMs)
    });
  }

  for (const pTask of projectTasks) {
    if (!pTask || !pTask.assigneeId || !projectMap.has(pTask.projectId)) {
      continue;
    }
    if (pTask.phase === 'PRE_PROJECT' || String(pTask.stepCode || '').startsWith('DT_')) {
      continue;
    }
    const project = projectMap.get(pTask.projectId);
    const done = pTask.status === PROJECT_TASK_STATUSES.COMPLETED;
    const progressPercent = done ? 100 : (pTask.status === PROJECT_TASK_STATUSES.IN_PROGRESS ? 50 : 0);
    tasks.push({
      id: `exec-ptask-${pTask.id}`,
      userId: pTask.assigneeId,
      projectId: project.id,
      projectName: project.name,
      phase: 'EXECUTION',
      stepLabel: `Kế hoạch · ${PROJECT_TASK_STEP_LABELS[pTask.stepCode] || pTask.stepCode}`,
      title: pTask.title,
      progressPercent,
      status: pTask.status,
      dueDate: pTask.dueDate || null,
      isCompleted: done,
      isOverdue: !done && isDatePast(pTask.dueDate, nowMs)
    });
  }

  return tasks;
}

function buildWorkloadPie(tasks, userMap, activeOnly = false) {
  const filtered = activeOnly ? tasks.filter((t) => !t.isCompleted) : tasks;
  const counts = new Map();

  for (const task of filtered) {
    counts.set(task.userId, (counts.get(task.userId) || 0) + 1);
  }

  const totalTasks = filtered.length;
  if (totalTasks === 0) {
    return [];
  }

  return Array.from(counts.entries())
    .filter(([, count]) => count > 0)
    .map(([userId, taskCount]) => {
      const user = userMap.get(userId);
      const sharePercent = safePercent(taskCount, totalTasks, 1);
      return {
        userId,
        fullName: user ? user.fullName : userId,
        taskCount,
        sharePercent,
        overloaded: sharePercent > OVERLOAD_THRESHOLD_PERCENT
      };
    })
    .sort((a, b) => b.taskCount - a.taskCount);
}

function buildPersonnelProgress(tasks, userMap) {
  const grouped = new Map();

  for (const task of tasks) {
    if (!grouped.has(task.userId)) {
      grouped.set(task.userId, []);
    }
    grouped.get(task.userId).push(task);
  }

  return Array.from(grouped.entries())
    .map(([userId, userTasks]) => {
      const user = userMap.get(userId);
      const totalTasks = userTasks.length;
      const completedTasks = userTasks.filter((t) => t.isCompleted).length;
      const overdueCount = userTasks.filter((t) => t.isOverdue).length;
      return {
        userId,
        fullName: user ? user.fullName : userId,
        totalTasks,
        completedTasks,
        completionPercent: safePercent(completedTasks, totalTasks),
        overdueCount,
        tasks: userTasks.map(({ isCompleted: _ignored, ...drilldown }) => drilldown)
      };
    })
    .sort((a, b) => b.totalTasks - a.totalTasks || b.completionPercent - a.completionPercent);
}

function buildTwoPhaseProgress(bidPackages, allocations, procurements, deliveries, constructions, acceptances) {
  const bidCount = bidPackages.length;
  const b1Done = bidPackages.filter((b) => isBidStep1Done(b?.step1)).length;
  const b2Done = bidPackages.filter((b) => isBidStep2Done(b?.step2)).length;
  const b3Done = bidPackages.filter((b) => isBidStep3Done(b?.step3)).length;
  const b4Done = bidPackages.filter((b) => isBidStep4Done(b?.step4)).length;

  const preSteps = [
    { stepCode: 'B1_BAO_GIA', label: 'B1 Báo giá', completed: b1Done, pending: Math.max(0, bidCount - b1Done) },
    { stepCode: 'B2_DU_TOAN', label: 'B2 Lập dự toán', completed: b2Done, pending: Math.max(0, bidCount - b2Done) },
    { stepCode: 'B3_DAU_THAU', label: 'B3 Đấu thầu', completed: b3Done, pending: Math.max(0, bidCount - b3Done) },
    { stepCode: 'B4_HOP_DONG', label: 'B4 Ký hợp đồng', completed: b4Done, pending: Math.max(0, bidCount - b4Done) }
  ];
  const preCompleted = preSteps.reduce((sum, s) => sum + s.completed, 0);
  const prePending = preSteps.reduce((sum, s) => sum + s.pending, 0);
  const preTotal = preCompleted + prePending;

  const procDone = procurements.filter((p) => p && p.status === PROCUREMENT_STATUSES.RECEIVED).length;
  const delDone = deliveries.filter((d) => d && d.status === DELIVERY_STATUSES.DELIVERED).length;
  const batchGate = evaluateBatchClassificationGate(procurements, deliveries, constructions);
  const useBatchMode = batchGate.summary.totalBatches > 0 && allocations.length === 0;
  const routedCount = useBatchMode
    ? batchGate.summary.deliveredBatches
    : allocations.filter(
        (a) =>
          a &&
          a.fulfillmentStatus !== FULFILLMENT_STATUSES.PENDING_PURCHASE &&
          a.fulfillmentStatus !== FULFILLMENT_STATUSES.PURCHASED
      ).length;
  const totalForB3 = useBatchMode ? batchGate.summary.totalBatches : allocations.length;
  const conDone = constructions.filter(
    (c) => c && c.constructionStatus === CONSTRUCTION_STATUSES.DA_XONG && c.handoverConfirmed
  ).length;

  const requiredAccDocs = acceptances.flatMap((acc) =>
    (acc?.documents || []).filter((doc) => doc && doc.isRequired)
  );
  const accDocsDone = requiredAccDocs.filter(
    (doc) => doc.approvalStatus === ACCEPTANCE_APPROVAL_STATUSES.DA_DUOC_DUYET
  ).length;

  const execSteps = [
    { stepCode: 'B1_NHAP_MUA', label: 'B1 Nhập mua', completed: procDone, pending: Math.max(0, procurements.length - procDone) },
    { stepCode: 'B2_GIAO_NHAN', label: 'B2 Giao nhận', completed: delDone, pending: Math.max(0, deliveries.length - delDone) },
    { stepCode: 'B3_PHAN_LOAI_LD', label: 'B3 Phân loại LĐ', completed: routedCount, pending: Math.max(0, totalForB3 - routedCount) },
    { stepCode: 'B4_THI_CONG', label: 'B4 Thi công (Có LĐ)', completed: conDone, pending: Math.max(0, constructions.length - conDone) },
    { stepCode: 'B5_NGHIEM_THU', label: 'B5 Nghiệm thu', completed: accDocsDone, pending: Math.max(0, requiredAccDocs.length - accDocsDone) }
  ];
  const execCompleted = execSteps.reduce((sum, s) => sum + s.completed, 0);
  const execPending = execSteps.reduce((sum, s) => sum + s.pending, 0);
  const execTotal = execCompleted + execPending;

  return {
    preProject: {
      hasLinkedBid: bidCount > 0,
      total: preTotal,
      completed: preCompleted,
      pending: prePending,
      completionPercent: safePercent(preCompleted, preTotal),
      byStep: preSteps
    },
    execution: {
      total: execTotal,
      completed: execCompleted,
      pending: execPending,
      completionPercent: safePercent(execCompleted, execTotal),
      byStep: execSteps
    }
  };
}

function buildExternalCostAnalytics(projects, deliveries, constructions) {
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const perProjectMap = new Map(
    projects.map((project) => [
      project.id,
      {
        projectId: project.id,
        projectName: project.name,
        shippingTotal: 0,
        deliveryExtraTotal: 0,
        constructionLaborTotal: 0,
        constructionAllowanceTotal: 0,
        grandTotal: 0,
        budgetAmount: Number(project.externalCostBudget) || 0,
        projectValueTotal: Number(project.totalBudget) || 0,
        costRatioPercent: 0,
        isOverBudget: false
      }
    ])
  );

  const extraItems = [];

  for (const delivery of deliveries) {
    if (!delivery || !perProjectMap.has(delivery.projectId)) {
      continue;
    }
    const bucket = perProjectMap.get(delivery.projectId);
    const project = projectMap.get(delivery.projectId);
    bucket.shippingTotal += Number(delivery.shippingCost) || 0;

    for (const extra of delivery.extraCosts || []) {
      const amount = Number(extra.amount) || 0;
      bucket.deliveryExtraTotal += amount;
      if (amount > 0) {
        extraItems.push({
          id: extra.id || `del-extra-${delivery.id}-${extra.name}`,
          projectId: delivery.projectId,
          projectName: project.name,
          stepLabel: `B2 Giao nhận (${delivery.code})`,
          name: extra.name,
          amount,
          note: extra.note || ''
        });
      }
    }
  }

  for (const task of constructions) {
    if (!task || !perProjectMap.has(task.projectId)) {
      continue;
    }
    const bucket = perProjectMap.get(task.projectId);
    const project = projectMap.get(task.projectId);
    bucket.constructionLaborTotal += Number(task.laborCost) || 0;

    for (const extra of task.allowanceExtraCosts || []) {
      const amount = Number(extra.amount) || 0;
      bucket.constructionAllowanceTotal += amount;
      if (amount > 0) {
        extraItems.push({
          id: extra.id || `con-extra-${task.id}-${extra.name}`,
          projectId: task.projectId,
          projectName: project.name,
          stepLabel: `B4 Thi công (${task.code})`,
          name: extra.name,
          amount,
          note: extra.note || ''
        });
      }
    }
  }

  const byProject = Array.from(perProjectMap.values())
    .map((bucket) => {
      const grandTotal =
        bucket.shippingTotal +
        bucket.deliveryExtraTotal +
        bucket.constructionLaborTotal +
        bucket.constructionAllowanceTotal;
      const costRatioPercent = safePercent(grandTotal, bucket.projectValueTotal, 2);
      const isOverBudget =
        (bucket.budgetAmount > 0 && grandTotal > bucket.budgetAmount) ||
        costRatioPercent > DEFAULT_EXTERNAL_COST_ALERT_RATIO_PERCENT;
      return { ...bucket, grandTotal, costRatioPercent, isOverBudget };
    })
    .sort((a, b) => b.grandTotal - a.grandTotal);

  const shippingTotal = byProject.reduce((sum, b) => sum + b.shippingTotal, 0);
  const deliveryExtraTotal = byProject.reduce((sum, b) => sum + b.deliveryExtraTotal, 0);
  const constructionLaborTotal = byProject.reduce((sum, b) => sum + b.constructionLaborTotal, 0);
  const constructionAllowanceTotal = byProject.reduce((sum, b) => sum + b.constructionAllowanceTotal, 0);
  const grandTotal = shippingTotal + deliveryExtraTotal + constructionLaborTotal + constructionAllowanceTotal;
  const budgetAmount = byProject.reduce((sum, b) => sum + b.budgetAmount, 0);
  const projectValueTotal = byProject.reduce((sum, b) => sum + b.projectValueTotal, 0);
  const costRatioPercent = safePercent(grandTotal, projectValueTotal, 2);
  const isOverBudget =
    (budgetAmount > 0 && grandTotal > budgetAmount) ||
    costRatioPercent > DEFAULT_EXTERNAL_COST_ALERT_RATIO_PERCENT;

  const topExtraItems = extraItems
    .sort((a, b) => b.amount - a.amount)
    .slice(0, TOP_EXTRA_ITEMS_LIMIT);

  return {
    shippingTotal,
    deliveryExtraTotal,
    constructionLaborTotal,
    constructionAllowanceTotal,
    grandTotal,
    budgetAmount,
    projectValueTotal,
    costRatioPercent,
    isOverBudget,
    topExtraItems,
    byProject
  };
}

function buildGoodsFunnel(allocations, procurements, deliveries, constructions = []) {
  const batchGate = evaluateBatchClassificationGate(procurements, deliveries, constructions);
  const purchasedBatches = procurements.filter((b) => b && b.status === PROCUREMENT_STATUSES.RECEIVED).length;

  const purchasedByAlloc = new Map();
  for (const batch of procurements) {
    if (!batch || batch.status !== PROCUREMENT_STATUSES.RECEIVED) {
      continue;
    }
    for (const item of batch.items || []) {
      purchasedByAlloc.set(item.allocationId, (purchasedByAlloc.get(item.allocationId) || 0) + (item.qty || 0));
    }
  }

  let siteReceivedQty = 0;
  let offsiteStoredQty = 0;
  for (const delivery of deliveries) {
    if (!delivery || delivery.status !== DELIVERY_STATUSES.DELIVERED) {
      continue;
    }
    for (const item of delivery.items || []) {
      siteReceivedQty += Number(item.siteReceivedQty) || 0;
      offsiteStoredQty += Number(item.offsiteStoredQty) || 0;
    }
  }

  let totalQty = 0;
  let purchasedQty = 0;
  let nonInstallTotalQty = 0;
  let nonInstallCompletedQty = 0;
  let installTotalQty = 0;
  let installWaitingQty = 0;
  let installInProgressQty = 0;
  let installDoneQty = 0;
  let installFailedQty = 0;

  for (const alloc of allocations) {
    if (!alloc) {
      continue;
    }
    const qty = Number(alloc.totalQty) || 0;
    totalQty += qty;
    purchasedQty += Math.min(qty, purchasedByAlloc.get(alloc.id) || 0);

    if (alloc.requiresInstallation === false) {
      nonInstallTotalQty += qty;
      if (
        alloc.fulfillmentStatus === FULFILLMENT_STATUSES.COMPLETED ||
        alloc.fulfillmentStatus === FULFILLMENT_STATUSES.ACCEPTED
      ) {
        nonInstallCompletedQty += qty;
      }
      continue;
    }

    installTotalQty += qty;
    if (alloc.fulfillmentStatus === FULFILLMENT_STATUSES.WAITING_INSTALLATION) {
      installWaitingQty += qty;
    } else if (alloc.fulfillmentStatus === FULFILLMENT_STATUSES.INSTALLING) {
      installInProgressQty += qty;
    } else if (
      alloc.fulfillmentStatus === FULFILLMENT_STATUSES.COMPLETED ||
      alloc.fulfillmentStatus === FULFILLMENT_STATUSES.ACCEPTED
    ) {
      installDoneQty += qty;
    } else if (alloc.fulfillmentStatus === FULFILLMENT_STATUSES.INSTALLATION_FAILED) {
      installFailedQty += qty;
    }
  }

  return {
    unitMode: 'BATCH',
    totalBatches: batchGate.summary.totalBatches,
    purchasedBatches,
    deliveredBatches: batchGate.summary.deliveredBatches,
    offsiteStoredBatches: batchGate.summary.offsiteStoredBatches,
    nonInstallTotalBatches: batchGate.summary.nonInstallTotalBatches,
    nonInstallDoneBatches: batchGate.summary.nonInstallDoneBatches,
    installTotalBatches: batchGate.summary.installTotalBatches,
    installWaitingBatches: batchGate.summary.installWaitingBatches,
    installInProgressBatches: batchGate.summary.installInProgressBatches,
    installDoneBatches: batchGate.summary.installDoneBatches,
    installFailedBatches: batchGate.summary.installFailedBatches,
    totalQty,
    purchasedQty,
    siteReceivedQty,
    offsiteStoredQty,
    nonInstallTotalQty,
    nonInstallCompletedQty,
    installTotalQty,
    installWaitingQty,
    installInProgressQty,
    installDoneQty,
    installFailedQty
  };
}

function buildRiskAlerts(projects, procurements, deliveries, constructions, acceptances, nowMs) {
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const alerts = [];

  for (const batch of procurements) {
    if (!batch || !projectMap.has(batch.projectId)) {
      continue;
    }
    if (batch.status !== PROCUREMENT_STATUSES.RECEIVED && isDatePast(batch.supplierPromisedAt, nowMs)) {
      alerts.push({
        id: `risk-b1-late-${batch.id}`,
        severity: 'high',
        stepCode: 'B1',
        projectId: batch.projectId,
        projectName: projectMap.get(batch.projectId).name,
        title: `NCC trễ hạn giao đợt ${batch.code}`,
        detail: `Hẹn giao ${batch.supplierPromisedAt}, hiện vẫn ở trạng thái ${batch.status}.`
      });
    }
  }

  for (const delivery of deliveries) {
    if (!delivery || !projectMap.has(delivery.projectId)) {
      continue;
    }
    const offsitePercent = Number(delivery.offsiteStoredPercent) || 0;
    const offsiteSum = (delivery.items || []).reduce((sum, item) => sum + (Number(item.offsiteStoredQty) || 0), 0);
    if (offsitePercent > 0 || offsiteSum > 0) {
      const offsiteLabel = offsitePercent > 0
        ? `${offsitePercent}% lô ${delivery.batchName || delivery.code}`
        : `${offsiteSum} đơn vị (${delivery.code})`;
      alerts.push({
        id: `risk-b2-offsite-${delivery.id}`,
        severity: 'medium',
        stepCode: 'B2',
        projectId: delivery.projectId,
        projectName: projectMap.get(delivery.projectId).name,
        title: `Phát sinh gửi kho tạm ${offsiteLabel}`,
        detail: delivery.offsiteWarehouseNote || delivery.incidentNote || 'Điểm nhận không đủ diện tích chứa, cần điều chuyển bổ sung.'
      });
    }
    if (delivery.status !== DELIVERY_STATUSES.SCHEDULED && (!delivery.handoverReceiptFiles || delivery.handoverReceiptFiles.length === 0)) {
      alerts.push({
        id: `risk-b2-receipt-${delivery.id}`,
        severity: 'medium',
        stepCode: 'B2',
        projectId: delivery.projectId,
        projectName: projectMap.get(delivery.projectId).name,
        title: `Thiếu Biên bản giao nhận (${delivery.code})`,
        detail: 'Cần tải lên Biên bản giao nhận có xác nhận 2 bên để hoàn tất Bước 2.'
      });
    }
  }

  for (const task of constructions) {
    if (!task || !projectMap.has(task.projectId)) {
      continue;
    }
    const projectName = projectMap.get(task.projectId).name;
    if (task.constructionStatus === CONSTRUCTION_STATUSES.KHONG_LAM_DUOC) {
      alerts.push({
        id: `risk-b4-failed-${task.id}`,
        severity: 'high',
        stepCode: 'B4',
        projectId: task.projectId,
        projectName,
        title: `Thi công ${task.code} báo "Không làm được"`,
        detail: task.issueReason || 'Cần Leader điều phối đội thợ thay thế ngay.'
      });
    } else if (task.constructionStatus !== CONSTRUCTION_STATUSES.DA_XONG && isDatePast(task.promisedHandoverAt, nowMs)) {
      alerts.push({
        id: `risk-b4-late-${task.id}`,
        severity: 'high',
        stepCode: 'B4',
        projectId: task.projectId,
        projectName,
        title: `Thi công ${task.code} trễ hạn thợ cam kết`,
        detail: `Hạn cam kết ${task.promisedHandoverAt}, hiện chưa nghiệm thu xong.`
      });
    }
    if (task.usesExternalWorkers && (!task.paymentCommitmentFiles || task.paymentCommitmentFiles.length === 0)) {
      alerts.push({
        id: `risk-b4-nctm-${task.id}`,
        severity: 'high',
        stepCode: 'B4',
        projectId: task.projectId,
        projectName,
        title: `Thiếu Cam kết thanh toán NCTM (${task.code})`,
        detail: 'Phiếu có dùng Nhân công thuê ngoài nhưng chưa tải văn bản cam kết thanh toán.'
      });
    }
  }

  for (const dossier of acceptances) {
    if (!dossier || !projectMap.has(dossier.projectId)) {
      continue;
    }
    const unapproved = (dossier.documents || []).filter(
      (doc) => doc && doc.isRequired && doc.approvalStatus !== ACCEPTANCE_APPROVAL_STATUSES.DA_DUOC_DUYET
    );
    if (unapproved.length > 0) {
      alerts.push({
        id: `risk-b5-docs-${dossier.id}`,
        severity: 'medium',
        stepCode: 'B5',
        projectId: dossier.projectId,
        projectName: projectMap.get(dossier.projectId).name,
        title: `Còn ${unapproved.length} hồ sơ BGNThu chưa được duyệt`,
        detail: unapproved.map((d) => d.name).join(', ')
      });
    }
  }

  return alerts.sort((a, b) => (a.severity === 'high' ? 0 : 1) - (b.severity === 'high' ? 0 : 1));
}

function buildExceptionItems(allocations, products, deliveries) {
  const productMap = new Map((products || []).map((p) => [p.id, p]));
  const offsiteByAlloc = new Map();

  for (const delivery of deliveries || []) {
    if (!delivery) continue;
    for (const item of delivery.items || []) {
      const offQty = Number(item.offsiteStoredQty) || 0;
      if (offQty <= 0) continue;
      const prev = offsiteByAlloc.get(item.allocationId) || { qty: 0, note: '' };
      offsiteByAlloc.set(item.allocationId, {
        qty: prev.qty + offQty,
        note: prev.note || item.offsiteWarehouseNote || delivery.offsiteWarehouseNote || delivery.incidentNote || ''
      });
    }
  }

  const exceptions = [];
  for (const alloc of allocations || []) {
    if (!alloc) continue;
    const prod = productMap.get(alloc.productId);
    const totalQty = Number(alloc.totalQty) || 0;
    const receivedQty = Number(alloc.receivedQty) || 0;
    const offsiteInfo = offsiteByAlloc.get(alloc.id) || { qty: 0, note: '' };
    const isFailed = alloc.fulfillmentStatus === FULFILLMENT_STATUSES.INSTALLATION_FAILED;
    const isDone =
      alloc.fulfillmentStatus === FULFILLMENT_STATUSES.COMPLETED ||
      alloc.fulfillmentStatus === FULFILLMENT_STATUSES.ACCEPTED;

    let issueType = null;
    let issueLabel = '';
    let priority = 3;

    if (isFailed) {
      issueType = 'INSTALL_FAILED';
      issueLabel = 'Vướng mắc lắp đặt (B4)';
      priority = 0;
    } else if (offsiteInfo.qty > 0) {
      issueType = 'OFFSITE_WAREHOUSE';
      issueLabel = `Đang gửi kho tạm ${offsiteInfo.qty}/${totalQty}`;
      priority = 1;
    } else if (!isDone && receivedQty < totalQty) {
      issueType = 'SHORT_DELIVERY';
      issueLabel = `Chưa giao đủ (${receivedQty}/${totalQty})`;
      priority = 2;
    }

    if (!issueType) continue;

    exceptions.push({
      allocationId: alloc.id,
      productId: alloc.productId,
      productName: prod ? prod.name : alloc.productId,
      sku: prod ? (prod.sku || '') : '',
      unit: prod ? (prod.unit || '') : '',
      requiresInstallation: alloc.requiresInstallation !== false,
      totalQty,
      receivedQty,
      offsiteStoredQty: offsiteInfo.qty,
      offsiteWarehouseNote: offsiteInfo.note,
      fulfillmentStatus: alloc.fulfillmentStatus || FULFILLMENT_STATUSES.PENDING_PURCHASE,
      issueType,
      issueLabel,
      priority
    });
  }

  return exceptions
    .sort((a, b) => a.priority - b.priority || b.offsiteStoredQty - a.offsiteStoredQty || (b.totalQty - b.receivedQty) - (a.totalQty - a.receivedQty))
    .map(({ priority: _p, ...item }) => item);
}

/**
 * Build comprehensive overview analytics for a single project (SPEC-003 F7 + SPEC-006 F4).
 * @param {Record<string, any>} state
 * @param {string} projectId
 * @param {{ now?: string, activeOnly?: boolean }} options
 * @returns {Record<string, any>}
 */
export function buildProjectOverviewReport(state, projectId, options = {}) {
  const data = requireObject(state, 'trạng thái hệ thống');
  const targetId = requireNonEmptyString(projectId, 'Mã dự án');
  const projects = Array.isArray(data.projects) ? data.projects : [];
  const project = projects.find((item) => item && item.id === targetId);
  if (!project) {
    throw new DomainError(ERROR_CODES.ENTITY_NOT_FOUND, 404, `Không tìm thấy dự án "${targetId}".`);
  }

  const nowIso = options.now || new Date().toISOString();
  const nowMs = Date.parse(nowIso);
  if (Number.isNaN(nowMs)) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, 'Thời điểm phân tích không hợp lệ.');
  }

  const users = Array.isArray(data.users) ? data.users : [];
  const userMap = new Map(users.map((u) => [u.id, u]));
  const projectMap = new Map([[project.id, project]]);

  const allBids = Array.isArray(data.bidPackages) ? data.bidPackages : [];
  const linkedBids = allBids.filter(
    (bid) =>
      bid &&
      ((project.sourceBidPackageId && bid.id === project.sourceBidPackageId) ||
        bid.linkedProjectId === project.id)
  );

  const allocations = (data.allocations || []).filter((a) => a && a.projectId === targetId);
  const procurements = (data.procurements || []).filter((p) => p && p.projectId === targetId);
  const deliveries = (data.deliveries || []).filter((d) => d && d.projectId === targetId);
  const constructions = (data.constructions || []).filter((c) => c && c.projectId === targetId);
  const acceptances = (data.acceptances || []).filter((acc) => acc && acc.projectId === targetId);
  const projectTasks = (data.projectTasks || []).filter(
    (t) =>
      t &&
      (t.projectId === targetId || (project.sourceBidPackageId && t.bidPackageId === project.sourceBidPackageId))
  );

  const preTasks = extractPreProjectTasks(linkedBids, projectMap, nowMs, projectTasks);
  const execTasks = extractExecutionTasks([project], procurements, deliveries, constructions, acceptances, nowMs, projectTasks);
  const combinedTasks = [...preTasks, ...execTasks];

  return {
    projectId: project.id,
    projectCode: project.code,
    projectName: project.name,
    generatedAt: nowIso,
    workloadPie: buildWorkloadPie(combinedTasks, userMap, Boolean(options.activeOnly)),
    workloadPieActive: buildWorkloadPie(combinedTasks, userMap, true),
    personnelProgress: buildPersonnelProgress(combinedTasks, userMap),
    twoPhaseProgress: buildTwoPhaseProgress(
      linkedBids,
      allocations,
      procurements,
      deliveries,
      constructions,
      acceptances
    ),
    externalCosts: buildExternalCostAnalytics([project], deliveries, constructions),
    goodsFunnel: buildGoodsFunnel(allocations, procurements, deliveries, constructions),
    riskAlerts: buildRiskAlerts([project], procurements, deliveries, constructions, acceptances, nowMs),
    exceptionItems: buildExceptionItems(allocations, data.products || [], deliveries)
  };
}

/**
 * Build company-wide portfolio analytics across all projects and bids (SPEC-003 F8).
 * @param {Record<string, any>} state
 * @param {{ period?: 'all' | 'month' | 'quarter' | 'year', status?: string, now?: string, activeOnly?: boolean }} filters
 * @returns {Record<string, any>}
 */
export function buildPortfolioReport(state, filters = {}) {
  const data = requireObject(state, 'trạng thái hệ thống');
  const period = filters.period || 'all';
  if (!VALID_PERIOD_FILTERS.includes(period)) {
    throw new DomainError(ERROR_CODES.INVALID_ENUM_VALUE, 400, `Bộ lọc kỳ báo cáo "${period}" không hợp lệ.`);
  }

  const nowIso = filters.now || new Date().toISOString();
  const nowMs = Date.parse(nowIso);
  if (Number.isNaN(nowMs)) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, 'Thời điểm phân tích không hợp lệ.');
  }
  const nowDate = new Date(nowMs);
  const statusFilter = filters.status || 'all';

  const users = Array.isArray(data.users) ? data.users : [];
  const userMap = new Map(users.map((u) => [u.id, u]));

  const allProjects = Array.isArray(data.projects) ? data.projects : [];
  const scopedProjects = allProjects.filter((project) => {
    if (!project) {
      return false;
    }
    if (statusFilter !== 'all' && project.status !== statusFilter) {
      return false;
    }
    return matchesPeriod(project.startDate || project.dueDate, period, nowDate);
  });

  const projectMap = new Map(scopedProjects.map((p) => [p.id, p]));
  const projectIds = new Set(scopedProjects.map((p) => p.id));

  const allBids = Array.isArray(data.bidPackages) ? data.bidPackages : [];
  const scopedBids = allBids.filter((bid) => bid && matchesPeriod(bid.createdAt, period, nowDate));
  const bidIds = new Set(scopedBids.map((b) => b.id));

  const scopedAllocations = (data.allocations || []).filter((a) => a && projectIds.has(a.projectId));
  const scopedProcurements = (data.procurements || []).filter((p) => p && projectIds.has(p.projectId));
  const scopedDeliveries = (data.deliveries || []).filter((d) => d && projectIds.has(d.projectId));
  const scopedConstructions = (data.constructions || []).filter((c) => c && projectIds.has(c.projectId));
  const scopedAcceptances = (data.acceptances || []).filter((acc) => acc && projectIds.has(acc.projectId));
  const scopedProjectTasks = (data.projectTasks || []).filter(
    (t) => t && (projectIds.has(t.projectId) || bidIds.has(t.bidPackageId))
  );

  const preTasks = extractPreProjectTasks(scopedBids, projectMap, nowMs, scopedProjectTasks);
  const execTasks = extractExecutionTasks(
    scopedProjects,
    scopedProcurements,
    scopedDeliveries,
    scopedConstructions,
    scopedAcceptances,
    nowMs,
    scopedProjectTasks
  );
  const allTasks = [...preTasks, ...execTasks];

  const externalCosts = buildExternalCostAnalytics(scopedProjects, scopedDeliveries, scopedConstructions);
  const riskAlerts = buildRiskAlerts(
    scopedProjects,
    scopedProcurements,
    scopedDeliveries,
    scopedConstructions,
    scopedAcceptances,
    nowMs
  );

  const costByProjectId = new Map(externalCosts.byProject.map((item) => [item.projectId, item]));
  const projectHealthMatrix = scopedProjects.map((project) => {
    const pAllocs = scopedAllocations.filter((a) => a.projectId === project.id);
    const pProcs = scopedProcurements.filter((p) => p.projectId === project.id);
    const pDels = scopedDeliveries.filter((d) => d.projectId === project.id);
    const pCons = scopedConstructions.filter((c) => c.projectId === project.id);
    const pAccs = scopedAcceptances.filter((acc) => acc.projectId === project.id);
    const pPhase = buildTwoPhaseProgress([], pAllocs, pProcs, pDels, pCons, pAccs);
    const pRisks = riskAlerts.filter((r) => r.projectId === project.id);
    const pCost = costByProjectId.get(project.id);
    const leader = userMap.get(project.leaderId);

    return {
      projectId: project.id,
      code: project.code,
      name: project.name,
      leaderId: project.leaderId,
      leaderName: leader ? leader.fullName : project.leaderId,
      status: project.status || 'active',
      totalBudget: Number(project.totalBudget) || 0,
      executionPercent: pPhase.execution.completionPercent,
      riskCount: pRisks.length,
      highRiskCount: pRisks.filter((r) => r.severity === 'high').length,
      externalCostTotal: pCost ? pCost.grandTotal : 0,
      costRatioPercent: pCost ? pCost.costRatioPercent : 0,
      isOverBudget: pCost ? pCost.isOverBudget : false,
      acceptanceStatus: pAccs[0]?.acceptanceStatus || ACCEPTANCE_OVERALL_STATUSES.NOT_STARTED
    };
  });

  const totalBids = scopedBids.length;
  const wonBids = scopedBids.filter((b) => b.overallStatus === OVERALL_BID_STATUSES.WON_CONTRACT_SIGNED).length;
  const rejectedBids = scopedBids.filter(
    (b) =>
      b.overallStatus === OVERALL_BID_STATUSES.STEP1_REJECTED ||
      b.overallStatus === OVERALL_BID_STATUSES.STEP3_REJECTED
  ).length;
  const quotingCount = scopedBids.filter((b) => b.overallStatus === OVERALL_BID_STATUSES.STEP1_QUOTING).length;
  const estimatingCount = scopedBids.filter((b) => b.overallStatus === OVERALL_BID_STATUSES.STEP2_ESTIMATING).length;
  const biddingCount = scopedBids.filter(
    (b) =>
      b.overallStatus === OVERALL_BID_STATUSES.STEP3_BIDDING ||
      b.overallStatus === OVERALL_BID_STATUSES.STEP4_CONTRACTING
  ).length;

  const completedProjects = projectHealthMatrix.filter(
    (item) => item.acceptanceStatus === ACCEPTANCE_OVERALL_STATUSES.COMPLETED || item.status === 'completed'
  ).length;

  const businessFunnel = {
    totalBids,
    quotingCount,
    estimatingCount,
    biddingCount,
    wonBids,
    rejectedBids,
    winRatePercent: safePercent(wonBids, totalBids, 1),
    activeProjects: Math.max(0, scopedProjects.length - completedProjects),
    completedProjects,
    totalContractValue: scopedProjects.reduce((sum, p) => sum + (Number(p.totalBudget) || 0), 0),
    totalExternalCost: externalCosts.grandTotal
  };

  return {
    filters: { period, status: statusFilter },
    generatedAt: nowIso,
    workloadPie: buildWorkloadPie(allTasks, userMap, Boolean(filters.activeOnly)),
    workloadPieActive: buildWorkloadPie(allTasks, userMap, true),
    personnelProgress: buildPersonnelProgress(allTasks, userMap),
    twoPhaseProgress: buildTwoPhaseProgress(
      scopedBids,
      scopedAllocations,
      scopedProcurements,
      scopedDeliveries,
      scopedConstructions,
      scopedAcceptances
    ),
    externalCosts,
    goodsFunnel: buildGoodsFunnel(scopedAllocations, scopedProcurements, scopedDeliveries, scopedConstructions),
    riskAlerts,
    projectHealthMatrix,
    businessFunnel
  };
}

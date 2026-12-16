import seedData from '../data/seedData.json';
import { createUser, updateUser } from '../domain/users-roles.js';
import {
  createLocationNode,
  createPartner,
  updateLocationNode,
  updatePartner
} from '../domain/partners-locations.js';
import { createProduct, updateProduct } from '../domain/products.js';
import {
  createAllocation,
  createProject,
  updateAllocation,
  updateAllocationClassification
} from '../domain/allocations.js';
import {
  STEP_STATUSES,
  assertCanTransitionStepStatus,
  calculateStepProgress,
  validateStepDependencies
} from '../domain/workflow-dag.js';
import { assignStepDetails, assignTaskDetails } from '../domain/step-assignments-payment.js';
import { createBidPackage, updateBidPackage } from '../domain/bidding-packages.js';
import {
  addStep1File,
  addStep2File,
  updateStep1Quotation,
  updateStep2Estimation
} from '../domain/bidding-steps-1-2.js';
import {
  addCustomBidDocument,
  finalizeStep3Result,
  initializeStep3Bidding,
  removeBidDocumentFile,
  requestUnlockBidDocument,
  reviewBidDocument,
  unlockApprovedBidDocument,
  updateBidDocumentConfig,
  updateStep3Config,
  uploadBidDocumentFile
} from '../domain/bidding-step3-docs.js';
import {
  addStep4ContractFile,
  convertBidPackageToProject,
  updateStep4Contract
} from '../domain/bidding-step4-contract.js';
import {
  addProcurementDocument,
  createProcurementBatch,
  updateProcurementBatch
} from '../domain/fulfillment-procurement.js';
import {
  addDeliveryReceiptFile,
  applyDeliveryAndClassifyAllocations,
  createDeliveryBatch,
  updateDeliveryBatch
} from '../domain/fulfillment-delivery.js';
import {
  addConstructionCommitmentFile,
  createConstructionTask,
  updateConstructionTask
} from '../domain/fulfillment-construction.js';
import {
  addAcceptanceDocument,
  completeAcceptanceDossier,
  initializeAcceptanceDossier,
  updateAcceptanceDocumentStatus,
  updateAcceptanceDossierMeta,
  uploadAcceptanceFile
} from '../domain/fulfillment-acceptance.js';
import {
  buildPortfolioReport,
  buildProjectOverviewReport
} from '../domain/project-analytics.js';
import { applyProjectBomImport } from '../domain/project-bom-import.js';

const STORAGE_KEY = 'yb04_project_management_state_v3';

function cloneSeed() {
  return JSON.parse(JSON.stringify(seedData));
}

function normalizeState(raw) {
  const base = cloneSeed();
  if (!raw || typeof raw !== 'object') {
    return base;
  }
  return {
    meta: raw.meta || base.meta,
    users: Array.isArray(raw.users) ? raw.users : base.users,
    partners: Array.isArray(raw.partners) ? raw.partners : base.partners,
    products: Array.isArray(raw.products) ? raw.products : base.products,
    projects: Array.isArray(raw.projects) ? raw.projects : base.projects,
    locations: Array.isArray(raw.locations) ? raw.locations : base.locations,
    allocations: Array.isArray(raw.allocations) ? raw.allocations : base.allocations,
    steps: Array.isArray(raw.steps) ? raw.steps : base.steps,
    bidPackages: Array.isArray(raw.bidPackages) ? raw.bidPackages : (base.bidPackages || []),
    procurements: Array.isArray(raw.procurements) ? raw.procurements : (base.procurements || []),
    deliveries: Array.isArray(raw.deliveries) ? raw.deliveries : (base.deliveries || []),
    constructions: Array.isArray(raw.constructions) ? raw.constructions : (base.constructions || []),
    acceptances: Array.isArray(raw.acceptances) ? raw.acceptances : (base.acceptances || [])
  };
}

export function createDataStore() {
  let state;
  try {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_KEY) : null;
    state = saved ? normalizeState(JSON.parse(saved)) : cloneSeed();
  } catch {
    state = cloneSeed();
  }

  const persist = () => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // If localStorage quota is exceeded by large dataUrls, strip dataUrl while keeping blobKey in memory
      const stripped = JSON.stringify(state, (key, val) => (key === 'dataUrl' ? '' : val));
      try {
        window.localStorage.setItem(STORAGE_KEY, stripped);
      } catch {
        // Ignore storage errors in restricted environments
      }
    }
  };

  return {
    getState() {
      return state;
    },

    resetToSeed() {
      state = cloneSeed();
      persist();
      return state;
    },

    exportJson() {
      return JSON.stringify(state, null, 2);
    },

    importJson(jsonText) {
      const parsed = typeof jsonText === 'string' ? JSON.parse(jsonText) : jsonText;
      state = normalizeState(parsed);
      persist();
      return state;
    },

    addUser(input) {
      const created = createUser(input, state.users);
      state = { ...state, users: [...state.users, created] };
      persist();
      return created;
    },

    bulkAddUsers(rows = []) {
      let added = 0;
      let skipped = 0;
      for (const row of rows) {
        try {
          this.addUser(row);
          added += 1;
        } catch {
          skipped += 1;
        }
      }
      return { added, skipped };
    },

    editUser(userId, patch) {
      const updated = updateUser(userId, patch, state.users);
      state = {
        ...state,
        users: state.users.map((u) => (u.id === userId ? updated : u))
      };
      persist();
      return updated;
    },

    addPartner(input) {
      const created = createPartner(input, state.partners);
      state = { ...state, partners: [...state.partners, created] };
      persist();
      return created;
    },

    bulkAddPartners(rows = []) {
      let added = 0;
      let skipped = 0;
      for (const row of rows) {
        try {
          this.addPartner(row);
          added += 1;
        } catch {
          skipped += 1;
        }
      }
      return { added, skipped };
    },

    editPartner(partnerId, patch) {
      const updated = updatePartner(partnerId, patch, state.partners);
      state = {
        ...state,
        partners: state.partners.map((p) => (p.id === partnerId ? updated : p))
      };
      persist();
      return updated;
    },

    addLocation(input) {
      const created = createLocationNode(input, state.locations);
      state = { ...state, locations: [...state.locations, created] };
      persist();
      return created;
    },

    bulkAddLocations(projectId, rows = []) {
      let added = 0;
      let skipped = 0;
      for (const row of rows) {
        try {
          let parentId = row.parentId || null;
          if (!parentId && row.parentCode) {
            const parent = state.locations.find(
              (l) => l.projectId === projectId && String(l.code || '').toUpperCase() === row.parentCode.toUpperCase()
            );
            parentId = parent ? parent.id : null;
          }
          this.addLocation({ ...row, projectId, parentId });
          added += 1;
        } catch {
          skipped += 1;
        }
      }
      return { added, skipped };
    },

    editLocation(nodeId, patch) {
      const updated = updateLocationNode(nodeId, patch, state.locations);
      state = {
        ...state,
        locations: state.locations.map((l) => (l.id === nodeId ? updated : l))
      };
      persist();
      return updated;
    },

    addProduct(input) {
      const created = createProduct(input, state.products, state.partners);
      state = { ...state, products: [...state.products, created] };
      persist();
      return created;
    },

    editProduct(productId, patch) {
      const updated = updateProduct(productId, patch, state.products, state.partners);
      state = {
        ...state,
        products: state.products.map((p) => (p.id === productId ? updated : p))
      };
      persist();
      return updated;
    },

    addProject(input) {
      const created = createProject(input, {
        users: state.users,
        partners: state.partners,
        existingProjects: state.projects
      });
      state = { ...state, projects: [...state.projects, created] };
      persist();
      return created;
    },

    addAllocation(projectId, input) {
      const project = state.projects.find((p) => p.id === projectId);
      const created = createAllocation(input, {
        project,
        products: state.products,
        locations: state.locations,
        existingAllocations: state.allocations
      });
      state = { ...state, allocations: [...state.allocations, created] };
      persist();
      return created;
    },

    editAllocation(allocationId, patch) {
      const current = state.allocations.find((a) => a.id === allocationId);
      const project = current ? state.projects.find((p) => p.id === current.projectId) : null;
      const updated = updateAllocation(allocationId, patch, {
        locations: state.locations,
        existingAllocations: state.allocations,
        project
      });
      state = {
        ...state,
        allocations: state.allocations.map((a) => (a.id === allocationId ? updated : a))
      };
      persist();
      return updated;
    },

    importProjectBom(projectId, rows, options = {}) {
      const result = applyProjectBomImport(state, projectId, rows, options);
      state = {
        ...state,
        products: result.products,
        allocations: result.allocations
      };
      persist();
      return result;
    },

    addStep(projectId, input) {
      const projectSteps = state.steps.filter((s) => s.projectId === projectId);
      const baseStep = {
        id: `step-${Date.now()}-${state.steps.length + 1}`,
        projectId,
        order: projectSteps.length + 1,
        code: input.code || `B${projectSteps.length + 1}`,
        name: input.name,
        dependsOn: Array.isArray(input.dependsOn) ? input.dependsOn : [],
        status: STEP_STATUSES.NOT_STARTED,
        progressPercent: 0,
        tasks: []
      };
      const assigned = assignStepDetails(baseStep, input, {
        users: state.users,
        partners: state.partners,
        locations: state.locations
      });
      validateStepDependencies([...projectSteps, assigned]);
      state = { ...state, steps: [...state.steps, assigned] };
      persist();
      return assigned;
    },

    updateStep(projectId, stepId, patch) {
      const projectSteps = state.steps.filter((s) => s.projectId === projectId);
      const current = projectSteps.find((s) => s.id === stepId);
      if (!current) {
        throw new Error(`Không tìm thấy bước "${stepId}".`);
      }

      if (patch.status && patch.status !== current.status) {
        assertCanTransitionStepStatus(stepId, patch.status, projectSteps);
      }

      const assigned = assignStepDetails(current, patch, {
        users: state.users,
        partners: state.partners,
        locations: state.locations
      });

      const nextStatus = patch.status !== undefined ? patch.status : assigned.status;
      const nextStep = {
        ...assigned,
        name: patch.name !== undefined && patch.name.trim() ? patch.name.trim() : assigned.name,
        dependsOn: patch.dependsOn !== undefined ? patch.dependsOn : assigned.dependsOn,
        status: nextStatus,
        completedAt: nextStatus === STEP_STATUSES.COMPLETED
          ? (assigned.completedAt || new Date().toISOString().slice(0, 10))
          : null,
        progressPercent: nextStatus === STEP_STATUSES.COMPLETED
          ? 100
          : calculateStepProgress({ ...assigned, status: nextStatus })
      };

      const nextProjectSteps = projectSteps.map((s) => (s.id === stepId ? nextStep : s));
      validateStepDependencies(nextProjectSteps);

      state = {
        ...state,
        steps: state.steps.map((s) => (s.id === stepId ? nextStep : s))
      };
      persist();
      return nextStep;
    },

    addTask(stepId, input) {
      const step = state.steps.find((s) => s.id === stepId);
      if (!step) {
        throw new Error(`Không tìm thấy bước "${stepId}".`);
      }
      const baseTask = {
        id: `task-${Date.now()}-${(step.tasks?.length || 0) + 1}`,
        stepId,
        name: input.name,
        status: input.status || STEP_STATUSES.NOT_STARTED,
        progressPercent: Number(input.progressPercent || 0)
      };
      const assigned = assignTaskDetails(baseTask, input, {
        users: state.users,
        partners: state.partners,
        locations: state.locations,
        projectId: step.projectId
      });
      const nextTasks = [...(step.tasks || []), assigned];
      const nextStep = {
        ...step,
        tasks: nextTasks,
        progressPercent: calculateStepProgress({ ...step, tasks: nextTasks })
      };
      state = {
        ...state,
        steps: state.steps.map((s) => (s.id === stepId ? nextStep : s))
      };
      persist();
      return assigned;
    },

    updateTask(stepId, taskId, patch) {
      const step = state.steps.find((s) => s.id === stepId);
      if (!step) {
        throw new Error(`Không tìm thấy bước "${stepId}".`);
      }
      const current = (step.tasks || []).find((t) => t.id === taskId);
      if (!current) {
        throw new Error(`Không tìm thấy công việc "${taskId}".`);
      }

      const assigned = assignTaskDetails(current, patch, {
        users: state.users,
        partners: state.partners,
        locations: state.locations,
        projectId: step.projectId
      });
      const nextStatus = patch.status !== undefined ? patch.status : assigned.status;
      const updatedTask = {
        ...assigned,
        name: patch.name !== undefined && patch.name.trim() ? patch.name.trim() : assigned.name,
        status: nextStatus,
        progressPercent: nextStatus === STEP_STATUSES.COMPLETED ? 100 : assigned.progressPercent,
        completedAt: nextStatus === STEP_STATUSES.COMPLETED ? new Date().toISOString().slice(0, 10) : null
      };

      const nextTasks = step.tasks.map((t) => (t.id === taskId ? updatedTask : t));
      const nextStep = {
        ...step,
        tasks: nextTasks,
        progressPercent: calculateStepProgress({ ...step, tasks: nextTasks })
      };

      state = {
        ...state,
        steps: state.steps.map((s) => (s.id === stepId ? nextStep : s))
      };
      persist();
      return updatedTask;
    },

    addBidPackage(input) {
      const currentList = state.bidPackages || [];
      const created = createBidPackage(input, {
        users: state.users,
        existingPackages: currentList
      });
      state = { ...state, bidPackages: [created, ...currentList] };
      persist();
      return created;
    },

    editBidPackage(bidId, patch) {
      const currentList = state.bidPackages || [];
      const target = currentList.find((b) => b.id === bidId);
      const updated = updateBidPackage(target, patch, { existingPackages: currentList });
      state = {
        ...state,
        bidPackages: currentList.map((b) => (b.id === bidId ? updated : b))
      };
      persist();
      return updated;
    },

    updateBidStep1(bidId, patch) {
      return mutateBidPackage(bidId, (pkg) => updateStep1Quotation(pkg, patch, { users: state.users }));
    },

    addBidStep1File(bidId, fileInput) {
      return mutateBidPackage(bidId, (pkg) => addStep1File(pkg, fileInput, { users: state.users }));
    },

    updateBidStep2(bidId, patch) {
      return mutateBidPackage(bidId, (pkg) => updateStep2Estimation(pkg, patch, { users: state.users }));
    },

    addBidStep2File(bidId, fileInput) {
      return mutateBidPackage(bidId, (pkg) => addStep2File(pkg, fileInput, { users: state.users }));
    },

    initBidStep3(bidId, input) {
      return mutateBidPackage(bidId, (pkg) => initializeStep3Bidding(pkg, input, { users: state.users }));
    },

    updateBidStep3(bidId, patch) {
      return mutateBidPackage(bidId, (pkg) => updateStep3Config(pkg, patch, { users: state.users }));
    },

    addBidStep3Doc(bidId, input) {
      return mutateBidPackage(bidId, (pkg) => addCustomBidDocument(pkg, input, { users: state.users }));
    },

    updateBidStep3Doc(bidId, docId, patch) {
      return mutateBidPackage(bidId, (pkg) => updateBidDocumentConfig(pkg, docId, patch, { users: state.users }));
    },

    uploadBidStep3DocFile(bidId, docId, fileInput, now) {
      return mutateBidPackage(bidId, (pkg) =>
        uploadBidDocumentFile(pkg, docId, fileInput, { users: state.users, now })
      );
    },

    removeBidStep3DocFile(bidId, docId, fileId) {
      return mutateBidPackage(bidId, (pkg) => removeBidDocumentFile(pkg, docId, fileId));
    },

    reviewBidStep3Doc(bidId, docId, input) {
      return mutateBidPackage(bidId, (pkg) => reviewBidDocument(pkg, docId, input));
    },

    requestUnlockBidStep3Doc(bidId, docId, input) {
      return mutateBidPackage(bidId, (pkg) =>
        requestUnlockBidDocument(pkg, docId, input, { users: state.users })
      );
    },

    unlockBidStep3Doc(bidId, docId, input) {
      return mutateBidPackage(bidId, (pkg) =>
        unlockApprovedBidDocument(pkg, docId, input, { users: state.users })
      );
    },

    finalizeBidStep3(bidId, input) {
      return mutateBidPackage(bidId, (pkg) => finalizeStep3Result(pkg, input));
    },

    updateBidStep4(bidId, patch) {
      return mutateBidPackage(bidId, (pkg) => updateStep4Contract(pkg, patch, { users: state.users }));
    },

    addBidStep4File(bidId, fileInput) {
      return mutateBidPackage(bidId, (pkg) => addStep4ContractFile(pkg, fileInput, { users: state.users }));
    },

    convertBidToProject(bidId, options = {}) {
      const currentList = state.bidPackages || [];
      const target = currentList.find((b) => b.id === bidId);
      const result = convertBidPackageToProject(target, {
        users: state.users,
        partners: state.partners,
        existingProjects: state.projects,
        ...options
      });
      const projectWithBid = { ...result.project, sourceBidPackageId: bidId };
      state = {
        ...state,
        bidPackages: currentList.map((b) => (b.id === bidId ? result.bidPackage : b)),
        projects: [...state.projects, projectWithBid]
      };
      persist();
      return { ...result, project: projectWithBid };
    },

    // ---- SPEC-003: 5-Step Fulfillment & Analytics ----
    updateAllocationClassification(allocationId, patch) {
      const target = state.allocations.find((a) => a.id === allocationId);
      const updated = updateAllocationClassification(allocationId, patch, state.allocations);
      const patched = state.allocations.map((a) => (a.id === allocationId ? updated : a));
      const synced = target ? syncProjectAllocations(patched, target.projectId, state.deliveries, state.constructions) : patched;
      state = { ...state, allocations: synced };
      persist();
      return synced.find((a) => a.id === allocationId);
    },

    addProcurement(projectId, input) {
      const created = createProcurementBatch(
        { ...input, projectId },
        {
          users: state.users,
          partners: state.partners,
          allocations: state.allocations,
          existingBatches: state.procurements || []
        }
      );
      state = { ...state, procurements: [...(state.procurements || []), created] };
      persist();
      return created;
    },

    bulkAddProcurements(projectId, rows = []) {
      let added = 0;
      let skipped = 0;
      for (const row of rows) {
        try {
          this.addProcurement(projectId, row);
          added += 1;
        } catch {
          skipped += 1;
        }
      }
      return { added, skipped };
    },

    editProcurement(batchId, patch) {
      const list = state.procurements || [];
      const current = list.find((b) => b.id === batchId);
      if (!current) {
        throw new Error(`Không tìm thấy đợt nhập mua "${batchId}".`);
      }
      const updated = updateProcurementBatch(current, patch, {
        users: state.users,
        partners: state.partners,
        allocations: state.allocations
      });
      const nextProcs = list.map((b) => (b.id === batchId ? updated : b));
      let nextDeliveries = state.deliveries || [];
      if (patch.requiresInstallation !== undefined || patch.batchName !== undefined) {
        nextDeliveries = nextDeliveries.map((d) => (
          d.procurementBatchId === batchId
            ? {
                ...d,
                ...(patch.requiresInstallation !== undefined ? { requiresInstallation: updated.requiresInstallation } : {}),
                ...(patch.batchName !== undefined ? { batchName: updated.batchName } : {})
              }
            : d
        ));
      }
      let nextAllocs = state.allocations;
      if (updated.status === 'received') {
        const receivedIds = new Set((updated.items || []).map((i) => i.allocationId));
        nextAllocs = state.allocations.map((a) => (
          receivedIds.has(a.id) && a.fulfillmentStatus === 'pending_purchase'
            ? { ...a, fulfillmentStatus: 'purchased' }
            : a
        ));
      }
      state = { ...state, procurements: nextProcs, deliveries: nextDeliveries, allocations: nextAllocs };
      persist();
      return updated;
    },

    addProcurementFile(batchId, docInput) {
      const list = state.procurements || [];
      const current = list.find((b) => b.id === batchId);
      if (!current) {
        throw new Error(`Không tìm thấy đợt nhập mua "${batchId}".`);
      }
      const updated = addProcurementDocument(current, docInput, { users: state.users });
      state = { ...state, procurements: list.map((b) => (b.id === batchId ? updated : b)) };
      persist();
      return updated;
    },

    addDelivery(projectId, input) {
      const list = state.deliveries || [];
      const created = createDeliveryBatch(
        { ...input, projectId },
        {
          users: state.users,
          locations: state.locations,
          allocations: state.allocations,
          procurements: state.procurements || [],
          existingDeliveries: list
        }
      );
      const nextDeliveries = [...list, created];
      const nextAllocs = syncProjectAllocations(state.allocations, projectId, nextDeliveries, state.constructions || []);
      state = { ...state, deliveries: nextDeliveries, allocations: nextAllocs };
      persist();
      return created;
    },

    bulkAddDeliveries(projectId, rows = []) {
      let added = 0;
      let skipped = 0;
      for (const row of rows) {
        try {
          this.addDelivery(projectId, row);
          added += 1;
        } catch {
          skipped += 1;
        }
      }
      return { added, skipped };
    },

    editDelivery(batchId, patch) {
      const list = state.deliveries || [];
      const current = list.find((d) => d.id === batchId);
      if (!current) {
        throw new Error(`Không tìm thấy đợt giao nhận "${batchId}".`);
      }
      const updated = updateDeliveryBatch(current, patch, {
        users: state.users,
        locations: state.locations,
        allocations: state.allocations
      });
      const nextDeliveries = list.map((d) => (d.id === batchId ? updated : d));
      const nextAllocs = syncProjectAllocations(state.allocations, current.projectId, nextDeliveries, state.constructions || []);
      state = { ...state, deliveries: nextDeliveries, allocations: nextAllocs };
      persist();
      return updated;
    },

    addDeliveryFile(batchId, fileInput) {
      const list = state.deliveries || [];
      const current = list.find((d) => d.id === batchId);
      if (!current) {
        throw new Error(`Không tìm thấy đợt giao nhận "${batchId}".`);
      }
      const updated = addDeliveryReceiptFile(current, fileInput, { users: state.users });
      state = { ...state, deliveries: list.map((d) => (d.id === batchId ? updated : d)) };
      persist();
      return updated;
    },

    addConstruction(projectId, input) {
      const list = state.constructions || [];
      const created = createConstructionTask(
        { ...input, projectId },
        {
          users: state.users,
          partners: state.partners,
          locations: state.locations,
          allocations: state.allocations,
          procurements: state.procurements || [],
          deliveries: state.deliveries || [],
          existingTasks: list
        }
      );
      const nextConstructions = [...list, created];
      const nextAllocs = syncProjectAllocations(state.allocations, projectId, state.deliveries || [], nextConstructions);
      state = { ...state, constructions: nextConstructions, allocations: nextAllocs };
      persist();
      return created;
    },

    bulkAddConstructions(projectId, rows = []) {
      let added = 0;
      let skipped = 0;
      for (const row of rows) {
        try {
          this.addConstruction(projectId, row);
          added += 1;
        } catch {
          skipped += 1;
        }
      }
      return { added, skipped };
    },

    editConstruction(taskId, patch) {
      const list = state.constructions || [];
      const current = list.find((c) => c.id === taskId);
      if (!current) {
        throw new Error(`Không tìm thấy phiếu thi công "${taskId}".`);
      }
      const updated = updateConstructionTask(current, patch, {
        users: state.users,
        partners: state.partners,
        locations: state.locations,
        allocations: state.allocations,
        procurements: state.procurements || [],
        deliveries: state.deliveries || []
      });
      const nextConstructions = list.map((c) => (c.id === taskId ? updated : c));
      const nextAllocs = syncProjectAllocations(state.allocations, current.projectId, state.deliveries || [], nextConstructions);
      state = { ...state, constructions: nextConstructions, allocations: nextAllocs };
      persist();
      return updated;
    },

    addConstructionCommitment(taskId, fileInput) {
      const list = state.constructions || [];
      const current = list.find((c) => c.id === taskId);
      if (!current) {
        throw new Error(`Không tìm thấy phiếu thi công "${taskId}".`);
      }
      const updated = addConstructionCommitmentFile(current, fileInput, { users: state.users });
      state = { ...state, constructions: list.map((c) => (c.id === taskId ? updated : c)) };
      persist();
      return updated;
    },

    getOrInitAcceptance(projectId) {
      const list = state.acceptances || [];
      const existing = list.find((acc) => acc.projectId === projectId);
      if (existing) {
        return existing;
      }
      const project = state.projects.find((p) => p.id === projectId);
      const sourceBidPackage = (state.bidPackages || []).find(
        (b) => b.id === project?.sourceBidPackageId || b.linkedProjectId === projectId
      ) || null;
      const created = initializeAcceptanceDossier(
        { projectId, assigneeId: project?.leaderId || state.users[0]?.id },
        { users: state.users, sourceBidPackage }
      );
      state = { ...state, acceptances: [...list, created] };
      persist();
      return created;
    },

    editAcceptanceMeta(projectId, patch) {
      const current = this.getOrInitAcceptance(projectId);
      const updated = updateAcceptanceDossierMeta(current, patch, { users: state.users });
      state = { ...state, acceptances: (state.acceptances || []).map((a) => (a.projectId === projectId ? updated : a)) };
      persist();
      return updated;
    },

    addAcceptanceDoc(projectId, input) {
      const current = this.getOrInitAcceptance(projectId);
      const updated = addAcceptanceDocument(current, input);
      state = { ...state, acceptances: (state.acceptances || []).map((a) => (a.projectId === projectId ? updated : a)) };
      persist();
      return updated;
    },

    uploadAcceptanceDocFile(projectId, docId, fileInput) {
      const current = this.getOrInitAcceptance(projectId);
      const updated = uploadAcceptanceFile(current, docId, fileInput, { users: state.users });
      state = { ...state, acceptances: (state.acceptances || []).map((a) => (a.projectId === projectId ? updated : a)) };
      persist();
      return updated;
    },

    updateAcceptanceDocStatus(projectId, docId, patch) {
      const current = this.getOrInitAcceptance(projectId);
      const updated = updateAcceptanceDocumentStatus(current, docId, patch, { users: state.users });
      state = { ...state, acceptances: (state.acceptances || []).map((a) => (a.projectId === projectId ? updated : a)) };
      persist();
      return updated;
    },

    completeAcceptance(projectId) {
      const current = this.getOrInitAcceptance(projectId);
      const pAllocs = state.allocations.filter((a) => a.projectId === projectId);
      const pProcs = (state.procurements || []).filter((p) => p.projectId === projectId);
      const pDels = (state.deliveries || []).filter((d) => d.projectId === projectId);
      const pCons = (state.constructions || []).filter((c) => c.projectId === projectId);
      const updated = completeAcceptanceDossier(current, {
        allocations: pAllocs,
        procurements: pProcs,
        deliveries: pDels,
        constructions: pCons
      });
      const nextAllocs = state.allocations.map((a) => (
        a.projectId === projectId ? { ...a, fulfillmentStatus: 'accepted' } : a
      ));
      state = {
        ...state,
        allocations: nextAllocs,
        acceptances: (state.acceptances || []).map((a) => (a.projectId === projectId ? updated : a))
      };
      persist();
      return updated;
    },

    getProjectOverviewReport(projectId, options = {}) {
      return buildProjectOverviewReport(state, projectId, options);
    },

    getPortfolioReport(filters = {}) {
      return buildPortfolioReport(state, filters);
    }
  };

  function syncProjectAllocations(allAllocations, projectId, allDeliveries, allConstructions) {
    const projectAllocs = allAllocations.filter((a) => a.projectId === projectId);
    const synced = applyDeliveryAndClassifyAllocations(
      projectAllocs,
      allDeliveries.filter((d) => d.projectId === projectId),
      allConstructions.filter((c) => c.projectId === projectId)
    );
    const syncedMap = new Map(synced.map((a) => [a.id, a]));
    return allAllocations.map((a) => syncedMap.get(a.id) || a);
  }

  function mutateBidPackage(bidId, updater) {
    const currentList = state.bidPackages || [];
    const target = currentList.find((b) => b.id === bidId);
    if (!target) {
      throw new Error(`Không tìm thấy gói thầu "${bidId}".`);
    }
    const updated = updater(target);
    state = {
      ...state,
      bidPackages: currentList.map((b) => (b.id === bidId ? updated : b))
    };
    persist();
    return updated;
  }
}

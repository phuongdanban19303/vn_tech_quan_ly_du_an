import { createUser, updateUser } from '../domain/users-roles.js';
import {
  DEFAULT_BIDDING_TASK_TEMPLATE,
  DEFAULT_EXECUTION_TASK_TEMPLATE,
  buildDefaultBidTasks,
  buildDefaultProjectTasks,
  buildInitialBidTasks,
  buildTasksFromTemplateItems,
  claimProjectTask as claimProjectTaskDomain,
  createProjectTask as createProjectTaskDomain,
  deleteProjectTask as deleteProjectTaskDomain,
  linkBidTasksToProject,
  updateProjectTask as updateProjectTaskDomain
} from '../domain/project-tasks.js';
import {
  claimDailyTask as claimDailyTaskDomain,
  createDailyTask as createDailyTaskDomain,
  deleteDailyTask as deleteDailyTaskDomain,
  updateDailyTask as updateDailyTaskDomain
} from '../domain/daily-tasks.js';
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
  syncBiddingDocumentsIntoAcceptance,
  updateAcceptanceDocumentStatus,
  updateAcceptanceDossierMeta,
  uploadAcceptanceFile
} from '../domain/fulfillment-acceptance.js';
import {
  buildPortfolioReport,
  buildProjectOverviewReport
} from '../domain/project-analytics.js';
import { applyProjectBomImport } from '../domain/project-bom-import.js';
import {
  PERMISSION_ACTIONS,
  SYSTEM_ROLES,
  approveFileAttachment,
  assertPermission,
  authenticateUser,
  canModifyDocument,
  unlockFileAttachment,
  validateSystemRole
} from '../domain/auth-rbac.js';

const STORAGE_KEY = 'yb04_project_management_state_v3';
const AUTH_SESSION_KEY = 'yb04_auth_session_v1';

function migrateUsers(rawUsers, seedUsers) {
  const seedMap = new Map((seedUsers || []).map((u) => [u.id, u]));
  return (Array.isArray(rawUsers) ? rawUsers : seedUsers).map((u, idx) => {
    const seedMatch = seedMap.get(u.id);
    const defaultRole = seedMatch?.systemRole || (idx === 0 ? SYSTEM_ROLES.LEADER : SYSTEM_ROLES.STAFF);
    const defaultUsername = seedMatch?.username || (u.email ? u.email.split('@')[0] : u.id);
    return {
      ...u,
      systemRole: u.systemRole || defaultRole,
      username: u.username || defaultUsername,
      password: u.password || seedMatch?.password || '123456'
    };
  });
}

function migrateProjects(rawProjects, seedProjects) {
  return (Array.isArray(rawProjects) ? rawProjects : seedProjects).map((p) => ({
    ...p,
    memberIds: Array.isArray(p.memberIds) ? p.memberIds : []
  }));
}

let registeredTestSeed = null;

export function registerTestSeedFixture(fixture) {
  registeredTestSeed = fixture || null;
}

function cloneSeed() {
  return registeredTestSeed ? JSON.parse(JSON.stringify(registeredTestSeed)) : createEmptyState();
}

function normalizeState(raw) {
  const base = cloneSeed();
  if (!raw || typeof raw !== 'object') {
    return base;
  }
  return {
    meta: raw.meta || base.meta,
    users: migrateUsers(raw.users, base.users),
    partners: Array.isArray(raw.partners) ? raw.partners : base.partners,
    products: Array.isArray(raw.products) ? raw.products : base.products,
    projects: migrateProjects(raw.projects, base.projects),
    locations: Array.isArray(raw.locations) ? raw.locations : base.locations,
    allocations: Array.isArray(raw.allocations) ? raw.allocations : base.allocations,
    steps: Array.isArray(raw.steps) ? raw.steps : base.steps,
    bidPackages: Array.isArray(raw.bidPackages) ? raw.bidPackages : (base.bidPackages || []),
    procurements: Array.isArray(raw.procurements) ? raw.procurements : (base.procurements || []),
    deliveries: Array.isArray(raw.deliveries) ? raw.deliveries : (base.deliveries || []),
    constructions: Array.isArray(raw.constructions) ? raw.constructions : (base.constructions || []),
    acceptances: Array.isArray(raw.acceptances) ? raw.acceptances : (base.acceptances || []),
    projectTasks: Array.isArray(raw.projectTasks) ? raw.projectTasks : (base.projectTasks || []),
    dailyTasks: Array.isArray(raw.dailyTasks) ? raw.dailyTasks : (base.dailyTasks || [])
  };
}

function createEmptyState() {
  return {
    meta: { projectCode: '', projectName: '' },
    users: [],
    partners: [],
    products: [],
    projects: [],
    locations: [],
    allocations: [],
    steps: [],
    bidPackages: [],
    procurements: [],
    deliveries: [],
    constructions: [],
    acceptances: [],
    projectTasks: [],
    dailyTasks: []
  };
}

function normalizeBidPackagesFromBackend(rawList) {
  return (Array.isArray(rawList) ? rawList : []).map((pkg) => {
    if (!pkg?.step3) return pkg;
    const docs = Array.isArray(pkg.step3.requiredDocuments)
      ? pkg.step3.requiredDocuments
      : (Array.isArray(pkg.step3.documents) ? pkg.step3.documents : []);
    return {
      ...pkg,
      step3: {
        ...pkg.step3,
        requiredDocuments: docs,
        documents: docs
      }
    };
  });
}

export function createDataStore({ empty = false } = {}) {
  let state;
  if (empty) {
    state = createEmptyState();
  } else {
    try {
      const saved = typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_KEY) : null;
      state = saved ? normalizeState(JSON.parse(saved)) : cloneSeed();
    } catch {
      state = cloneSeed();
    }
  }

  const persist = () => {
    if (empty || typeof window === 'undefined') return;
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

  let currentUserId = null;
  let authenticatedActor = null;
  if (!empty) {
    try {
      currentUserId = typeof window !== 'undefined' ? window.localStorage.getItem(AUTH_SESSION_KEY) : null;
    } catch {
      currentUserId = null;
    }
  }

  const persistSession = () => {
    if (empty || typeof window === 'undefined') return;
    try {
      if (currentUserId) {
        window.localStorage.setItem(AUTH_SESSION_KEY, currentUserId);
      } else {
        window.localStorage.removeItem(AUTH_SESSION_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  };

  const getActiveActor = () => {
    if (authenticatedActor && authenticatedActor.id) {
      return authenticatedActor;
    }
    if (!currentUserId) return null;
    const found = (state.users || []).find((u) => u.id === currentUserId && u.active !== false);
    if (!found) return null;
    const safe = { ...found };
    delete safe.password;
    return safe;
  };

  const guardAction = (action, target = null, context = {}) => {
    const actor = getActiveActor();
    if (!actor) return;
    assertPermission(actor, action, target, context);
  };

  return {
    getState() {
      return state;
    },

    hydrateFromBackend(bootstrap, authenticatedUser = null) {
      if (bootstrap && typeof bootstrap === 'object') {
        state = {
          meta: state.meta,
          users: Array.isArray(bootstrap.users) ? bootstrap.users : state.users,
          partners: Array.isArray(bootstrap.partners) ? bootstrap.partners : [],
          products: Array.isArray(bootstrap.products) ? bootstrap.products : [],
          projects: Array.isArray(bootstrap.projects) ? bootstrap.projects : [],
          locations: Array.isArray(bootstrap.locations) ? bootstrap.locations : [],
          allocations: Array.isArray(bootstrap.allocations) ? bootstrap.allocations : [],
          steps: Array.isArray(bootstrap.steps) ? bootstrap.steps : [],
          bidPackages: normalizeBidPackagesFromBackend(bootstrap.bidPackages),
          procurements: Array.isArray(bootstrap.procurements) ? bootstrap.procurements : [],
          deliveries: Array.isArray(bootstrap.deliveries) ? bootstrap.deliveries : [],
          constructions: Array.isArray(bootstrap.constructions) ? bootstrap.constructions : [],
          acceptances: Array.isArray(bootstrap.acceptances) ? bootstrap.acceptances : [],
          projectTasks: Array.isArray(bootstrap.projectTasks) ? bootstrap.projectTasks : []
        };
      }
      if (authenticatedUser && authenticatedUser.id) {
        authenticatedActor = { ...authenticatedUser };
        currentUserId = authenticatedUser.id;
        persistSession();
      }
      return state;
    },

    setAuthenticatedUser(user) {
      if (user && user.id) {
        authenticatedActor = { ...user };
        currentUserId = user.id;
      } else {
        authenticatedActor = null;
        currentUserId = null;
      }
      persistSession();
    },

    mergeSlice(partial = {}) {
      if (!partial || typeof partial !== 'object') return state;
      const next = { ...state };
      if (Array.isArray(partial.users)) next.users = partial.users;
      if (Array.isArray(partial.partners)) next.partners = partial.partners;
      if (Array.isArray(partial.products)) next.products = partial.products;
      if (Array.isArray(partial.projects)) next.projects = partial.projects;
      if (Array.isArray(partial.bidPackages)) {
        next.bidPackages = normalizeBidPackagesFromBackend(partial.bidPackages);
      }
      if (partial.projectId) {
        const pid = partial.projectId;
        if (Array.isArray(partial.locations)) {
          next.locations = [
            ...(state.locations || []).filter((l) => l.projectId !== pid),
            ...partial.locations
          ];
        }
        if (Array.isArray(partial.allocations)) {
          next.allocations = [
            ...(state.allocations || []).filter((a) => a.projectId !== pid),
            ...partial.allocations
          ];
        }
        if (Array.isArray(partial.procurements)) {
          next.procurements = [
            ...(state.procurements || []).filter((p) => p.projectId !== pid),
            ...partial.procurements
          ];
        }
        if (Array.isArray(partial.deliveries)) {
          next.deliveries = [
            ...(state.deliveries || []).filter((d) => d.projectId !== pid),
            ...partial.deliveries
          ];
        }
        if (Array.isArray(partial.constructions)) {
          next.constructions = [
            ...(state.constructions || []).filter((c) => c.projectId !== pid),
            ...partial.constructions
          ];
        }
        if (Array.isArray(partial.projectTasks)) {
          next.projectTasks = [
            ...(state.projectTasks || []).filter((t) => t.projectId !== pid),
            ...partial.projectTasks
          ];
        }
        if (partial.acceptance) {
          next.acceptances = [
            ...(state.acceptances || []).filter((a) => a.projectId !== pid),
            partial.acceptance
          ];
        }
      } else {
        if (Array.isArray(partial.locations)) next.locations = partial.locations;
        if (Array.isArray(partial.allocations)) next.allocations = partial.allocations;
        if (Array.isArray(partial.procurements)) next.procurements = partial.procurements;
        if (Array.isArray(partial.deliveries)) next.deliveries = partial.deliveries;
        if (Array.isArray(partial.constructions)) next.constructions = partial.constructions;
        if (Array.isArray(partial.acceptances)) next.acceptances = partial.acceptances;
        if (Array.isArray(partial.dailyTasks)) next.dailyTasks = partial.dailyTasks;
        if (partial.bidPackageId && Array.isArray(partial.projectTasks)) {
          const bidId = partial.bidPackageId;
          const kept = (state.projectTasks || []).filter((t) => t.bidPackageId !== bidId);
          const mergedMap = new Map();
          for (const t of [...kept, ...partial.projectTasks]) {
            if (t && t.id) mergedMap.set(t.id, t);
          }
          next.projectTasks = Array.from(mergedMap.values());
        } else if (Array.isArray(partial.projectTasks)) {
          next.projectTasks = partial.projectTasks;
        }
      }
      state = next;
      return state;
    },

    upsertEntity(collection, rawItem) {
      if (!rawItem || typeof rawItem !== 'object' || !rawItem.id) return state;
      const item = collection === 'bidPackages'
        ? normalizeBidPackagesFromBackend([rawItem])[0]
        : rawItem;
      const list = Array.isArray(state[collection]) ? state[collection] : [];
      const exists = list.some((x) => x.id === item.id);
      const nextList = exists
        ? list.map((x) => (x.id === item.id ? item : x))
        : [...list, item];
      state = { ...state, [collection]: nextList };
      return state;
    },

    getCurrentUser() {
      return getActiveActor();
    },

    login(identifier, password) {
      const { user } = authenticateUser({ identifier, password }, state.users);
      currentUserId = user.id;
      persistSession();
      return user;
    },

    loginAsUserId(userId) {
      const target = (state.users || []).find((u) => u.id === userId && u.active !== false);
      if (!target) {
        throw new Error('Không tìm thấy tài khoản hoạt động.');
      }
      currentUserId = target.id;
      persistSession();
      const safe = { ...target };
      delete safe.password;
      return safe;
    },

    logout() {
      authenticatedActor = null;
      currentUserId = null;
      if (empty) {
        state = createEmptyState();
      }
      persistSession();
    },

    updateUserRole(userId, systemRole) {
      guardAction(PERMISSION_ACTIONS.MANAGE_MASTER_DATA);
      const role = validateSystemRole(systemRole);
      const updated = updateUser(userId, { systemRole: role }, state.users);
      state = {
        ...state,
        users: state.users.map((u) => (u.id === userId ? updated : u))
      };
      persist();
      return updated;
    },

    updateProjectMembers(projectId, memberIds = []) {
      guardAction(PERMISSION_ACTIONS.MANAGE_PROJECTS);
      const uniqueIds = [...new Set((Array.isArray(memberIds) ? memberIds : []).filter(Boolean))];
      state = {
        ...state,
        projects: state.projects.map((p) => (p.id === projectId ? { ...p, memberIds: uniqueIds } : p))
      };
      persist();
      return state.projects.find((p) => p.id === projectId) || null;
    },

    editProject(projectId, patch = {}) {
      guardAction(PERMISSION_ACTIONS.MANAGE_PROJECTS);
      state = {
        ...state,
        projects: state.projects.map((p) => (p.id === projectId ? { ...p, ...patch } : p))
      };
      persist();
      return state.projects.find((p) => p.id === projectId) || null;
    },

    toggleAttachmentApproval(scope, entityId, fileId, shouldApprove = true) {
      const actor = getActiveActor() || state.users.find((u) => u.systemRole === SYSTEM_ROLES.LEADER);
      assertPermission(
        actor,
        shouldApprove ? PERMISSION_ACTIONS.APPROVE_DOCUMENT : PERMISSION_ACTIONS.UNLOCK_DOCUMENT
      );
      const transformFile = (f) => (
        f.id === fileId
          ? (shouldApprove ? approveFileAttachment(f, actor) : unlockFileAttachment(f, actor))
          : f
      );

      if (scope === 'procurement') {
        state = {
          ...state,
          procurements: (state.procurements || []).map((b) => (
            b.id === entityId ? { ...b, documents: (b.documents || []).map(transformFile) } : b
          ))
        };
      } else if (scope === 'delivery') {
        state = {
          ...state,
          deliveries: (state.deliveries || []).map((d) => (
            d.id === entityId ? { ...d, handoverReceiptFiles: (d.handoverReceiptFiles || []).map(transformFile) } : d
          ))
        };
      } else if (scope === 'construction') {
        state = {
          ...state,
          constructions: (state.constructions || []).map((c) => (
            c.id === entityId ? { ...c, paymentCommitmentFiles: (c.paymentCommitmentFiles || []).map(transformFile) } : c
          ))
        };
      } else if (scope === 'acceptance') {
        state = {
          ...state,
          acceptances: (state.acceptances || []).map((dossier) => {
            if (dossier.projectId !== entityId && dossier.id !== entityId) return dossier;
            return {
              ...dossier,
              documents: (dossier.documents || []).map((d) => {
                if (docId && d.id !== docId) return d;
                return { ...d, files: (d.files || []).filter((f) => f.id !== fileId) };
              })
            };
          })
        };
      } else if (scope === 'bid_step1' || scope === 'bid_step2' || scope === 'bid_step4') {
        const stepKey = scope === 'bid_step1' ? 'step1' : scope === 'bid_step2' ? 'step2' : 'step4';
        state = {
          ...state,
          bidPackages: (state.bidPackages || []).map((pkg) => (
            pkg.id === entityId
              ? {
                  ...pkg,
                  [stepKey]: {
                    ...pkg[stepKey],
                    files: (pkg[stepKey]?.files || []).map(transformFile)
                  }
                }
              : pkg
          ))
        };
      }
      persist();
      return true;
    },

    removeAttachment(scope, entityId, fileId, docId = null) {
      const actor = getActiveActor();
      const assertCanDelete = (file, ownerAssigneeId) => {
        if (!actor) return;
        const check = canModifyDocument(actor, file, ownerAssigneeId);
        if (!check.allowed) {
          throw new Error(check.reason);
        }
      };

      if (scope === 'procurement') {
        const target = (state.procurements || []).find((b) => b.id === entityId);
        const file = (target?.documents || []).find((f) => f.id === fileId);
        if (file) assertCanDelete(file, target.assigneeId);
        state = {
          ...state,
          procurements: (state.procurements || []).map((b) => (
            b.id === entityId ? { ...b, documents: (b.documents || []).filter((f) => f.id !== fileId) } : b
          ))
        };
      } else if (scope === 'delivery') {
        const target = (state.deliveries || []).find((d) => d.id === entityId);
        const file = (target?.handoverReceiptFiles || []).find((f) => f.id === fileId);
        if (file) assertCanDelete(file, target.assigneeId);
        state = {
          ...state,
          deliveries: (state.deliveries || []).map((d) => (
            d.id === entityId ? { ...d, handoverReceiptFiles: (d.handoverReceiptFiles || []).filter((f) => f.id !== fileId) } : d
          ))
        };
      } else if (scope === 'construction') {
        const target = (state.constructions || []).find((c) => c.id === entityId);
        const file = (target?.paymentCommitmentFiles || []).find((f) => f.id === fileId);
        if (file) assertCanDelete(file, target.assigneeId);
        state = {
          ...state,
          constructions: (state.constructions || []).map((c) => (
            c.id === entityId ? { ...c, paymentCommitmentFiles: (c.paymentCommitmentFiles || []).filter((f) => f.id !== fileId) } : c
          ))
        };
      } else if (scope === 'acceptance') {
        state = {
          ...state,
          acceptances: (state.acceptances || []).map((dossier) => {
            if (dossier.projectId !== entityId && dossier.id !== entityId) return dossier;
            return {
              ...dossier,
              documents: (dossier.documents || []).map((d) => {
                if (docId && d.id !== docId) return d;
                return { ...d, files: (d.files || []).filter((f) => f.id !== fileId) };
              })
            };
          })
        };
      } else if (scope === 'bid_step1' || scope === 'bid_step2' || scope === 'bid_step4') {
        const stepKey = scope === 'bid_step1' ? 'step1' : scope === 'bid_step2' ? 'step2' : 'step4';
        const pkg = (state.bidPackages || []).find((b) => b.id === entityId);
        const file = (pkg?.[stepKey]?.files || []).find((f) => f.id === fileId);
        if (file) assertCanDelete(file, pkg?.[stepKey]?.assigneeId);
        state = {
          ...state,
          bidPackages: (state.bidPackages || []).map((b) => (
            b.id === entityId
              ? {
                  ...b,
                  [stepKey]: {
                    ...b[stepKey],
                    files: (b[stepKey]?.files || []).filter((f) => f.id !== fileId)
                  }
                }
              : b
          ))
        };
      }
      persist();
      return true;
    },

    resetToSeed() {
      guardAction(PERMISSION_ACTIONS.RESET_SEED);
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
      guardAction(PERMISSION_ACTIONS.MANAGE_MASTER_DATA);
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
      guardAction(PERMISSION_ACTIONS.MANAGE_MASTER_DATA);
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
      guardAction(PERMISSION_ACTIONS.MANAGE_MASTER_DATA);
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
      guardAction(PERMISSION_ACTIONS.MANAGE_MASTER_DATA);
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

    bulkAddProducts(rows = []) {
      let added = 0;
      let skipped = 0;
      const bySku = new Map((state.products || []).map((p) => [String(p.sku || '').toUpperCase(), p]));
      for (const row of rows) {
        try {
          const sku = String(row.sku || '').trim().toUpperCase();
          const existing = bySku.get(sku);
          if (existing) {
            const updated = this.editProduct(existing.id, row);
            bySku.set(sku, updated);
          } else {
            const created = this.addProduct(row);
            bySku.set(sku, created);
          }
          added += 1;
        } catch {
          skipped += 1;
        }
      }
      return { added, skipped };
    },

    addProject(input) {
      const actor = getActiveActor();
      const baseMembers = Array.isArray(input?.memberIds) ? [...input.memberIds] : [];
      if (actor?.id && !baseMembers.includes(actor.id)) {
        baseMembers.push(actor.id);
      }
      const created = createProject(
        {
          ...input,
          ...(actor?.id ? { memberIds: baseMembers } : {}),
          leaderId: input?.leaderId || actor?.id || ''
        },
        {
          users: state.users,
          partners: state.partners,
          existingProjects: state.projects
        }
      );
      let nextBidPackages = state.bidPackages || [];
      let nextAcceptances = state.acceptances || [];
      if (created.sourceBidPackageId) {
        const sourceBid = nextBidPackages.find((b) => b.id === created.sourceBidPackageId) || null;
        if (sourceBid) {
          nextBidPackages = nextBidPackages.map((b) => (
            b.id === sourceBid.id ? { ...b, linkedProjectId: created.id } : b
          ));
          const initialAcc = initializeAcceptanceDossier(
            { projectId: created.id, assigneeId: null },
            { users: state.users, sourceBidPackage: sourceBid }
          );
          nextAcceptances = [...nextAcceptances, initialAcc];
        }
      }
      let nextProjectTasks = [...(state.projectTasks || [])];
      if (created.sourceBidPackageId) {
        const linked = linkBidTasksToProject(nextProjectTasks, created.sourceBidPackageId, created.id);
        nextProjectTasks = linked.updatedTasks;
      }
      const hasProjTasks = nextProjectTasks.some((t) => t && t.projectId === created.id);
      if (input?.autoApplyTaskTemplate !== false && !hasProjTasks) {
        nextProjectTasks = [...nextProjectTasks, ...buildDefaultProjectTasks(created.id, created.leaderId)];
      }
      state = {
        ...state,
        projects: [...state.projects, created],
        bidPackages: nextBidPackages,
        acceptances: nextAcceptances,
        projectTasks: nextProjectTasks
      };
      persist();
      return created;
    },

    addProjectTask(projectId, input) {
      const actor = getActiveActor();
      const proj = (state.projects || []).find((p) => p.id === projectId);
      const created = createProjectTaskDomain(
        { ...input, projectId, bidPackageId: input?.bidPackageId ?? proj?.sourceBidPackageId ?? null },
        {
          actor,
          users: state.users,
          existingCount: (state.projectTasks || []).filter((t) => t.projectId === projectId).length
        }
      );
      state = { ...state, projectTasks: [...(state.projectTasks || []), created] };
      persist();
      return created;
    },

    applyProjectTaskTemplate(projectId, modeOrOptions = 'skip_if_exists') {
      const actor = getActiveActor();
      const proj = (state.projects || []).find((p) => p.id === projectId);
      const current = (state.projectTasks || []).filter(
        (t) => t.projectId === projectId || (proj?.sourceBidPackageId && t.bidPackageId === proj.sourceBidPackageId)
      );
      const opts = typeof modeOrOptions === 'string' ? { mode: modeOrOptions } : (modeOrOptions || {});
      const mode = opts.mode || 'skip_if_exists';
      if (!opts.items && mode === 'skip_if_exists' && current.length > 0) {
        return current;
      }
      const sourceItems = opts.items || (
        proj?.sourceBidPackageId
          ? [...DEFAULT_BIDDING_TASK_TEMPLATE, ...DEFAULT_EXECUTION_TASK_TEMPLATE]
          : [...DEFAULT_EXECUTION_TASK_TEMPLATE]
      );
      const generated = buildTasksFromTemplateItems(sourceItems, {
        projectId,
        bidPackageId: proj?.sourceBidPackageId || null,
        existingTasks: current,
        skipExistingTitles: mode !== 'append',
        users: state.users,
        createdBy: actor?.id || null
      });
      state = { ...state, projectTasks: [...(state.projectTasks || []), ...generated] };
      persist();
      return state.projectTasks.filter(
        (t) => t.projectId === projectId || (proj?.sourceBidPackageId && t.bidPackageId === proj.sourceBidPackageId)
      );
    },

    editProjectTask(projectId, taskId, patch) {
      const actor = getActiveActor();
      const proj = (state.projects || []).find((p) => p.id === projectId);
      const list = state.projectTasks || [];
      const current = list.find(
        (t) => t.id === taskId && (t.projectId === projectId || (proj?.sourceBidPackageId && t.bidPackageId === proj.sourceBidPackageId))
      );
      if (!current) throw new Error(`Không tìm thấy đầu việc "${taskId}".`);
      const updated = updateProjectTaskDomain(current, patch, { actor, users: state.users });
      state = {
        ...state,
        projectTasks: list.map((t) => (t.id === taskId ? updated : t))
      };
      persist();
      return updated;
    },

    claimProjectTask(projectId, taskId) {
      const actor = getActiveActor();
      const proj = (state.projects || []).find((p) => p.id === projectId);
      const list = state.projectTasks || [];
      const current = list.find(
        (t) => t.id === taskId && (t.projectId === projectId || (proj?.sourceBidPackageId && t.bidPackageId === proj.sourceBidPackageId))
      );
      if (!current) throw new Error(`Không tìm thấy đầu việc "${taskId}".`);
      const claimed = claimProjectTaskDomain(current, { actor });
      state = {
        ...state,
        projectTasks: list.map((t) => (t.id === taskId ? claimed : t))
      };
      persist();
      return claimed;
    },

    removeProjectTask(projectId, taskId) {
      const actor = getActiveActor();
      const next = deleteProjectTaskDomain(taskId, state.projectTasks || [], { actor });
      state = { ...state, projectTasks: next };
      persist();
      return { deletedTaskId: taskId, projectId };
    },

    addBidTask(bidPackageId, input) {
      const actor = getActiveActor();
      const pkg = (state.bidPackages || []).find((b) => b.id === bidPackageId);
      if (!pkg) throw new Error(`Không tìm thấy gói thầu "${bidPackageId}".`);
      const created = createProjectTaskDomain(
        { ...input, bidPackageId, projectId: pkg.linkedProjectId || null, phase: input?.phase || (input?.stepCode ? undefined : 'PRE_PROJECT') },
        {
          actor,
          users: state.users,
          existingCount: (state.projectTasks || []).filter((t) => t.bidPackageId === bidPackageId).length
        }
      );
      state = { ...state, projectTasks: [...(state.projectTasks || []), created] };
      persist();
      return created;
    },

    applyBidTaskTemplate(bidPackageId, modeOrOptions = 'skip_if_exists') {
      const actor = getActiveActor();
      const pkg = (state.bidPackages || []).find((b) => b.id === bidPackageId);
      if (!pkg) throw new Error(`Không tìm thấy gói thầu "${bidPackageId}".`);
      const current = (state.projectTasks || []).filter(
        (t) => t.bidPackageId === bidPackageId || (pkg.linkedProjectId && t.projectId === pkg.linkedProjectId)
      );
      const opts = typeof modeOrOptions === 'string' ? { mode: modeOrOptions } : (modeOrOptions || {});
      const mode = opts.mode || 'skip_if_exists';
      if (!opts.items && mode === 'skip_if_exists' && current.length > 0) {
        return current;
      }
      const sourceItems = opts.items || [...DEFAULT_BIDDING_TASK_TEMPLATE, ...DEFAULT_EXECUTION_TASK_TEMPLATE];
      const generated = buildTasksFromTemplateItems(sourceItems, {
        bidPackageId,
        projectId: pkg.linkedProjectId || null,
        existingTasks: current,
        skipExistingTitles: mode !== 'append',
        users: state.users,
        createdBy: actor?.id || pkg.createdBy || null
      });
      state = { ...state, projectTasks: [...(state.projectTasks || []), ...generated] };
      persist();
      return state.projectTasks.filter((t) => t.bidPackageId === bidPackageId);
    },

    editBidTask(bidPackageId, taskId, patch) {
      const actor = getActiveActor();
      const list = state.projectTasks || [];
      const current = list.find((t) => t.id === taskId && t.bidPackageId === bidPackageId);
      if (!current) throw new Error(`Không tìm thấy đầu việc "${taskId}".`);
      const updated = updateProjectTaskDomain(current, patch, { actor, users: state.users });
      state = {
        ...state,
        projectTasks: list.map((t) => (t.id === taskId ? updated : t))
      };
      persist();
      return updated;
    },

    claimBidTask(bidPackageId, taskId) {
      const actor = getActiveActor();
      const list = state.projectTasks || [];
      const current = list.find((t) => t.id === taskId && t.bidPackageId === bidPackageId);
      if (!current) throw new Error(`Không tìm thấy đầu việc "${taskId}".`);
      const claimed = claimProjectTaskDomain(current, { actor });
      state = {
        ...state,
        projectTasks: list.map((t) => (t.id === taskId ? claimed : t))
      };
      persist();
      return claimed;
    },

    removeBidTask(bidPackageId, taskId) {
      const actor = getActiveActor();
      const next = deleteProjectTaskDomain(taskId, state.projectTasks || [], { actor });
      state = { ...state, projectTasks: next };
      persist();
      return { deletedTaskId: taskId, bidPackageId };
    },

    addDailyTask(input) {
      const actor = getActiveActor();
      const created = createDailyTaskDomain(input, {
        actor,
        users: state.users,
        existingCount: (state.dailyTasks || []).length
      });
      state = { ...state, dailyTasks: [created, ...(state.dailyTasks || [])] };
      persist();
      return created;
    },

    editDailyTask(taskId, patch) {
      const actor = getActiveActor();
      const list = state.dailyTasks || [];
      const updated = updateDailyTaskDomain(taskId, patch, list, { actor, users: state.users });
      state = {
        ...state,
        dailyTasks: list.map((t) => (t.id === taskId ? updated : t))
      };
      persist();
      return updated;
    },

    claimDailyTask(taskId) {
      const actor = getActiveActor();
      const list = state.dailyTasks || [];
      const claimed = claimDailyTaskDomain(taskId, list, { actor });
      state = {
        ...state,
        dailyTasks: list.map((t) => (t.id === taskId ? claimed : t))
      };
      persist();
      return claimed;
    },

    removeDailyTask(taskId) {
      const actor = getActiveActor();
      const next = deleteDailyTaskDomain(taskId, state.dailyTasks || [], { actor });
      state = { ...state, dailyTasks: next };
      persist();
      return { deletedTaskId: taskId };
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
      const initialTasks = buildInitialBidTasks(created.id, {
        initialTasks: input?.initialTasks,
        autoApplyTaskTemplate: input?.autoApplyTaskTemplate,
        users: state.users,
        createdBy: created.createdBy || null
      });
      state = {
        ...state,
        bidPackages: [created, ...currentList],
        projectTasks: [...(state.projectTasks || []), ...initialTasks]
      };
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
      guardAction(PERMISSION_ACTIONS.FINALIZE_BID_STEP3);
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
      const linked = linkBidTasksToProject(state.projectTasks || [], bidId, projectWithBid.id);
      let nextTasks = linked.updatedTasks;
      if (linked.linkedCount === 0 && !nextTasks.some((t) => t && t.projectId === projectWithBid.id)) {
        nextTasks = [...nextTasks, ...buildDefaultProjectTasks(projectWithBid.id, projectWithBid.leaderId)];
      }
      state = {
        ...state,
        bidPackages: currentList.map((b) => (b.id === bidId ? result.bidPackage : b)),
        projects: [...state.projects, projectWithBid],
        projectTasks: nextTasks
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
          products: state.products,
          locations: state.locations,
          existingBatches: state.procurements || []
        }
      );
      const nextProcs = [...(state.procurements || []), created];
      let nextDeliveries = state.deliveries || [];

      if (input?.autoCreateDelivery !== false && !nextDeliveries.some((d) => d?.procurementBatchId === created.id)) {
        const baseCode = String(created.code || '').startsWith('NM-')
          ? `GN-${String(created.code).slice(3)}`
          : `GN-${String(created.code || nextDeliveries.length + 1)}`;
        const usedCodes = new Set(nextDeliveries.map((d) => String(d?.code || '').toUpperCase()));
        let delCode = baseCode.toUpperCase();
        let suffix = 1;
        while (usedCodes.has(delCode)) {
          delCode = `${baseCode.toUpperCase()}-${String(suffix).padStart(2, '0')}`;
          suffix += 1;
        }

        const supplier = (state.partners || []).find((p) => p.id === created.supplierId);
        const driver = (supplier?.contacts || []).find((c) => String(c.contactRole || '').toUpperCase() === 'DRIVER');
        const loc = created.destinationLocationNodeId
          ? (state.locations || []).find((l) => l.id === created.destinationLocationNodeId)
          : null;
        const receiver = (loc?.contacts || []).find((c) => String(c.contactRole || '').toUpperCase() === 'RECEIVER')
          || (loc?.contacts || [])[0];

        const deliveryItems = (created.items || []).map((it) => ({
          allocationId: it.allocationId || null,
          productId: it.productId || null,
          productName: it.productName || '',
          requiresInstallation: it.requiresInstallation !== undefined ? Boolean(it.requiresInstallation) : Boolean(created.requiresInstallation),
          totalDeliveredQty: Number(it.qty || 0),
          siteReceivedQty: Number(it.qty || 0),
          offsiteStoredQty: 0,
          offsiteWarehouseNote: '',
          tempTransferStatus: 'none'
        }));

        const destType = created.deliveryDestinationType || 'DIRECT_TO_SITE';
        const defaultDestNodeId = destType === 'DIRECT_TO_SITE'
          ? (created.destinationLocationNodeId || (state.locations || []).find((l) => l.projectId === projectId && l.levelType === 'FACILITY')?.id || null)
          : (created.destinationLocationNodeId || null);
        const resolvedDestType = destType === 'DIRECT_TO_SITE' && !defaultDestNodeId ? 'COMPANY_WAREHOUSE' : destType;
        const defaultHubNote = resolvedDestType === 'COMPANY_WAREHOUSE'
          ? (created.hubLocationNote || 'Kho chính Công ty')
          : (resolvedDestType === 'OTHER_HUB' ? (created.hubLocationNote || `Kho tập kết (${created.code})`) : '');

        const defaultDelivery = createDeliveryBatch(
          {
            projectId,
            code: delCode,
            procurementBatchId: created.id,
            batchName: created.batchName,
            requiresInstallation: created.requiresInstallation !== false,
            deliveryDestinationType: resolvedDestType,
            hubLocationNote: defaultHubNote,
            locationNodeId: resolvedDestType === 'DIRECT_TO_SITE' ? defaultDestNodeId : null,
            assigneeId: created.assigneeId,
            senderContactName: driver?.contactName || '',
            senderContactPhone: driver?.phone || '',
            receiverContactName: receiver?.contactName || created.destinationContactName || '',
            receiverContactPhone: receiver?.phone || created.destinationContactPhone || '',
            plannedDeliveryAt: created.supplierPromisedAt || created.orderedAt || new Date().toISOString().slice(0, 10),
            status: 'scheduled',
            items: deliveryItems
          },
          {
            users: state.users,
            locations: state.locations,
            allocations: state.allocations,
            procurements: nextProcs,
            existingDeliveries: nextDeliveries
          }
        );
        nextDeliveries = [...nextDeliveries, defaultDelivery];
      }

      const nextAllocs = syncProjectAllocations(state.allocations, projectId, nextDeliveries, state.constructions || []);
      state = { ...state, procurements: nextProcs, deliveries: nextDeliveries, allocations: nextAllocs };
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
        allocations: state.allocations,
        products: state.products,
        locations: state.locations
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

    deleteProcurement(batchId) {
      const list = state.procurements || [];
      const current = list.find((b) => b.id === batchId);
      if (!current) {
        throw new Error(`Không tìm thấy đơn nhập mua "${batchId}".`);
      }
      const actor = getActiveActor();
      if (actor && actor.systemRole !== SYSTEM_ROLES.LEADER && (!current.createdBy || current.createdBy !== actor.id)) {
        throw new Error('Chỉ Admin hoặc người tạo đơn nhập mua mới được phép xóa.');
      }
      const nextProcs = list.filter((b) => b.id !== batchId);
      const referencedInStep3 = new Set((state.constructions || []).map((c) => c?.deliveryBatchId).filter(Boolean));
      const nextDeliveries = (state.deliveries || []).filter(
        (d) => !(d?.procurementBatchId === batchId && d.status !== 'delivered' && !referencedInStep3.has(d.id))
      );
      const nextAllocs = syncProjectAllocations(state.allocations, current.projectId, nextDeliveries, state.constructions || []);
      state = { ...state, procurements: nextProcs, deliveries: nextDeliveries, allocations: nextAllocs };
      persist();
      return { deleted: true, id: batchId };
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
      guardAction(PERMISSION_ACTIONS.CREATE_TASK);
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
      guardAction(PERMISSION_ACTIONS.EDIT_TASK, current);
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

    deleteDelivery(batchId) {
      const list = state.deliveries || [];
      const current = list.find((d) => d.id === batchId);
      if (!current) {
        throw new Error(`Không tìm thấy đợt giao nhận "${batchId}".`);
      }
      const actor = getActiveActor();
      if (actor && actor.systemRole !== SYSTEM_ROLES.LEADER && (!current.createdBy || current.createdBy !== actor.id)) {
        throw new Error('Chỉ Admin hoặc người tạo đợt giao nhận mới được phép xóa.');
      }
      const nextDeliveries = list.filter((d) => d.id !== batchId);
      const nextAllocs = syncProjectAllocations(state.allocations, current.projectId, nextDeliveries, state.constructions || []);
      state = { ...state, deliveries: nextDeliveries, allocations: nextAllocs };
      persist();
      return { deleted: true, id: batchId };
    },

    addDeliveryFile(batchId, fileInput) {
      const list = state.deliveries || [];
      const current = list.find((d) => d.id === batchId);
      if (!current) {
        throw new Error(`Không tìm thấy đợt giao nhận "${batchId}".`);
      }
      guardAction(PERMISSION_ACTIONS.UPLOAD_TASK_FILE, current);
      const updated = addDeliveryReceiptFile(current, fileInput, { users: state.users });
      state = { ...state, deliveries: list.map((d) => (d.id === batchId ? updated : d)) };
      persist();
      return updated;
    },

    addConstruction(projectId, input) {
      guardAction(PERMISSION_ACTIONS.CREATE_TASK);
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

    deleteConstruction(taskId) {
      const list = state.constructions || [];
      const current = list.find((c) => c.id === taskId);
      if (!current) {
        throw new Error(`Không tìm thấy phiếu thi công "${taskId}".`);
      }
      const actor = getActiveActor();
      if (actor && actor.systemRole !== SYSTEM_ROLES.LEADER && (!current.createdBy || current.createdBy !== actor.id)) {
        throw new Error('Chỉ Admin hoặc người tạo phiếu thi công mới được phép xóa.');
      }
      const nextConstructions = list.filter((c) => c.id !== taskId);
      const nextAllocs = syncProjectAllocations(state.allocations, current.projectId, state.deliveries || [], nextConstructions);
      state = { ...state, constructions: nextConstructions, allocations: nextAllocs };
      persist();
      return { deleted: true, id: taskId };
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
      const project = state.projects.find((p) => p.id === projectId);
      const sourceBidPackage = (state.bidPackages || []).find(
        (b) => b.id === project?.sourceBidPackageId || b.linkedProjectId === projectId
      ) || null;
      const existing = list.find((acc) => acc.projectId === projectId);
      if (existing) {
        if (!sourceBidPackage) {
          return existing;
        }
        const synced = syncBiddingDocumentsIntoAcceptance(existing, sourceBidPackage);
        if (JSON.stringify(synced.documents) !== JSON.stringify(existing.documents)) {
          state = { ...state, acceptances: list.map((a) => (a.projectId === projectId ? synced : a)) };
          persist();
        }
        return synced;
      }
      const created = initializeAcceptanceDossier(
        { projectId, assigneeId: null },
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
      const actor = getActiveActor();
      if (actor) {
        assertPermission(actor, PERMISSION_ACTIONS.EDIT_TASK, current);
      }
      const updated = uploadAcceptanceFile(current, docId, fileInput, { users: state.users, actor });
      state = { ...state, acceptances: (state.acceptances || []).map((a) => (a.projectId === projectId ? updated : a)) };
      persist();
      return updated;
    },

    updateAcceptanceDocStatus(projectId, docId, patch) {
      guardAction(PERMISSION_ACTIONS.APPROVE_DOCUMENT);
      const current = this.getOrInitAcceptance(projectId);
      const updated = updateAcceptanceDocumentStatus(current, docId, patch, { users: state.users });
      state = { ...state, acceptances: (state.acceptances || []).map((a) => (a.projectId === projectId ? updated : a)) };
      persist();
      return updated;
    },

    completeAcceptance(projectId) {
      guardAction(PERMISSION_ACTIONS.COMPLETE_ACCEPTANCE);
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

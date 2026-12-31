import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ServerCrash, RefreshCw, Wand2 } from 'lucide-react';
import { createDataStore } from './services/dataStore.js';
import {
  clearJwtToken,
  getJwtToken,
  setBackendLiveMode,
  setUnauthorizedHandler
} from './services/apiClient.js';
import { backendAdapter } from './services/backendAdapter.js';
import {
  buildRoutePath,
  navigateTo,
  parseRoute,
  resolveAuthorizedRoute
} from './utils/router.js';
import {
  getAccessibleBidPackages,
  getAccessibleProjects,
  isLeader as checkIsLeader
} from './domain/auth-rbac.js';
import Sidebar from './components/Layout/Sidebar.jsx';
import Topbar from './components/Layout/Topbar.jsx';
import FileViewerModal from './components/Common/FileViewerModal.jsx';
import { FileViewerProvider } from './contexts/FileViewerContext.jsx';
import { ConfirmProvider } from './contexts/ConfirmContext.jsx';
import { AuthProvider } from './contexts/AuthContext.jsx';
import { useToast } from './contexts/ToastContext.jsx';
import LoginPage from './pages/LoginPage.jsx';
import ForceChangePasswordModal from './components/Auth/ForceChangePasswordModal.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import PortfolioReportPage from './pages/PortfolioReportPage.jsx';
import FulfillmentPage from './pages/FulfillmentPage.jsx';
import OrderTrackingPage from './pages/OrderTrackingPage.jsx';
import ProductsPage from './pages/ProductsPage.jsx';
import LocationsPage from './pages/LocationsPage.jsx';
import PartnersPage from './pages/PartnersPage.jsx';
import UsersPage from './pages/UsersPage.jsx';
import BiddingPage from './pages/BiddingPage.jsx';
import ProjectTasksPage from './pages/ProjectTasksPage.jsx';
import DailyTasksPage from './pages/DailyTasksPage.jsx';
import DailyTicketsPage from './pages/DailyTicketsPage.jsx';
import MyDailyTasksPage from './pages/MyDailyTasksPage.jsx';
import DailyOverviewPage from './pages/DailyOverviewPage.jsx';
import DailyDocumentsPage from './pages/DailyDocumentsPage.jsx';
import ProjectDocumentsPage from './pages/ProjectDocumentsPage.jsx';
import ProjectsHubPage from './pages/ProjectsHubPage.jsx';
import WorkflowStepsSelector from './components/Common/WorkflowStepsSelector.jsx';
import {
  CONTRACT_ALLOWED_STEPS,
  RECORD_TYPES,
  WORKFLOW_STEP_CATALOG,
  getEnabledG1StepNumbers,
  getEnabledG2StepNumbers,
  normalizeRecordType,
  resolveDefaultG1Step
} from './domain/record-workflow.js';
import {
  buildUnifiedProjectEntities,
  filterProjectScopedTasks,
  resolveEntityContext
} from './utils/workspaceContext.js';
import { generateMonthlyCode } from './utils/codeGenerator.js';

const ACTIVE_TAB_STORAGE_KEY = 'yb04_active_tab_v1';
const ACTIVE_PROJECT_STORAGE_KEY = 'yb04_active_project_v1';
const ACTIVE_ENTITY_STORAGE_KEY = 'yb04_active_entity_v1';
const VALID_TABS = new Set([
  'projects_hub',
  'portfolio',
  'bidding',
  'documents',
  'daily_tasks',
  'daily_tickets',
  'my_daily_tasks',
  'daily_overview',
  'daily_documents',
  'dashboard',
  'tasks',
  'order_tracking',
  'fulfillment',
  'locations',
  'products',
  'partners',
  'users'
]);

function normalizeRouteTab(tab) {
  return tab === 'my_tasks' ? 'tasks' : tab;
}

function resolveTaskScopeFilterKey(projectId, bidPackages = [], projects = []) {
  if (!projectId) return 'ALL';
  const linkedBid = bidPackages.find((b) => b && b.linkedProjectId === projectId);
  if (linkedBid) return `bid:${linkedBid.id}`;
  const proj = projects.find((p) => p && p.id === projectId);
  if (proj?.sourceBidPackageId) return `bid:${proj.sourceBidPackageId}`;
  return `proj:${projectId}`;
}

function readStoredValue(key, fallback = '') {
  if (typeof window === 'undefined') return fallback;
  try {
    return window.localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

function writeStoredValue(key, value) {
  if (typeof window === 'undefined') return;
  try {
    if (value) {
      window.localStorage.setItem(key, value);
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}

export default function App() {
  const isTestEnv = Boolean(import.meta.env?.MODE === 'test' || import.meta.env?.VITEST);
  const store = useMemo(() => createDataStore({ empty: !isTestEnv }), [isTestEnv]);
  const [dataVersion, setVersion] = useState(0);
  const refresh = () => setVersion((v) => v + 1);

  const state = store.getState();
  const currentUser = store.getCurrentUser();
  const leaderMode = checkIsLeader(currentUser);
  const [backendMode, setBackendMode] = useState(isTestEnv ? 'offline' : 'checking');
  const [notifications, setNotifications] = useState([]);
  const [popupNotif, setPopupNotif] = useState(null);
  const popupTimerRef = useRef(null);
  const accessibleProjects = currentUser
    ? (backendMode === 'live' ? (state.projects || []) : getAccessibleProjects(currentUser, state))
    : [];
  const accessibleBidPackages = currentUser
    ? (backendMode === 'live' ? (state.bidPackages || []) : getAccessibleBidPackages(currentUser, state))
    : [];

  const initialRoute = useMemo(() => {
    if (isTestEnv || typeof window === 'undefined') {
      return { tab: 'dashboard', projectId: '' };
    }
    return parseRoute(window.location.pathname);
  }, [isTestEnv]);

  const [activeProjectId, setActiveProjectId] = useState(() => {
    if (initialRoute.projectId) return initialRoute.projectId;
    const saved = readStoredValue(ACTIVE_PROJECT_STORAGE_KEY, '');
    if (saved && accessibleProjects.some((p) => p.id === saved)) {
      return saved;
    }
    return accessibleProjects[0]?.id || state.projects[0]?.id || '';
  });
  const [activeEntityKey, setActiveEntityKey] = useState(() => (
    isTestEnv ? '' : readStoredValue(ACTIVE_ENTITY_STORAGE_KEY, '')
  ));
  const [activeTab, setActiveTab] = useState(() => {
    if (!isTestEnv && initialRoute.tab && initialRoute.tab !== 'login') {
      const normalized = normalizeRouteTab(initialRoute.tab);
      return VALID_TABS.has(normalized) ? normalized : 'projects_hub';
    }
    const fallback = isTestEnv ? 'dashboard' : 'projects_hub';
    const saved = normalizeRouteTab(readStoredValue(ACTIVE_TAB_STORAGE_KEY, fallback));
    return VALID_TABS.has(saved) ? saved : fallback;
  });
  const [tasksInitialEntityFilter, setTasksInitialEntityFilter] = useState(() => (
    !isTestEnv && normalizeRouteTab(initialRoute.tab) === 'tasks' && initialRoute.projectId
      ? `proj:${initialRoute.projectId}`
      : 'ALL'
  ));
  const [searchQuery, setSearchQuery] = useState('');
  const { showToast } = useToast();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [viewingFile, setViewingFile] = useState(null);
  const [showNewProject, setShowNewProject] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [editProjectForm, setEditProjectForm] = useState({
    code: '',
    name: '',
    leaderId: '',
    totalBudget: 0,
    externalCostBudget: 0,
    description: ''
  });
  const [serverOverviewReport, setServerOverviewReport] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [workspaceTasksData, setWorkspaceTasksData] = useState(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [projectDocuments, setProjectDocuments] = useState([]);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [biddingJump, setBiddingJump] = useState({ bidId: null, step: null, stamp: 0 });
  const [fulfillmentJump, setFulfillmentJump] = useState({ step: 1, targetId: '', stamp: 0 });
  const [newProjectForm, setNewProjectForm] = useState({
    recordType: RECORD_TYPES.PROJECT,
    enabledSteps: [...CONTRACT_ALLOWED_STEPS],
    sourceBidPackageId: '',
    code: '',
    name: '',
    leaderId: state.users[0]?.id || '',
    totalBudget: 0,
    externalCostBudget: 0,
    description: ''
  });

  const loadCoreShell = useCallback(async (authenticatedUser = null) => {
    if (authenticatedUser) {
      store.setAuthenticatedUser(authenticatedUser);
    }
    const [projects, users, bidPackages] = await Promise.all([
      backendAdapter.fetchProjects(),
      backendAdapter.fetchUsers(),
      backendAdapter.fetchBidPackages().catch(() => [])
    ]);
    const nextState = store.mergeSlice({ projects, users, bidPackages });
    refresh();
    return nextState;
  }, [store]);

  const inFlightRouteRef = useRef(new Map());

  const loadRouteData = useCallback(async (tab, projectId) => {
    const routeKey = `${tab}:${projectId || ''}`;
    if (inFlightRouteRef.current.has(routeKey)) {
      return inFlightRouteRef.current.get(routeKey);
    }

    const task = (async () => {
      if (tab === 'projects_hub') {
        const [projects, bidPackages] = await Promise.all([
          backendAdapter.fetchProjects(),
          backendAdapter.fetchBidPackages()
        ]);
        store.mergeSlice({ projects, bidPackages });
        refresh();
        return;
      }
      if (tab === 'bidding') {
        const bidPackages = await backendAdapter.fetchBidPackages();
        store.mergeSlice({ bidPackages });
        refresh();
        return;
      }
      if (tab === 'partners') {
        const partners = await backendAdapter.fetchPartners();
        store.mergeSlice({ partners });
        refresh();
        return;
      }
      if (tab === 'products') {
        const products = await backendAdapter.fetchProducts();
        store.mergeSlice({ products });
        refresh();
        return;
      }
      if (tab === 'users') {
        const workspace = await backendAdapter.fetchUsersWorkspace();
        store.mergeSlice({
          users: workspace.users,
          projects: workspace.projects,
          procurements: workspace.procurements,
          deliveries: workspace.deliveries,
          constructions: workspace.constructions,
          acceptances: workspace.acceptances,
          projectTasks: workspace.projectTasks
        });
        refresh();
        return;
      }
      if (tab === 'tasks') {
        setWorkspaceLoading(true);
        try {
          const [ws, bids, fulfillmentWs] = await Promise.all([
            backendAdapter.fetchWorkspaceTasks(),
            backendAdapter.fetchBidPackages(),
            projectId ? backendAdapter.fetchFulfillmentWorkspace(projectId).catch(() => null) : Promise.resolve(null)
          ]);
          setWorkspaceTasksData(ws);
          store.mergeSlice({
            bidPackages: bids,
            ...(fulfillmentWs ? {
              projectId,
              procurements: fulfillmentWs.procurements,
              deliveries: fulfillmentWs.deliveries,
              constructions: fulfillmentWs.constructions,
              acceptance: fulfillmentWs.acceptance,
              locations: fulfillmentWs.locations,
              partners: fulfillmentWs.partners
            } : {})
          });
          refresh();
        } finally {
          setWorkspaceLoading(false);
        }
        return;
      }
      if (tab === 'daily_tickets' || tab === 'daily_tasks' || tab === 'my_daily_tasks' || tab === 'daily_overview' || tab === 'daily_documents') {
        const [dailyTasks, dailyTickets] = await Promise.all([
          backendAdapter.fetchDailyTasks(),
          backendAdapter.fetchDailyTickets().catch(() => [])
        ]);
        store.mergeSlice({ dailyTasks, dailyTickets });
        refresh();
        return;
      }
      if (tab === 'documents') {
        setDocumentsLoading(true);
        try {
          const [docs, bids] = await Promise.all([
            backendAdapter.fetchProjectDocuments(),
            backendAdapter.fetchBidPackages()
          ]);
          setProjectDocuments(Array.isArray(docs) ? docs : []);
          store.mergeSlice({ bidPackages: bids });
          refresh();
        } finally {
          setDocumentsLoading(false);
        }
        return;
      }
      if (tab === 'portfolio') {
        return;
      }
      if (!projectId) {
        return;
      }
      if (tab === 'dashboard') {
        const [locations, allocations, procurements] = await Promise.all([
          backendAdapter.fetchLocations(projectId),
          backendAdapter.fetchAllocations(projectId),
          backendAdapter.fetchProcurements(projectId)
        ]);
        store.mergeSlice({ projectId, locations, allocations, procurements });
        refresh();
        return;
      }
      if (tab === 'fulfillment' || tab === 'order_tracking') {
        const workspace = await backendAdapter.fetchFulfillmentWorkspace(projectId);
        store.mergeSlice({
          projectId,
          procurements: workspace.procurements,
          deliveries: workspace.deliveries,
          constructions: workspace.constructions,
          acceptance: workspace.acceptance,
          allocations: workspace.allocations,
          projectTasks: workspace.projectTasks,
          locations: workspace.locations,
          partners: workspace.partners,
          products: workspace.products
        });
        refresh();
        return;
      }
      if (tab === 'locations') {
        const [locations, allocations, products, deliveries, constructions] = await Promise.all([
          backendAdapter.fetchLocations(projectId),
          backendAdapter.fetchAllocations(projectId),
          backendAdapter.fetchProducts(),
          backendAdapter.fetchDeliveries(projectId),
          backendAdapter.fetchConstructions(projectId)
        ]);
        store.mergeSlice({ projectId, locations, allocations, products, deliveries, constructions });
        refresh();
      }
    })();

    inFlightRouteRef.current.set(routeKey, task);
    try {
      return await task;
    } finally {
      inFlightRouteRef.current.delete(routeKey);
    }
  }, [store]);

  const syncFromBackend = useCallback(async (authenticatedUser = null) => {
    const nextState = await loadCoreShell(authenticatedUser);
    return nextState;
  }, [loadCoreShell]);

  useEffect(() => {
    writeStoredValue(ACTIVE_TAB_STORAGE_KEY, activeTab);
  }, [activeTab]);

  useEffect(() => {
    writeStoredValue(ACTIVE_PROJECT_STORAGE_KEY, activeProjectId);
  }, [activeProjectId]);

  useEffect(() => {
    if (isTestEnv || typeof window === 'undefined') return undefined;
    const handlePopState = () => {
      const parsed = parseRoute(window.location.pathname);
      if (parsed.tab === 'login') return;
      const normalizedTab = normalizeRouteTab(parsed.tab);
      if (VALID_TABS.has(normalizedTab)) {
        setActiveTab(normalizedTab);
      }
      if (parsed.projectId) {
        setActiveProjectId(parsed.projectId);
        if (normalizedTab === 'tasks') {
          setTasksInitialEntityFilter(
            resolveTaskScopeFilterKey(parsed.projectId, state.bidPackages, state.projects)
          );
        }
      } else if (normalizedTab === 'tasks') {
        setTasksInitialEntityFilter('ALL');
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [isTestEnv]);

  const connectToBackend = useCallback(async () => {
    if (isTestEnv) {
      setBackendLiveMode(false);
      setBackendMode('offline');
      return;
    }
    setBackendMode('checking');
    const alive = await backendAdapter.checkHealth();
    if (!alive) {
      setBackendLiveMode(false);
      setBackendMode('unavailable');
      return;
    }

    setBackendLiveMode(true);
    setBackendMode('live');

    const savedToken = getJwtToken();
    if (!savedToken) {
      store.logout();
      navigateTo('/login', { replace: true });
      refresh();
      return;
    }

    try {
      const me = await backendAdapter.fetchMe();
      const nextState = await loadCoreShell(me);
      const nextProjects = nextState.projects || [];
      setActiveProjectId((prev) => (
        nextProjects.some((p) => p.id === prev) ? prev : (nextProjects[0]?.id || '')
      ));
    } catch {
      clearJwtToken();
      store.logout();
      navigateTo('/login', { replace: true });
      refresh();
    }
  }, [isTestEnv, store, loadCoreShell]);

  useEffect(() => {
    connectToBackend();
  }, [connectToBackend]);

  useEffect(() => {
    setUnauthorizedHandler((msg) => {
      store.logout();
      setShowNewProject(false);
      setViewingFile(null);
      refresh();
      if (msg) {
        showToast(msg, 'error');
      }
    });
    return () => setUnauthorizedHandler(null);
  }, []);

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

  const getNextProjectCode = () => {
    const existingCodes = [
      ...(state.projects || []).map((p) => p?.code),
      ...(state.bidPackages || []).map((b) => b?.code)
    ].filter(Boolean);
    return generateMonthlyCode('DA', existingCodes);
  };

  const applyBidPackageToProjectForm = (bidId) => {
    const pkg = signedAvailableBids.find((b) => b.id === bidId);
    if (!pkg) {
      setNewProjectForm((prev) => ({
        ...prev,
        sourceBidPackageId: '',
        code: getNextProjectCode(),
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

  const handleOpenNewProjectModal = async (initialType = RECORD_TYPES.PROJECT) => {
    const resolvedType = normalizeRecordType(initialType);
    let latestProjects = state.projects || [];
    let latestBids = state.bidPackages || [];
    if (backendMode === 'live') {
      try {
        const [fetchedBids, fetchedProjects] = await Promise.all([
          backendAdapter.fetchBidPackages(),
          backendAdapter.fetchProjects()
        ]);
        const nextState = store.mergeSlice({ bidPackages: fetchedBids, projects: fetchedProjects });
        latestProjects = nextState.projects || latestProjects;
        latestBids = nextState.bidPackages || latestBids;
        refresh();
      } catch {
        // Keep current list on transient error
      }
    }
    setNewProjectForm({
      recordType: resolvedType,
      enabledSteps: [...CONTRACT_ALLOWED_STEPS],
      sourceBidPackageId: '',
      code: '',
      name: '',
      leaderId: currentUser?.id || state.users[0]?.id || '',
      totalBudget: 0,
      externalCostBudget: 0,
      description: ''
    });
    setShowNewProject(true);
  };

  const entityLinkedProject = (() => {
    if (!activeEntityKey) return null;
    if (activeEntityKey.startsWith('proj:')) {
      const pid = activeEntityKey.slice(5);
      return accessibleProjects.find((p) => p.id === pid) || null;
    }
    if (activeEntityKey.startsWith('bid:')) {
      const bidId = activeEntityKey.slice(4);
      const bid = (state.bidPackages || []).find((b) => b.id === bidId);
      return (
        accessibleProjects.find((p) => p.sourceBidPackageId === bidId || (bid?.convertedProjectId && p.id === bid.convertedProjectId)) ||
        null
      );
    }
    return null;
  })();
  const activeProject = entityLinkedProject || accessibleProjects.find((p) => p.id === activeProjectId) || accessibleProjects[0] || null;
  const effectiveTab = !leaderMode && ['portfolio', 'users'].includes(activeTab)
    ? 'dashboard'
    : (activeTab === 'allocations' ? 'fulfillment' : activeTab);
  const projectAllocations = state.allocations.filter((a) => a.projectId === activeProject?.id);
  const projectProcurements = (state.procurements || []).filter((p) => p.projectId === activeProject?.id);
  const projectDeliveries = (state.deliveries || []).filter((d) => d.projectId === activeProject?.id);
  const projectConstructions = (state.constructions || []).filter((c) => c.projectId === activeProject?.id);
  const projectTasksList = (state.projectTasks || []).filter(
    (t) =>
      t &&
      (t.projectId === activeProject?.id ||
        (activeProject?.sourceBidPackageId && t.bidPackageId === activeProject.sourceBidPackageId))
  );
  const projectAcceptance = activeProject
    ? (backendMode === 'live'
      ? (state.acceptances || []).find((a) => a.projectId === activeProject.id) || null
      : store.getOrInitAcceptance(activeProject.id))
    : null;

  const currentUserId = currentUser?.id || '';

  // Sync URL with current authenticated route (HTML5 History API)
  useEffect(() => {
    if (isTestEnv || backendMode !== 'live') return;
    if (!currentUserId) {
      navigateTo('/login', { replace: true });
      return;
    }
    const resolved = resolveAuthorizedRoute(
      { tab: activeTab, projectId: activeProject?.id || '' },
      leaderMode,
      accessibleProjects[0]?.id || ''
    );
    const targetPath = buildRoutePath(resolved);
    navigateTo(targetPath, { replace: false });
  }, [isTestEnv, backendMode, currentUserId, activeTab, activeProject?.id, leaderMode, accessibleProjects.length]);

  // Fetch per-route REST APIs whenever user navigates to a tab or switches project
  useEffect(() => {
    if (backendMode !== 'live' || !currentUserId) return;
    loadRouteData(effectiveTab, activeProject?.id || '').catch(() => { });
  }, [backendMode, currentUserId, effectiveTab, activeProject?.id, loadRouteData]);

  // Realtime SSE notifications stream + fallback polling & initial list
  useEffect(() => {
    if (isTestEnv || backendMode !== 'live' || !currentUserId) {
      setNotifications([]);
      return undefined;
    }
    let active = true;
    const seenIds = new Set();
    let initialLoaded = false;

    const normalizeNotif = (item) => {
      if (!item || !item.id) return null;
      const isRead = Boolean(item.isRead ?? item.read);
      return { ...item, isRead, read: isRead };
    };

    const showNotifPopup = (notif) => {
      if (!notif) return;
      setPopupNotif(notif);
      if (popupTimerRef.current) clearTimeout(popupTimerRef.current);
      popupTimerRef.current = setTimeout(() => {
        setPopupNotif(null);
      }, 10000);
    };

    const syncNotifications = async () => {
      try {
        const res = await backendAdapter.fetchNotifications();
        if (!active) return;
        const rawItems = Array.isArray(res?.items) ? res.items : Array.isArray(res) ? res : [];
        const normalized = rawItems.map(normalizeNotif).filter(Boolean);
        setNotifications(normalized);
        if (!initialLoaded) {
          normalized.forEach((item) => seenIds.add(item.id));
          initialLoaded = true;
        } else {
          const newestUnread = normalized.find((item) => !item.read && !seenIds.has(item.id));
          normalized.forEach((item) => seenIds.add(item.id));
          if (newestUnread) {
            showNotifPopup(newestUnread);
          }
        }
      } catch {
        // Ignore transient polling failure
      }
    };

    syncNotifications();
    const pollTimer = setInterval(syncNotifications, 20000);

    const token = getJwtToken();
    if (!token || typeof EventSource === 'undefined') {
      return () => {
        active = false;
        clearInterval(pollTimer);
      };
    }

    const es = new EventSource(`/api/notifications/stream?token=${encodeURIComponent(token)}`);
    const onNotif = (event) => {
      try {
        const parsed = normalizeNotif(JSON.parse(event.data));
        if (!parsed) return;
        seenIds.add(parsed.id);
        setNotifications((prev) => {
          const filtered = prev.filter((item) => item.id !== parsed.id);
          return [parsed, ...filtered].slice(0, 50);
        });
        showNotifPopup(parsed);
      } catch {
        // Ignore malformed SSE payload
      }
    };
    es.addEventListener('notification', onNotif);
    return () => {
      active = false;
      clearInterval(pollTimer);
      es.removeEventListener('notification', onNotif);
      es.close();
      if (popupTimerRef.current) clearTimeout(popupTimerRef.current);
    };
  }, [isTestEnv, backendMode, currentUserId]);

  useEffect(() => {
    if (backendMode !== 'live' || !currentUserId || !activeProject?.id) {
      setServerOverviewReport(null);
      return;
    }
    if (effectiveTab !== 'dashboard') {
      return;
    }
    let active = true;
    const loadOverview = () => {
      setOverviewLoading(true);
      backendAdapter
        .fetchProjectOverviewReport(activeProject.id)
        .then((data) => {
          if (active) {
            setServerOverviewReport(data);
            setOverviewLoading(false);
          }
        })
        .catch(() => {
          if (active) setOverviewLoading(false);
        });
    };

    loadOverview();
    const timer = setInterval(loadOverview, 10000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [backendMode, currentUserId, activeProject?.id, effectiveTab, dataVersion]);

  const handleGetPortfolioReport = useCallback(
    (filters) => (
      backendMode === 'live'
        ? backendAdapter.fetchPortfolioReport(filters)
        : store.getPortfolioReport(filters)
    ),
    [backendMode, store]
  );

  const projectOverviewReport = backendMode === 'live'
    ? serverOverviewReport
    : (activeProject ? store.getProjectOverviewReport(activeProject.id, { now: '2026-12-16T10:00:00+07:00' }) : null);

  const notify = (message, type = 'success') => {
    showToast(message, type);
  };

  const applyResolvedSync = async (resolved, syncMode = 'route') => {
    if (backendMode !== 'live') {
      refresh();
      return;
    }
    if (typeof syncMode === 'string' && syncMode.startsWith('upsert:')) {
      const collection = syncMode.slice('upsert:'.length);
      if (Array.isArray(resolved)) {
        for (const item of resolved) {
          store.upsertEntity(collection, item);
        }
        refresh();
        return;
      }
      if (resolved && typeof resolved === 'object' && resolved.id) {
        store.upsertEntity(collection, resolved);
        refresh();
        return;
      }
    }
    await loadRouteData(effectiveTab, activeProject?.id || '');
  };

  const runAction = (fn, successMsg, options = {}) => {
    const fallbackErr = typeof options === 'string' ? options : (options.fallbackErr || 'Thao tác không hợp lệ.');
    const syncMode = typeof options === 'object' && options?.sync ? options.sync : 'route';
    try {
      const result = fn();
      if (result && typeof result.then === 'function') {
        return result
          .then(async (resolved) => {
            await applyResolvedSync(resolved, syncMode);
            if (successMsg) notify(successMsg);
            return resolved;
          })
          .catch((err) => {
            notify(err?.message || fallbackErr, 'error');
            throw err;
          });
      }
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
      if (result && typeof result.then === 'function') {
        return result
          .then(async (resolved) => {
            if (backendMode === 'live') {
              const syncWorkspaceScope = (bidPkg, proj) => {
                setWorkspaceTasksData((prev) => {
                  if (!prev || typeof prev !== 'object') return prev;
                  const prevScopes = prev.scopes || {};
                  let nextBids = Array.isArray(prevScopes.bidPackages) ? prevScopes.bidPackages : prev.bidPackages;
                  let nextProjects = Array.isArray(prevScopes.projects) ? prevScopes.projects : prev.projects;
                  if (bidPkg && Array.isArray(nextBids)) {
                    const exists = nextBids.some((b) => b.id === bidPkg.id);
                    nextBids = exists
                      ? nextBids.map((b) => (b.id === bidPkg.id ? { ...b, ...bidPkg } : b))
                      : [...nextBids, bidPkg];
                  }
                  if (proj && Array.isArray(nextProjects)) {
                    const exists = nextProjects.some((p) => p.id === proj.id);
                    nextProjects = exists
                      ? nextProjects.map((p) => (p.id === proj.id ? { ...p, ...proj } : p))
                      : [...nextProjects, proj];
                  }
                  return {
                    ...prev,
                    ...(Array.isArray(nextBids) ? { bidPackages: nextBids } : {}),
                    ...(Array.isArray(nextProjects) ? { projects: nextProjects } : {}),
                    scopes: {
                      ...prevScopes,
                      ...(Array.isArray(nextBids) ? { bidPackages: nextBids } : {}),
                      ...(Array.isArray(nextProjects) ? { projects: nextProjects } : {})
                    }
                  };
                });
              };
              if (resolved?.bidPackage && resolved?.project) {
                store.upsertEntity('bidPackages', resolved.bidPackage);
                store.upsertEntity('projects', resolved.project);
                syncWorkspaceScope(resolved.bidPackage, resolved.project);
                const freshTasks = await backendAdapter.fetchProjectTasks(resolved.project.id).catch(() => null);
                if (Array.isArray(freshTasks)) {
                  store.mergeSlice({ projectId: resolved.project.id, projectTasks: freshTasks });
                }
                refresh();
              } else if (resolved?.id) {
                store.upsertEntity('bidPackages', resolved);
                syncWorkspaceScope(resolved, null);
                const hasCachedBidTasks = (store.getState().projectTasks || []).some(
                  (t) => t && t.bidPackageId === resolved.id
                );
                if (!hasCachedBidTasks) {
                  const bidTasks = await backendAdapter.fetchBidTasks(resolved.id).catch(() => null);
                  if (Array.isArray(bidTasks)) {
                    store.mergeSlice({ bidPackageId: resolved.id, projectTasks: bidTasks });
                  }
                }
                refresh();
              } else {
                await loadRouteData('bidding', '');
              }
            } else {
              refresh();
            }
            if (successMsg) notify(successMsg);
            return resolved;
          })
          .catch((err) => {
            notify(err?.message || 'Thao tác gói thầu không hợp lệ.', 'error');
            return null;
          });
      }
      refresh();
      if (successMsg) notify(successMsg);
      return result;
    } catch (err) {
      notify(err?.message || 'Thao tác gói thầu không hợp lệ.', 'error');
      return null;
    }
  };

  const runBidTaskMutation = async (bidId, fn, successMsg) => {
    try {
      const resolved = await fn();
      if (backendMode === 'live') {
        const freshTasks = await backendAdapter.fetchBidTasks(bidId);
        store.mergeSlice({ bidPackageId: bidId, projectTasks: freshTasks });
      }
      refresh();
      if (successMsg) notify(successMsg);
      return resolved;
    } catch (err) {
      notify(err?.message || 'Thao tác đầu việc gói thầu không thành công.', 'error');
      throw err;
    }
  };

  const reloadWorkspaceTasks = async () => {
    if (backendMode !== 'live') {
      refresh();
      return;
    }
    setWorkspaceLoading(true);
    try {
      const ws = await backendAdapter.fetchWorkspaceTasks();
      setWorkspaceTasksData(ws);
      refresh();
    } finally {
      setWorkspaceLoading(false);
    }
  };

  const runUnifiedTaskAction = async (target, actions, successMsg) => {
    try {
      if (!target?.projectId && !target?.bidPackageId) {
        throw new Error('Chưa xác định được Gói thầu hoặc Dự án đích.');
      }
      const result = target?.projectId
        ? await actions.onProject(target.projectId)
        : await actions.onBid(target?.bidPackageId);
      if (backendMode === 'live') {
        await reloadWorkspaceTasks();
      } else {
        refresh();
      }
      if (successMsg) notify(successMsg);
      return result;
    } catch (err) {
      notify(err?.message || 'Thao tác đầu việc không thành công.', 'error');
      throw err;
    }
  };

  const workspaceProjectsRaw = workspaceTasksData?.scopes?.projects || workspaceTasksData?.projects;
  const workspaceBidsRaw = workspaceTasksData?.scopes?.bidPackages || workspaceTasksData?.bidPackages;
  const unifiedWorkspaceTasks = backendMode === 'live'
    ? (workspaceTasksData?.tasks || [])
    : (state.projectTasks || []);
  const unifiedWorkspaceProjects = (backendMode === 'live' && Array.isArray(workspaceProjectsRaw))
    ? workspaceProjectsRaw
    : accessibleProjects;
  const unifiedWorkspaceBids = (backendMode === 'live' && Array.isArray(workspaceBidsRaw))
    ? workspaceBidsRaw
    : accessibleBidPackages;

  const handleCreateProject = async (e) => {
    e.preventDefault();
    try {
      const recordType = normalizeRecordType(newProjectForm.recordType);
      const isContract = recordType === RECORD_TYPES.CONTRACT;
      const contractSteps = isContract ? newProjectForm.enabledSteps : null;
      const g1EnabledForContract = isContract
        ? getEnabledG1StepNumbers({ recordType, enabledSteps: contractSteps })
        : [1, 2, 3, 4];

      if (isContract && g1EnabledForContract.length === 0) {
        const payload = {
          code: newProjectForm.code,
          name: newProjectForm.name,
          leaderId: newProjectForm.leaderId || currentUser?.id,
          totalBudget: Number(newProjectForm.totalBudget || 0),
          externalCostBudget: Number(newProjectForm.externalCostBudget || 0),
          description: newProjectForm.description,
          sourceBidPackageId: null,
          recordType: RECORD_TYPES.CONTRACT,
          enabledSteps: contractSteps
        };
        const created = backendMode === 'live'
          ? await backendAdapter.createProject(payload)
          : store.addProject(payload);
        if (backendMode === 'live') {
          await syncFromBackend();
        }
        setActiveProjectId(created.id);
        setActiveEntityKey(`proj:${created.id}`);
        writeStoredValue(ACTIVE_ENTITY_STORAGE_KEY, `proj:${created.id}`);
        setActiveTab('fulfillment');
        setShowNewProject(false);
        setNewProjectForm({
          recordType: RECORD_TYPES.PROJECT,
          enabledSteps: [...CONTRACT_ALLOWED_STEPS],
          sourceBidPackageId: '',
          code: '',
          name: '',
          leaderId: state.users[0]?.id || '',
          totalBudget: 0,
          externalCostBudget: 0,
          description: ''
        });
        refresh();
        notify(`Đã tạo hợp đồng "${created.name}" trực tiếp tại GĐ2 (Triển khai).`);
        return;
      }

      if (!newProjectForm.sourceBidPackageId) {
        const bidPayload = {
          code: newProjectForm.code,
          baseName: newProjectForm.name,
          step1AssigneeId: newProjectForm.leaderId || currentUser?.id,
          createdBy: currentUser?.id,
          recordType,
          ...(isContract ? { enabledSteps: contractSteps } : {})
        };
        const createdBid = backendMode === 'live'
          ? await backendAdapter.createBidPackage(bidPayload)
          : store.addBidPackage(bidPayload);
        if (backendMode === 'live') {
          await syncFromBackend();
          setWorkspaceTasksData((prev) => {
            if (!prev) return prev;
            const prevBids = Array.isArray(prev?.scopes?.bidPackages) ? prev.scopes.bidPackages : [];
            const nextBids = prevBids.some((b) => b?.id === createdBid.id)
              ? prevBids
              : [...prevBids, createdBid];
            return {
              ...prev,
              scopes: {
                ...(prev.scopes || {}),
                bidPackages: nextBids
              }
            };
          });
        }
        const initialStep = resolveDefaultG1Step(createdBid);
        setActiveEntityKey(`bid:${createdBid.id}`);
        writeStoredValue(ACTIVE_ENTITY_STORAGE_KEY, `bid:${createdBid.id}`);
        setBiddingJump({ bidId: createdBid.id, step: initialStep, stamp: Date.now() });
        setActiveTab('bidding');
        setShowNewProject(false);
        setNewProjectForm({
          recordType: RECORD_TYPES.PROJECT,
          enabledSteps: [...CONTRACT_ALLOWED_STEPS],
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
          isContract
            ? `Đã tạo hợp đồng "${createdBid.displayName || newProjectForm.name}" (${contractSteps.length} bước áp dụng).`
            : `Đã tạo dự án "${createdBid.displayName || newProjectForm.name}" ở GĐ1 (Đấu thầu 4 bước).`
        );
        return;
      }

      const payload = {
        ...newProjectForm,
        recordType,
        ...(isContract ? { enabledSteps: contractSteps } : {}),
        sourceBidPackageId: newProjectForm.sourceBidPackageId || null,
        totalBudget: Number(newProjectForm.totalBudget || 0),
        externalCostBudget: Number(newProjectForm.externalCostBudget || 0)
      };
      const created = backendMode === 'live'
        ? await backendAdapter.createProject(payload)
        : store.addProject(payload);
      if (backendMode === 'live') {
        await syncFromBackend();
        setWorkspaceTasksData((prev) => {
          if (!prev) return prev;
          const prevProjects = Array.isArray(prev?.scopes?.projects) ? prev.scopes.projects : [];
          const nextProjects = prevProjects.some((p) => p?.id === created.id)
            ? prevProjects
            : [...prevProjects, created];
          return {
            ...prev,
            scopes: {
              ...(prev.scopes || {}),
              projects: nextProjects
            }
          };
        });
      }
      setActiveProjectId(created.id);
      setActiveEntityKey(`proj:${created.id}`);
      writeStoredValue(ACTIVE_ENTITY_STORAGE_KEY, `proj:${created.id}`);
      setActiveTab('fulfillment');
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
          ? `Đã tạo dự án "${created.name}" và tự động kế thừa tài liệu & hợp đồng Đấu thầu.`
          : `Đã tạo dự án "${created.name}".`
      );
    } catch (err) {
      notify(err.message || 'Không thể tạo dự án.', 'error');
    }
  };

  const handleOpenEditProject = (project) => {
    if (!project?.id) return;
    setEditingProject(project);
    setEditProjectForm({
      code: project.code || '',
      name: project.name || '',
      leaderId: project.leaderId || currentUser?.id || state.users[0]?.id || '',
      totalBudget: Number(project.totalBudget || 0),
      externalCostBudget: Number(project.externalCostBudget || 0),
      description: project.description || ''
    });
  };

  const handleSaveEditProject = async (e) => {
    e.preventDefault();
    if (!editingProject?.id) return;
    try {
      const patch = {
        code: editProjectForm.code,
        name: editProjectForm.name,
        leaderId: editProjectForm.leaderId,
        totalBudget: Number(editProjectForm.totalBudget || 0),
        externalCostBudget: Number(editProjectForm.externalCostBudget || 0),
        description: editProjectForm.description
      };
      const updated = backendMode === 'live'
        ? await backendAdapter.updateProject(editingProject.id, patch)
        : store.editProject(editingProject.id, patch);
      if (backendMode === 'live') {
        await syncFromBackend();
        setWorkspaceTasksData((prev) => {
          if (!prev?.scopes?.projects) return prev;
          return {
            ...prev,
            scopes: {
              ...prev.scopes,
              projects: prev.scopes.projects.map((p) => (p?.id === updated.id ? { ...p, ...updated } : p))
            }
          };
        });
      }
      setEditingProject(null);
      refresh();
      notify(`Đã cập nhật dự án "${updated?.name || editProjectForm.name}".`);
    } catch (err) {
      notify(err.message || 'Không thể cập nhật dự án.', 'error');
    }
  };

  const handleDeleteProject = async (projectId) => {
    try {
      if (backendMode === 'live') {
        await backendAdapter.deleteProject(projectId);
        await syncFromBackend();
        setWorkspaceTasksData((prev) => {
          if (!prev?.scopes?.projects) return prev;
          return {
            ...prev,
            scopes: {
              ...prev.scopes,
              projects: prev.scopes.projects.filter((p) => p?.id !== projectId)
            }
          };
        });
      } else if (typeof store.removeProject === 'function') {
        store.removeProject(projectId);
      }
      if (activeEntityKey === `proj:${projectId}` || activeProjectId === projectId) {
        setActiveEntityKey('');
        writeStoredValue(ACTIVE_ENTITY_STORAGE_KEY, '');
        setActiveProjectId('');
        setActiveTab('projects_hub');
      }
      refresh();
      notify('Đã xóa dự án thành công.');
    } catch (err) {
      notify(err.message || 'Không thể xóa dự án.', 'error');
    }
  };

  const handleDeleteBidPackage = async (bidPackageId) => {
    try {
      if (backendMode === 'live') {
        await backendAdapter.deleteBidPackage(bidPackageId);
        await syncFromBackend();
        setWorkspaceTasksData((prev) => {
          if (!prev?.scopes?.bidPackages) return prev;
          return {
            ...prev,
            scopes: {
              ...prev.scopes,
              bidPackages: prev.scopes.bidPackages.filter((b) => b?.id !== bidPackageId)
            }
          };
        });
      } else if (typeof store.removeBidPackage === 'function') {
        store.removeBidPackage(bidPackageId);
      }
      if (activeEntityKey === `bid:${bidPackageId}`) {
        setActiveEntityKey('');
        writeStoredValue(ACTIVE_ENTITY_STORAGE_KEY, '');
        setActiveTab('projects_hub');
      }
      refresh();
      notify('Đã xóa gói thầu thành công.');
    } catch (err) {
      notify(err.message || 'Không thể xóa gói thầu.', 'error');
    }
  };

  const handleDeleteEntity = async (target) => {
    if (target && typeof target === 'object') {
      if (target.projectId) {
        return handleDeleteProject(target.projectId);
      }
      if (target.bidPackageId) {
        return handleDeleteBidPackage(target.bidPackageId);
      }
      return undefined;
    }
    if (typeof target === 'string' && target) {
      return handleDeleteProject(target);
    }
    return undefined;
  };

  const handleLogin = async (identifier, password, remember = true) => {
    if (backendMode === 'live') {
      const res = await backendAdapter.login(identifier, password, remember);
      const nextState = await syncFromBackend(res.user);
      const nextProjects = nextState.projects || [];
      setActiveProjectId(nextProjects[0]?.id || '');
      setActiveEntityKey('');
      writeStoredValue(ACTIVE_ENTITY_STORAGE_KEY, '');
      setActiveTab('projects_hub');
      notify(`Xin chào ${res.user.fullName}! (JWT đã xác thực)`);
      return;
    }
    const loggedIn = store.login(identifier, password);
    const nextProjects = getAccessibleProjects(loggedIn, store.getState());
    setActiveProjectId(nextProjects[0]?.id || '');
    setActiveEntityKey('');
    writeStoredValue(ACTIVE_ENTITY_STORAGE_KEY, '');
    setActiveTab('projects_hub');
    refresh();
    notify(`Xin chào ${loggedIn.fullName}!`);
  };

  const handleQuickLogin = async (userId) => {
    const loggedIn = store.loginAsUserId(userId);
    const nextProjects = getAccessibleProjects(loggedIn, store.getState());
    setActiveProjectId(nextProjects[0]?.id || '');
    setActiveTab('dashboard');
    refresh();
    notify(`Đã đăng nhập với tài khoản ${loggedIn.fullName}.`);
  };

  const handleLogout = async () => {
    if (backendMode === 'live') {
      await backendAdapter.logout();
    }
    store.logout();
    setShowNewProject(false);
    setViewingFile(null);
    refresh();
  };

  if (!isTestEnv && backendMode === 'checking') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="flex items-center gap-3 rounded-2xl bg-white border border-slate-200 px-6 py-4 shadow-sm text-sm text-slate-700 font-medium">
          <RefreshCw className="w-4 h-4 animate-spin text-blue-600" />
          Đang kết nối Backend Java 21 &amp; PostgreSQL...
        </div>
      </div>
    );
  }

  if (!isTestEnv && backendMode === 'unavailable') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md w-full rounded-2xl bg-white border border-rose-200 p-6 shadow-md space-y-4 text-center">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-center mx-auto text-rose-600">
            <ServerCrash className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-base font-bold text-slate-900">Không thể kết nối Backend Java 21</h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              Hệ thống đang chạy ở chế độ <strong>100% dữ liệu thật từ PostgreSQL</strong> (không dùng dữ liệu mô phỏng). Vui lòng bật Docker PostgreSQL và khởi chạy <code>Yb04BackendApplication</code> (cổng <code>3001</code>) trong IntelliJ IDEA.
            </p>
          </div>
          <button
            type="button"
            onClick={connectToBackend}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Thử kết nối lại
          </button>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <LoginPage
        users={backendMode === 'live' ? [] : state.users}
        onLogin={handleLogin}
        onQuickLogin={backendMode === 'live' ? null : handleQuickLogin}
        backendMode={backendMode}
      />
    );
  }

  const unifiedEntities = buildUnifiedProjectEntities(unifiedWorkspaceProjects, unifiedWorkspaceBids);
  const resolvedActiveEntity = activeEntityKey
    ? resolveEntityContext(unifiedEntities, activeEntityKey)
    : (isTestEnv && ['dashboard', 'order_tracking', 'fulfillment', 'locations', 'tasks', 'documents'].includes(effectiveTab) && activeProject
      ? resolveEntityContext(unifiedEntities, `proj:${activeProject.id}`)
      : null);

  const openEntityContext = (entity, preferredTab = null) => {
    if (!entity) return;
    setActiveEntityKey(entity.key);
    writeStoredValue(ACTIVE_ENTITY_STORAGE_KEY, entity.key);
    if (entity.projectId) {
      setActiveProjectId(entity.projectId);
    }
    if (entity.bidPackageId) {
      setBiddingJump({ bidId: entity.bidPackageId, step: null, stamp: Date.now() });
    }
    if (preferredTab) {
      setActiveTab(preferredTab);
      return;
    }
    if (!entity.isExecutionUnlocked && entity.bidPackageId) {
      setActiveTab('bidding');
      return;
    }
    setActiveTab(entity.projectId ? 'fulfillment' : 'bidding');
  };

  const exitEntityContext = () => {
    setActiveEntityKey('');
    writeStoredValue(ACTIVE_ENTITY_STORAGE_KEY, '');
    setActiveTab('projects_hub');
  };

  return (
    <AuthProvider
      currentUser={currentUser}
      onToggleAttachmentApproval={(scope, entityId, fileId, shouldApprove) =>
        runAction(
          () => (backendMode === 'live'
            ? backendAdapter.setAttachmentApproval(scope, entityId, fileId, shouldApprove)
            : store.toggleAttachmentApproval(scope, entityId, fileId, shouldApprove)),
          shouldApprove ? 'Leader đã duyệt và khóa file tài liệu.' : 'Leader đã mở khóa file tài liệu.'
        )
      }
      onRemoveAttachment={(scope, entityId, fileId, docId = null) =>
        runAction(
          () => (backendMode === 'live'
            ? backendAdapter.deleteAttachment(scope, entityId, fileId, docId)
            : store.removeAttachment(scope, entityId, fileId, docId)),
          'Đã xóa file tài liệu.'
        )
      }
    >
      <ConfirmProvider>
        <FileViewerProvider onOpenFile={(fileMeta) => setViewingFile(fileMeta)}>
          <div className="min-h-screen flex bg-slate-50 text-slate-900">
            <Sidebar
              projects={accessibleProjects}
              unifiedEntities={unifiedEntities}
              activeEntity={resolvedActiveEntity}
              activeProjectId={activeProject?.id || ''}
              onSelectProject={(id) => {
                setActiveProjectId(id);
                const match = resolveEntityContext(unifiedEntities, `proj:${id}`);
                if (match) {
                  setActiveEntityKey(match.key);
                  writeStoredValue(ACTIVE_ENTITY_STORAGE_KEY, match.key);
                }
              }}
              onSelectEntity={(entity) => openEntityContext(entity)}
              onExitEntity={exitEntityContext}
              onOpenNewProject={handleOpenNewProjectModal}
              onEditProject={handleOpenEditProject}
              onDeleteProject={handleDeleteEntity}
              activeTab={effectiveTab}
              onSelectTab={(nextTab) => {
                if (resolvedActiveEntity?.projectId && resolvedActiveEntity.projectId !== activeProjectId) {
                  setActiveProjectId(resolvedActiveEntity.projectId);
                }
                if (nextTab === 'tasks' && !resolvedActiveEntity) {
                  setTasksInitialEntityFilter('ALL');
                }
                if (nextTab === 'bidding' && resolvedActiveEntity?.bidPackageId) {
                  setBiddingJump({ bidId: resolvedActiveEntity.bidPackageId, step: null, stamp: Date.now() });
                }
                if (nextTab === 'projects_hub') {
                  exitEntityContext();
                  return;
                }
                setActiveTab(nextTab);
              }}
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
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
                currentUser={currentUser}
                isLeader={leaderMode}
                onLogout={handleLogout}
                backendMode={backendMode}
                notifications={notifications}
                unreadCount={notifications.filter((n) => !(n.isRead ?? n.read)).length}
                onMarkNotificationRead={async (notifId) => {
                  setNotifications((prev) => prev.map((n) => (n.id === notifId ? { ...n, isRead: true, read: true } : n)));
                  if (backendMode === 'live') {
                    backendAdapter.markNotificationRead(notifId).catch(() => { });
                  }
                }}
                onMarkAllNotificationsRead={async () => {
                  setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true, read: true })));
                  if (backendMode === 'live') {
                    backendAdapter.markAllNotificationsRead().catch(() => { });
                  }
                }}
                onSelectNotification={(item) => {
                  if (!item) return;
                  if (item.projectId) {
                    setActiveProjectId(item.projectId);
                  }
                  if (item.targetType === 'daily_ticket') {
                    setActiveTab('daily_tickets');
                  } else if (item.targetType === 'daily_task' || item.targetType === 'DAILY') {
                    setActiveTab(leaderMode ? 'daily_tasks' : 'my_daily_tasks');
                  } else if (item.targetType === 'project_task' || item.targetType === 'PROJECT_TASK') {
                    setActiveTab('tasks');
                  } else if (item.targetType === 'acceptance_doc' || item.targetType === 'DOCUMENT') {
                    setActiveTab('fulfillment');
                  }
                }}
                popupNotif={popupNotif}
                onDismissPopup={() => setPopupNotif(null)}
              />

              <main className="flex-1 p-4 sm:p-6">
                {effectiveTab === 'projects_hub' && (
                  <ProjectsHubPage
                    entities={unifiedEntities}
                    searchQuery={searchQuery}
                    isLeader={leaderMode}
                    onOpenEntity={(entity) => openEntityContext(entity)}
                    onCreateNew={handleOpenNewProjectModal}
                    onEditProject={handleOpenEditProject}
                    onDeleteProject={handleDeleteEntity}
                  />
                )}

                {effectiveTab === 'dashboard' && resolvedActiveEntity && !resolvedActiveEntity.projectId && (
                  (() => {
                    const bid = resolvedActiveEntity.linkedBid;
                    const s1 = bid?.step1 || {};
                    const s2 = bid?.step2 || {};
                    const s3 = bid?.step3 || {};
                    const s4 = bid?.step4 || {};
                    const docs = Array.isArray(s3.requiredDocuments) ? s3.requiredDocuments : [];
                    const docsWithFile = docs.filter((d) => Array.isArray(d.files) && d.files.length > 0).length;
                    const openStep = (stepNum) => {
                      setBiddingJump({ bidId: resolvedActiveEntity.bidPackageId, step: stepNum, stamp: Date.now() });
                      setActiveTab('bidding');
                    };
                    return (
                      <div className="space-y-4">
                        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                {resolvedActiveEntity.code}
                              </span>
                              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                Đang ở GĐ1 · Đấu thầu
                              </span>
                            </div>
                            <h2 className="text-lg font-bold text-slate-900">{resolvedActiveEntity.name}</h2>
                            <p className="text-xs text-slate-500">
                              Báo cáo biểu đồ đầy đủ 2 giai đoạn (tiền, hàng hóa, chi phí thi công) sẽ tự mở sau khi ký hợp đồng ở Bước 4 và chuyển giao sang GĐ2 Triển khai.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => openEntityContext(resolvedActiveEntity, 'tasks')}
                            className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            Mở Theo dõi công việc
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                          <button type="button" onClick={() => openStep(1)} className="text-left bg-white border border-slate-200 hover:border-indigo-400 rounded-xl p-4 space-y-1 cursor-pointer transition">
                            <div className="text-[11px] font-semibold uppercase text-slate-500">Bước 1 · Báo giá</div>
                            <div className="text-sm font-bold text-slate-900">
                              {s1.result === 'thanh_cong' ? 'Thành công' : s1.sendStatus === 'da_gui' ? 'Đã gửi' : 'Chưa gửi'}
                            </div>
                            <div className="text-[11px] text-slate-500">{Array.isArray(s1.files) ? s1.files.length : 0} file đính kèm</div>
                          </button>
                          <button type="button" onClick={() => openStep(2)} className="text-left bg-white border border-slate-200 hover:border-indigo-400 rounded-xl p-4 space-y-1 cursor-pointer transition">
                            <div className="text-[11px] font-semibold uppercase text-slate-500">Bước 2 · Lập dự toán</div>
                            <div className="text-sm font-bold text-slate-900">
                              {s2.status === 'completed' ? 'Hoàn thành' : s2.status === 'in_progress' ? 'Đang làm' : 'Chưa bắt đầu'}
                            </div>
                            <div className="text-[11px] text-slate-500">{Array.isArray(s2.files) ? s2.files.length : 0} file đính kèm</div>
                          </button>
                          <button type="button" onClick={() => openStep(3)} className="text-left bg-white border border-slate-200 hover:border-indigo-400 rounded-xl p-4 space-y-1 cursor-pointer transition">
                            <div className="text-[11px] font-semibold uppercase text-slate-500">Bước 3 · Đấu thầu</div>
                            <div className="text-sm font-bold text-slate-900">
                              {s3.result === 'duyet' ? 'Đã duyệt' : 'Đang chuẩn bị'}
                            </div>
                            <div className="text-[11px] text-slate-500">{docsWithFile}/{docs.length} bộ hồ sơ có file</div>
                          </button>
                          <button type="button" onClick={() => openStep(4)} className="text-left bg-white border border-slate-200 hover:border-indigo-400 rounded-xl p-4 space-y-1 cursor-pointer transition">
                            <div className="text-[11px] font-semibold uppercase text-slate-500">Bước 4 · Ký hợp đồng</div>
                            <div className="text-sm font-bold text-slate-900">
                              {s4.signStatus === 'da_ky' ? 'Đã ký HĐ' : 'Chờ ký'}
                            </div>
                            <div className="text-[11px] text-slate-500">{Array.isArray(s4.files) ? s4.files.length : 0} file hợp đồng</div>
                          </button>
                        </div>
                      </div>
                    );
                  })()
                )}

                {effectiveTab === 'locations' && resolvedActiveEntity && !resolvedActiveEntity.projectId && (
                  <div className="max-w-lg mx-auto mt-12 rounded-2xl bg-amber-50/70 border border-amber-200 p-6 text-center space-y-3 shadow-sm">
                    <h2 className="text-base font-bold text-amber-950">Cây Địa điểm Triển khai đang tạm khóa</h2>
                    <p className="text-xs text-amber-900 leading-relaxed">
                      Gói thầu <strong>{resolvedActiveEntity.name}</strong> đang ở GĐ1 (Đấu thầu). Hãy hoàn tất ký hợp đồng ở Bước 4 và chuyển giao sang Dự án triển khai để cấu hình Cây Địa điểm.
                    </p>
                    {resolvedActiveEntity.bidPackageId && (
                      <button
                        type="button"
                        onClick={() => openEntityContext(resolvedActiveEntity, 'bidding')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        {resolvedActiveEntity.recordType === RECORD_TYPES.CONTRACT ? 'Mở GĐ1: Chuẩn bị & Ký HĐ' : 'Mở GĐ1: Đấu thầu'}
                      </button>
                    )}
                  </div>
                )}

                {effectiveTab === 'fulfillment' && resolvedActiveEntity && !resolvedActiveEntity.projectId && (() => {
                  const isContract = resolvedActiveEntity.recordType === RECORD_TYPES.CONTRACT;
                  const enabledG2Nums = getEnabledG2StepNumbers(resolvedActiveEntity);
                  const g2PreviewSteps = WORKFLOW_STEP_CATALOG.filter(
                    (s) => s.phase === 'G2' && enabledG2Nums.includes(s.num)
                  );
                  const colsClass = g2PreviewSteps.length <= 1
                    ? 'sm:grid-cols-1'
                    : g2PreviewSteps.length === 2
                      ? 'sm:grid-cols-2'
                      : g2PreviewSteps.length === 3
                        ? 'sm:grid-cols-3'
                        : 'sm:grid-cols-4';
                  return (
                    <div className="space-y-4">
                      {/* Preview các bước quy trình GĐ2 đang bật (dù đang tạm khóa mềm) */}
                      <div className={`grid grid-cols-1 ${colsClass} gap-2.5`}>
                        {g2PreviewSteps.map((step) => (
                          <div
                            key={step.code}
                            className="rounded-xl border border-slate-200 bg-white/80 p-3.5 opacity-80 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-800">{step.label}</span>
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-[10px] font-semibold text-amber-800 shrink-0">
                                Chờ mở khóa
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 leading-snug">{step.description}</p>
                          </div>
                        ))}
                      </div>

                      <div className="max-w-lg mx-auto rounded-2xl bg-amber-50/70 border border-amber-200 p-6 text-center space-y-3 shadow-sm">
                        <h2 className="text-base font-bold text-amber-950">GĐ2: Triển khai đang tạm khóa mềm</h2>
                        <p className="text-xs text-amber-900 leading-relaxed">
                          {isContract ? 'Hợp đồng' : 'Gói thầu'} <strong>{resolvedActiveEntity.name}</strong> chưa ký hợp đồng ở GĐ1 (Bước 4). Hãy hoàn tất ký hợp đồng và chuyển giao sang triển khai để mở khóa {g2PreviewSteps.length} bước thực hiện phía trên.
                        </p>
                        {resolvedActiveEntity.bidPackageId && (
                          <button
                            type="button"
                            onClick={() => openEntityContext(resolvedActiveEntity, 'bidding')}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            {isContract ? 'Quay về GĐ1: Chuẩn bị & Ký HĐ' : 'Quay về GĐ1: Đấu thầu'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {effectiveTab === 'order_tracking' && resolvedActiveEntity && !resolvedActiveEntity.projectId && (
                  <div className="max-w-lg mx-auto mt-12 rounded-2xl bg-amber-50/70 border border-amber-200 p-6 text-center space-y-3 shadow-sm">
                    <h2 className="text-base font-bold text-amber-950">Theo dõi đơn hàng đang tạm khóa mềm</h2>
                    <p className="text-xs text-amber-900 leading-relaxed">
                      {resolvedActiveEntity.recordType === RECORD_TYPES.CONTRACT ? 'Hợp đồng' : 'Gói thầu'}{' '}
                      <strong>{resolvedActiveEntity.name}</strong> chưa chuyển sang GĐ2 (Triển khai) nên chưa phát sinh đơn nhập mua và hành trình giao nhận.
                    </p>
                    {resolvedActiveEntity.bidPackageId && (
                      <button
                        type="button"
                        onClick={() => openEntityContext(resolvedActiveEntity, 'bidding')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        {resolvedActiveEntity.recordType === RECORD_TYPES.CONTRACT ? 'Mở GĐ1: Chuẩn bị & Ký HĐ' : 'Mở GĐ1: Đấu thầu'}
                      </button>
                    )}
                  </div>
                )}

                {!activeProject && !resolvedActiveEntity && ['dashboard', 'order_tracking', 'locations'].includes(effectiveTab) && (
                  <div className="max-w-lg mx-auto mt-12 rounded-2xl bg-white border border-slate-200 p-6 text-center space-y-2 shadow-sm">
                    <h2 className="text-base font-bold text-slate-900">Chưa có dự án được phân công</h2>
                    <p className="text-xs text-slate-600">
                      Bạn chưa được phân công vào dự án nào. Vui lòng liên hệ Leader dự án để được gán quyền truy cập dự án hoặc kiểm tra mục Đấu thầu &amp; Nhận dự án.
                    </p>
                  </div>
                )}

                {effectiveTab === 'tasks' && (() => {
                  const scopedTaskTarget = resolvedActiveEntity
                    ? {
                      projectId: resolvedActiveEntity.projectId || null,
                      bidPackageId: resolvedActiveEntity.bidPackageId || null
                    }
                    : null;
                  return (
                    <ProjectTasksPage
                      project={resolvedActiveEntity?.linkedProject || null}
                      bidPackage={
                        (resolvedActiveEntity?.bidPackageId
                          ? (state.bidPackages || []).find((b) => b.id === resolvedActiveEntity.bidPackageId)
                          : null) ||
                        (resolvedActiveEntity?.linkedProject?.sourceBidPackageId
                          ? (state.bidPackages || []).find((b) => b.id === resolvedActiveEntity.linkedProject.sourceBidPackageId)
                          : null) ||
                        resolvedActiveEntity?.linkedBid ||
                        null
                      }
                      executionUnlocked={resolvedActiveEntity ? resolvedActiveEntity.isExecutionUnlocked : true}
                      projects={unifiedWorkspaceProjects}
                      bidPackages={unifiedWorkspaceBids}
                      procurements={
                        resolvedActiveEntity?.projectId
                          ? (state.procurements || []).filter((p) => p.projectId === resolvedActiveEntity.projectId)
                          : []
                      }
                      deliveries={
                        resolvedActiveEntity?.projectId
                          ? (state.deliveries || []).filter((d) => d.projectId === resolvedActiveEntity.projectId)
                          : []
                      }
                      constructions={
                        resolvedActiveEntity?.projectId
                          ? (state.constructions || []).filter((c) => c.projectId === resolvedActiveEntity.projectId)
                          : []
                      }
                      acceptance={
                        resolvedActiveEntity?.projectId
                          ? ((state.acceptances || []).find((a) => a.projectId === resolvedActiveEntity.projectId) || null)
                          : null
                      }
                      locations={state.locations || []}
                      partners={state.partners || []}
                      initialEntityFilter={tasksInitialEntityFilter}
                      loading={workspaceLoading}
                      tasks={resolvedActiveEntity ? filterProjectScopedTasks(unifiedWorkspaceTasks, resolvedActiveEntity) : unifiedWorkspaceTasks}
                      users={state.users}
                      searchQuery={searchQuery}
                      onRefreshTasks={reloadWorkspaceTasks}
                      onCreateTask={(input, target) =>
                        runUnifiedTaskAction(
                          target || scopedTaskTarget,
                          {
                            onProject: (pid) => (backendMode === 'live'
                              ? backendAdapter.createProjectTask(pid, input)
                              : store.addProjectTask(pid, input)),
                            onBid: (bid) => (backendMode === 'live'
                              ? backendAdapter.createBidTask(bid, input)
                              : store.addBidTask(bid, input))
                          },
                          'Đã thêm đầu việc mới.'
                        )
                      }
                      onApplyTemplate={(mode, target) =>
                        runUnifiedTaskAction(
                          target || scopedTaskTarget,
                          {
                            onProject: (pid) => (backendMode === 'live'
                              ? backendAdapter.applyProjectTaskTemplate(pid, mode)
                              : store.applyProjectTaskTemplate(pid, mode)),
                            onBid: (bid) => (backendMode === 'live'
                              ? backendAdapter.applyBidTaskTemplate(bid, mode)
                              : store.applyBidTaskTemplate(bid, mode))
                          },
                          'Đã nạp bộ khung mẫu đầu việc 2 Giai đoạn.'
                        )
                      }
                      onUpdateTask={(taskId, patch, taskObj) =>
                        runUnifiedTaskAction(
                          taskObj || scopedTaskTarget,
                          {
                            onProject: (pid) => (backendMode === 'live'
                              ? backendAdapter.updateProjectTask(pid, taskId, patch)
                              : store.editProjectTask(pid, taskId, patch)),
                            onBid: (bid) => (backendMode === 'live'
                              ? backendAdapter.updateBidTask(bid, taskId, patch)
                              : store.editBidTask(bid, taskId, patch))
                          },
                          'Đã cập nhật đầu việc.'
                        )
                      }
                      onClaimTask={(taskId, taskObj) =>
                        runUnifiedTaskAction(
                          taskObj || scopedTaskTarget,
                          {
                            onProject: (pid) => (backendMode === 'live'
                              ? backendAdapter.claimProjectTask(pid, taskId)
                              : store.claimProjectTask(pid, taskId)),
                            onBid: (bid) => (backendMode === 'live'
                              ? backendAdapter.claimBidTask(bid, taskId)
                              : store.claimBidTask(bid, taskId))
                          },
                          'Bạn đã tự nhận đầu việc này.'
                        )
                      }
                      onDeleteTask={(taskId, taskObj) =>
                        runUnifiedTaskAction(
                          taskObj || scopedTaskTarget,
                          {
                            onProject: (pid) => (backendMode === 'live'
                              ? backendAdapter.deleteProjectTask(pid, taskId)
                              : store.removeProjectTask(pid, taskId)),
                            onBid: (bid) => (backendMode === 'live'
                              ? backendAdapter.deleteBidTask(bid, taskId)
                              : store.removeBidTask(bid, taskId))
                          },
                          'Đã xóa đầu việc.'
                        )
                      }
                      onOpenBidPackage={(bidId) => {
                        const targetBidId = bidId || resolvedActiveEntity?.bidPackageId;
                        if (!targetBidId) return;
                        setBiddingJump({ bidId: targetBidId, step: null, stamp: Date.now() });
                        setActiveTab('bidding');
                      }}
                      onOpenProject={(projectId) => {
                        const targetProjectId = projectId || resolvedActiveEntity?.projectId;
                        if (!targetProjectId) return;
                        const match = resolveEntityContext(unifiedEntities, `proj:${targetProjectId}`);
                        if (match) {
                          openEntityContext(match, 'dashboard');
                          return;
                        }
                        setActiveProjectId(targetProjectId);
                        setActiveEntityKey(`proj:${targetProjectId}`);
                        writeStoredValue(ACTIVE_ENTITY_STORAGE_KEY, `proj:${targetProjectId}`);
                        setActiveTab('dashboard');
                      }}
                      onJumpToBiddingStep={(stepNum, bidId) => {
                        const targetBidId = bidId || resolvedActiveEntity?.bidPackageId;
                        if (!targetBidId) return;
                        setBiddingJump({ bidId: targetBidId, step: stepNum || null, stamp: Date.now() });
                        setActiveTab('bidding');
                      }}
                      onJumpToFulfillmentStep={(stepNum, projectId) => {
                        const targetProjectId = projectId || resolvedActiveEntity?.projectId;
                        if (!targetProjectId) return;
                        setActiveProjectId(targetProjectId);
                        setFulfillmentJump({ step: stepNum, stamp: Date.now() });
                        setActiveTab('fulfillment');
                      }}
                      onUpdateWorkflowSteps={resolvedActiveEntity ? async (nextSteps) => {
                        const bidId = resolvedActiveEntity.bidPackageId;
                        const projId = resolvedActiveEntity.projectId;
                        const patch = {
                          recordType: resolvedActiveEntity.recordType || RECORD_TYPES.CONTRACT,
                          enabledSteps: nextSteps
                        };
                        if (backendMode === 'live') {
                          if (projId) {
                            await backendAdapter.updateProject(projId, patch);
                          } else if (bidId) {
                            await backendAdapter.updateBidPackage(bidId, patch);
                          }
                          await syncFromBackend();
                        } else {
                          if (projId) {
                            store.editProject(projId, patch);
                          }
                          if (bidId) {
                            store.editBidPackage(bidId, patch);
                          }
                        }
                        setWorkspaceTasksData((prev) => {
                          if (!prev) return prev;
                          return {
                            ...prev,
                            scopes: {
                              ...(prev.scopes || {}),
                              projects: (prev?.scopes?.projects || []).map((p) => (p.id === projId ? { ...p, ...patch } : p)),
                              bidPackages: (prev?.scopes?.bidPackages || []).map((b) => (b.id === bidId ? { ...b, ...patch } : b))
                            }
                          };
                        });
                        refresh();
                        notify(`Đã cập nhật ${nextSteps.length} bước áp dụng cho hợp đồng.`);
                      } : null}
                    />
                  );
                })()}

                {effectiveTab === 'daily_tickets' && (
                  <DailyTicketsPage
                    tickets={state.dailyTickets || []}
                    dailyTasks={state.dailyTasks || []}
                    users={state.users}
                    searchQuery={searchQuery}
                    onRefreshTickets={() => loadRouteData('daily_tickets', '')}
                    onCreateTicket={(input) =>
                      runAction(
                        () => (backendMode === 'live' ? backendAdapter.createDailyTicket(input) : store.addDailyTicket(input)),
                        'Đã tạo Ticket mới.'
                      ).then(async (res) => {
                        if (backendMode === 'live') await loadRouteData('daily_tickets', '');
                        return res;
                      })
                    }
                    onUpdateTicket={(ticketId, patch) =>
                      runAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.updateDailyTicket(ticketId, patch)
                          : store.editDailyTicket(ticketId, patch)),
                        'Đã cập nhật Ticket.'
                      ).then(async (res) => {
                        if (backendMode === 'live') await loadRouteData('daily_tickets', '');
                        return res;
                      })
                    }
                    onDeleteTicket={(ticketId) =>
                      runAction(
                        () => (backendMode === 'live' ? backendAdapter.deleteDailyTicket(ticketId) : store.removeDailyTicket(ticketId)),
                        'Đã xóa Ticket.'
                      ).then(async (res) => {
                        if (backendMode === 'live') await loadRouteData('daily_tickets', '');
                        return res;
                      })
                    }
                    onCreateTaskFromTicket={(ticketId, taskInput) =>
                      runAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.createTaskFromDailyTicket(ticketId, taskInput)
                          : store.createTaskFromDailyTicket(ticketId, taskInput)),
                        'Đã tạo công việc hàng ngày từ Ticket.'
                      ).then(async (res) => {
                        if (backendMode === 'live') {
                          await Promise.all([
                            loadRouteData('daily_tickets', ''),
                            loadRouteData('daily_tasks', '')
                          ]);
                        }
                        return res;
                      })
                    }
                  />
                )}

                {effectiveTab === 'daily_tasks' && (
                  <DailyTasksPage
                    tasks={state.dailyTasks || []}
                    dailyTickets={state.dailyTickets || []}
                    users={state.users}
                    searchQuery={searchQuery}
                    onRefreshTasks={() => loadRouteData('daily_tasks', '')}
                    onCreateTask={(input) =>
                      runAction(
                        () => (backendMode === 'live' ? backendAdapter.createDailyTask(input) : store.addDailyTask(input)),
                        'Đã tạo công việc hàng ngày.'
                      ).then(async (res) => {
                        if (backendMode === 'live') await loadRouteData('daily_tasks', '');
                        return res;
                      })
                    }
                    onUpdateTask={(taskId, patch) =>
                      runAction(
                        () => (backendMode === 'live' ? backendAdapter.updateDailyTask(taskId, patch) : store.editDailyTask(taskId, patch)),
                        'Đã cập nhật công việc hàng ngày.'
                      ).then(async (res) => {
                        if (backendMode === 'live') await loadRouteData('daily_tasks', '');
                        return res;
                      })
                    }
                    onClaimTask={(taskId) =>
                      runAction(
                        () => (backendMode === 'live' ? backendAdapter.claimDailyTask(taskId) : store.claimDailyTask(taskId)),
                        'Bạn đã nhận công việc hàng ngày này.'
                      ).then(async (res) => {
                        if (backendMode === 'live') await loadRouteData('daily_tasks', '');
                        return res;
                      })
                    }
                    onDeleteTask={(taskId) =>
                      runAction(
                        () => (backendMode === 'live' ? backendAdapter.deleteDailyTask(taskId) : store.removeDailyTask(taskId)),
                        'Đã xóa công việc hàng ngày.'
                      ).then(async (res) => {
                        if (backendMode === 'live') await loadRouteData('daily_tasks', '');
                        return res;
                      })
                    }
                  />
                )}

                {effectiveTab === 'my_daily_tasks' && (
                  <MyDailyTasksPage
                    tasks={state.dailyTasks || []}
                    onUpdateTask={(taskId, patch) =>
                      runAction(
                        () => (backendMode === 'live' ? backendAdapter.updateDailyTask(taskId, patch) : store.editDailyTask(taskId, patch)),
                        'Đã cập nhật công việc hàng ngày.'
                      ).then(async (res) => {
                        if (backendMode === 'live') await loadRouteData('my_daily_tasks', '');
                        return res;
                      })
                    }
                  />
                )}

                {effectiveTab === 'daily_overview' && (
                  <DailyOverviewPage
                    tasks={state.dailyTasks || []}
                    users={state.users}
                    onOpenDailyTasks={() => setActiveTab('daily_tasks')}
                  />
                )}

                {effectiveTab === 'daily_documents' && (
                  <DailyDocumentsPage
                    tasks={state.dailyTasks || []}
                    users={state.users}
                    searchQuery={searchQuery}
                    onRefreshTasks={() => loadRouteData('daily_documents', '')}
                    onUpdateTask={(taskId, patch) =>
                      runAction(
                        () => (backendMode === 'live' ? backendAdapter.updateDailyTask(taskId, patch) : store.editDailyTask(taskId, patch)),
                        'Đã cập nhật tài liệu công việc hàng ngày.'
                      ).then(async (res) => {
                        if (backendMode === 'live') await loadRouteData('daily_documents', '');
                        return res;
                      })
                    }
                    onOpenDailyTasks={() => setActiveTab('daily_tasks')}
                  />
                )}

                {effectiveTab === 'documents' && (
                  <ProjectDocumentsPage
                    documents={projectDocuments}
                    scopedEntity={resolvedActiveEntity}
                    projects={unifiedWorkspaceProjects}
                    bidPackages={unifiedWorkspaceBids}
                    users={state.users}
                    searchQuery={searchQuery}
                    loading={documentsLoading}
                    onRefreshDocuments={() => loadRouteData('documents', '')}
                    onCreateDocument={async (input) => {
                      if (backendMode === 'live') {
                        const created = await backendAdapter.createProjectDocument(input);
                        setProjectDocuments((prev) => [...prev, created]);
                        notify('Đã thêm đầu mục tài liệu.');
                        return created;
                      }
                      const localDoc = { id: `doc-${Date.now()}`, ...input, createdAt: new Date().toISOString() };
                      setProjectDocuments((prev) => [...prev, localDoc]);
                      notify('Đã thêm đầu mục tài liệu.');
                      return localDoc;
                    }}
                    onUpdateDocument={async (docId, patch) => {
                      if (backendMode === 'live') {
                        const updated = await backendAdapter.updateProjectDocument(docId, patch);
                        setProjectDocuments((prev) => prev.map((d) => (d.id === docId ? updated : d)));
                        notify('Đã cập nhật tài liệu.');
                        return updated;
                      }
                      setProjectDocuments((prev) => prev.map((d) => (d.id === docId ? { ...d, ...patch } : d)));
                      notify('Đã cập nhật tài liệu.');
                      return null;
                    }}
                    onDeleteDocument={async (docId) => {
                      if (backendMode === 'live') {
                        await backendAdapter.deleteProjectDocument(docId);
                      }
                      setProjectDocuments((prev) => prev.filter((d) => d.id !== docId));
                      notify('Đã xóa đầu mục tài liệu.');
                    }}
                    onJumpToLocation={(doc) => {
                      if (!doc) return;
                      const stepStr = String(doc.stepCode || '').toUpperCase();
                      if (stepStr.startsWith('DT_') || (doc.bidPackageId && !doc.projectId)) {
                        const bidMatch = stepStr.match(/^DT_B([1-4])$/);
                        const bidId = doc.bidPackageId || unifiedWorkspaceBids[0]?.id || null;
                        if (bidId) {
                          setBiddingJump({ bidId, step: bidMatch ? Number(bidMatch[1]) : null, stamp: Date.now() });
                          setActiveTab('bidding');
                        }
                        return;
                      }
                      if (doc.projectId) {
                        setActiveProjectId(doc.projectId);
                        const execMatch = stepStr.match(/^B([1-5])$/);
                        if (execMatch) {
                          setFulfillmentJump({ step: Number(execMatch[1]), stamp: Date.now() });
                          setActiveTab('fulfillment');
                        } else {
                          setActiveTab('dashboard');
                        }
                      }
                    }}
                  />
                )}

                {effectiveTab === 'portfolio' && leaderMode && (
                  <PortfolioReportPage
                    getPortfolioReport={handleGetPortfolioReport}
                    onOpenProject={(projectId) => {
                      const match = resolveEntityContext(unifiedEntities, `proj:${projectId}`);
                      if (match) {
                        openEntityContext(match, 'dashboard');
                        return;
                      }
                      setActiveProjectId(projectId);
                      setActiveEntityKey(`proj:${projectId}`);
                      writeStoredValue(ACTIVE_ENTITY_STORAGE_KEY, `proj:${projectId}`);
                      setActiveTab('dashboard');
                    }}
                  />
                )}

                {effectiveTab === 'dashboard' && activeProject && (!resolvedActiveEntity || Boolean(resolvedActiveEntity.projectId)) && (
                  projectOverviewReport ? (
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
                  ) : (
                    <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
                      <div className="inline-flex items-center gap-2 text-xs text-slate-600">
                        <RefreshCw className={`w-4 h-4 text-blue-600 ${overviewLoading ? 'animate-spin' : ''}`} />
                        Đang tải Tổng quan Dự án từ PostgreSQL...
                      </div>
                    </div>
                  )
                )}

                {effectiveTab === 'order_tracking' && activeProject && (!resolvedActiveEntity || Boolean(resolvedActiveEntity.projectId)) && (
                  <OrderTrackingPage
                    project={activeProject}
                    procurements={projectProcurements}
                    deliveries={projectDeliveries}
                    constructions={projectConstructions}
                    locations={state.locations}
                    partners={state.partners}
                    users={state.users}
                    products={(state.products || []).filter((p) => (
                      p && (backendMode === 'live'
                        ? p.projectId === activeProject.id
                        : (!p.projectId || p.projectId === activeProject.id))
                    ))}
                    allocations={projectAllocations}
                    searchQuery={searchQuery}
                    onJumpToFulfillmentStep={(stepNum, targetId = '') => {
                      setFulfillmentJump({ step: stepNum, targetId, stamp: Date.now() });
                      setActiveTab('fulfillment');
                    }}
                  />
                )}

                {effectiveTab === 'fulfillment' && activeProject && (!resolvedActiveEntity || Boolean(resolvedActiveEntity.projectId)) && (
                  <FulfillmentPage
                    project={{
                      ...activeProject,
                      __jumpStep: fulfillmentJump.step,
                      __jumpTargetId: fulfillmentJump.targetId,
                      __jumpStamp: fulfillmentJump.stamp
                    }}
                    allocations={projectAllocations}
                    products={(state.products || []).filter((p) => (
                      p && (backendMode === 'live'
                        ? p.projectId === activeProject.id
                        : (!p.projectId || p.projectId === activeProject.id))
                    ))}
                    allProducts={state.products || []}
                    partners={state.partners}
                    locations={state.locations}
                    users={state.users}
                    procurements={projectProcurements}
                    deliveries={projectDeliveries}
                    constructions={projectConstructions}
                    acceptance={projectAcceptance}
                    onCreateProcurement={(input) =>
                      runAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.createProcurement(activeProject.id, input)
                          : store.addProcurement(activeProject.id, input)),
                        'Đã tạo Lô nhập mua (Bước 1) và khởi tạo đơn Giao nhận Bước 2.'
                      )
                    }
                    onBulkImportProcurements={(rows) => {
                      if (backendMode === 'live') {
                        return runAction(
                          () => backendAdapter.bulkCreateProcurements(activeProject.id, rows),
                          `Đã import ${rows.length} lô nhập mua vào PostgreSQL.`
                        );
                      }
                      const res = store.bulkAddProcurements(activeProject.id, rows);
                      refresh();
                      notify(`Đã import ${res.added} lô nhập mua${res.skipped ? ` (bỏ qua ${res.skipped} dòng trùng/lỗi)` : ''}.`);
                    }}
                    onUpdateProcurement={(batchId, patch) =>
                      runAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.updateProcurement(activeProject.id, batchId, patch)
                          : store.editProcurement(batchId, patch)),
                        'Đã cập nhật Lô nhập mua.',
                        { sync: 'upsert:procurements' }
                      )
                    }
                    onAddProcurementFile={(batchId, docInput) =>
                      runAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.addProcurementFile(activeProject.id, batchId, docInput)
                          : store.addProcurementFile(batchId, docInput)),
                        'Đã tải chứng từ nhập mua.',
                        { sync: 'upsert:procurements' }
                      )
                    }
                    onDeleteProcurement={(batchId) =>
                      runAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.deleteProcurement(activeProject.id, batchId)
                          : store.deleteProcurement(batchId)),
                        'Đã xóa đơn nhập mua.'
                      )
                    }
                    onCreateDelivery={(input) =>
                      runAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.createDelivery(activeProject.id, input)
                          : store.addDelivery(activeProject.id, input)),
                        'Đã tạo đợt giao nhận (Bước 2).'
                      )
                    }
                    onBulkImportDeliveries={(rows) => {
                      if (backendMode === 'live') {
                        return runAction(
                          () => backendAdapter.bulkCreateDeliveries(activeProject.id, rows),
                          `Đã import ${rows.length} đợt giao nhận vào PostgreSQL.`
                        );
                      }
                      const res = store.bulkAddDeliveries(activeProject.id, rows);
                      refresh();
                      notify(`Đã import ${res.added} đợt giao nhận${res.skipped ? ` (bỏ qua ${res.skipped} dòng trùng/lỗi)` : ''}.`);
                    }}
                    onUpdateDelivery={(batchId, patch) =>
                      runAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.updateDelivery(activeProject.id, batchId, patch)
                          : store.editDelivery(batchId, patch)),
                        'Đã cập nhật đợt giao nhận & đồng bộ Bước 3.'
                      )
                    }
                    onAddDeliveryFile={(batchId, fileInput) =>
                      runAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.addDeliveryFile(activeProject.id, batchId, fileInput)
                          : store.addDeliveryFile(batchId, fileInput)),
                        'Đã tải Biên bản giao nhận.',
                        { sync: 'upsert:deliveries' }
                      )
                    }
                    onDeleteDelivery={(batchId) =>
                      runAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.deleteDelivery(activeProject.id, batchId)
                          : store.deleteDelivery(batchId)),
                        'Đã xóa đợt giao nhận.'
                      )
                    }
                    onCreateConstruction={(input) =>
                      runAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.createConstruction(activeProject.id, input)
                          : store.addConstruction(activeProject.id, input)),
                        'Đã tạo phiếu thi công (Bước 4).'
                      )
                    }
                    onBulkImportConstructions={(rows) => {
                      if (backendMode === 'live') {
                        return runAction(
                          () => backendAdapter.bulkCreateConstructions(activeProject.id, rows),
                          `Đã import ${rows.length} phiếu thi công vào PostgreSQL.`
                        );
                      }
                      const res = store.bulkAddConstructions(activeProject.id, rows);
                      refresh();
                      notify(`Đã import ${res.added} phiếu thi công${res.skipped ? ` (bỏ qua ${res.skipped} dòng trùng/lỗi)` : ''}.`);
                    }}
                    onUpdateConstruction={(taskId, patch) =>
                      runAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.updateConstruction(activeProject.id, taskId, patch)
                          : store.editConstruction(taskId, patch)),
                        'Đã cập nhật phiếu thi công.'
                      )
                    }
                    onAddCommitmentFile={(taskId, fileInput) =>
                      runAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.addConstructionCommitment(activeProject.id, taskId, fileInput)
                          : store.addConstructionCommitment(taskId, fileInput)),
                        'Đã tải Văn bản cam kết thanh toán NCTM.',
                        { sync: 'upsert:constructions' }
                      )
                    }
                    onDeleteConstruction={(taskId) =>
                      runAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.deleteConstruction(activeProject.id, taskId)
                          : store.deleteConstruction(taskId)),
                        'Đã xóa phiếu thi công.'
                      )
                    }
                    onUpdateAcceptanceMeta={(patch) =>
                      runAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.updateAcceptanceMeta(activeProject.id, patch)
                          : store.editAcceptanceMeta(activeProject.id, patch)),
                        'Đã cập nhật thông tin BGNThu.',
                        { sync: 'upsert:acceptances' }
                      )
                    }
                    onAddAcceptanceDoc={(input) =>
                      runAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.addAcceptanceDoc(activeProject.id, input)
                          : store.addAcceptanceDoc(activeProject.id, input)),
                        'Đã thêm hạng mục hồ sơ nghiệm thu.',
                        { sync: 'upsert:acceptances' }
                      )
                    }
                    onUploadAcceptanceFile={(docId, fileInput) =>
                      runAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.uploadAcceptanceFile(activeProject.id, docId, fileInput)
                          : store.uploadAcceptanceDocFile(activeProject.id, docId, fileInput)),
                        'Đã tải file hồ sơ nghiệm thu.',
                        { sync: 'upsert:acceptances' }
                      )
                    }
                    onUpdateAcceptanceDocStatus={(docId, patch) =>
                      runAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.updateAcceptanceDocStatus(activeProject.id, docId, patch)
                          : store.updateAcceptanceDocStatus(activeProject.id, docId, patch)),
                        'Đã cập nhật trạng thái duyệt hồ sơ.',
                        { sync: 'upsert:acceptances' }
                      )
                    }
                    onCompleteAcceptance={() =>
                      runAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.completeAcceptance(activeProject.id)
                          : store.completeAcceptance(activeProject.id)),
                        'Đã hoàn tất Bàn giao Nghiệm thu dự án!'
                      )
                    }
                    onImportBom={(rows, options) =>
                      runAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.importProjectBom(activeProject.id, rows, options)
                          : store.importProjectBom(activeProject.id, rows, options)),
                        `Đã nạp định mức ${rows.length} mặt hàng trúng thầu vào Bước 1.`
                      )
                    }
                  />
                )}

                {effectiveTab === 'products' && (
                  <ProductsPage
                    products={state.products}
                    projects={accessibleProjects}
                    activeProjectId={activeProject?.id || ''}
                    searchQuery={searchQuery}
                    onAddProduct={(input) => {
                      if (backendMode === 'live') {
                        return runAction(
                          () => backendAdapter.createProduct(input),
                          `Đã thêm sản phẩm "${input.name}".`,
                          { sync: 'upsert:products' }
                        );
                      }
                      store.addProduct(input);
                      refresh();
                      notify(`Đã thêm sản phẩm "${input.name}".`);
                    }}
                    onEditProduct={(id, patch) => {
                      if (backendMode === 'live') {
                        return runAction(
                          () => backendAdapter.updateProduct(id, patch),
                          'Đã cập nhật thông tin sản phẩm.',
                          { sync: 'upsert:products' }
                        );
                      }
                      store.editProduct(id, patch);
                      refresh();
                      notify('Đã cập nhật thông tin sản phẩm.');
                    }}
                    onBulkImportProducts={(rows) => {
                      if (backendMode === 'live') {
                        return runAction(
                          () => backendAdapter.bulkCreateProducts(rows),
                          `Đã import ${rows.length} sản phẩm.`,
                          { sync: 'upsert:products' }
                        );
                      }
                      const res = store.bulkAddProducts(rows);
                      refresh();
                      notify(`Đã import ${res.added} sản phẩm${res.skipped ? ` (bỏ qua ${res.skipped} dòng lỗi)` : ''}.`);
                    }}
                  />
                )}

                {effectiveTab === 'locations' && activeProject && (!resolvedActiveEntity || Boolean(resolvedActiveEntity.projectId)) && (
                  <LocationsPage
                    project={activeProject}
                    locations={state.locations}
                    allocations={projectAllocations}
                    products={state.products}
                    deliveries={projectDeliveries}
                    constructions={projectConstructions}
                    onAddLocation={(input) => {
                      if (backendMode === 'live') {
                        return runAction(
                          () => backendAdapter.createLocation(input),
                          `Đã thêm địa điểm "${input.name}".`,
                          { sync: 'upsert:locations' }
                        );
                      }
                      const res = store.addLocation(input);
                      refresh();
                      notify(`Đã thêm địa điểm "${res.name}".`);
                      return res;
                    }}
                    onEditLocation={(nodeId, patch) => {
                      if (backendMode === 'live') {
                        return runAction(
                          () => backendAdapter.updateLocation(nodeId, patch),
                          'Đã cập nhật thông tin địa điểm.',
                          { sync: 'upsert:locations' }
                        );
                      }
                      const res = store.editLocation(nodeId, patch);
                      refresh();
                      notify(`Đã cập nhật địa điểm "${res.name}".`);
                      return res;
                    }}
                    onBulkImportLocations={(rows) => {
                      if (backendMode === 'live') {
                        return runAction(
                          () => backendAdapter.bulkCreateLocations(activeProject.id, rows),
                          `Đã import ${rows.length} địa điểm vào cây.`,
                          { sync: 'upsert:locations' }
                        );
                      }
                      const res = store.bulkAddLocations(activeProject.id, rows);
                      refresh();
                      notify(`Đã import ${res.added} địa điểm vào cây${res.skipped ? ` (bỏ qua ${res.skipped} dòng trùng/lỗi)` : ''}.`);
                    }}
                  />
                )}

                {effectiveTab === 'partners' && (
                  <PartnersPage
                    partners={state.partners}
                    searchQuery={searchQuery}
                    onAddPartner={(input) => {
                      if (backendMode === 'live') {
                        return runAction(
                          () => backendAdapter.createPartner(input),
                          'Đã thêm đối tác mới vào danh mục.',
                          { sync: 'upsert:partners' }
                        );
                      }
                      store.addPartner(input);
                      refresh();
                      notify('Đã thêm đối tác mới vào danh mục.');
                    }}
                    onBulkImportPartners={(rows) => {
                      if (backendMode === 'live') {
                        return runAction(
                          () => backendAdapter.bulkCreatePartners(rows),
                          `Đã import ${rows.length} đối tác.`,
                          { sync: 'upsert:partners' }
                        );
                      }
                      const res = store.bulkAddPartners(rows);
                      refresh();
                      notify(`Đã import ${res.added} đối tác${res.skipped ? ` (bỏ qua ${res.skipped} dòng trùng/lỗi)` : ''}.`);
                    }}
                    onEditPartner={(id, patch) => {
                      if (backendMode === 'live') {
                        return runAction(
                          () => backendAdapter.updatePartner(id, patch),
                          'Đã cập nhật thông tin đối tác.',
                          { sync: 'upsert:partners' }
                        );
                      }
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
                    procurements={state.procurements || []}
                    deliveries={state.deliveries || []}
                    constructions={state.constructions || []}
                    acceptances={state.acceptances || []}
                    projectTasks={state.projectTasks || []}
                    onAddUser={(input) => {
                      if (backendMode === 'live') {
                        return runAction(
                          () => backendAdapter.createUser(input),
                          'Đã thêm nhân sự mới.',
                          { sync: 'upsert:users' }
                        );
                      }
                      store.addUser(input);
                      refresh();
                      notify('Đã thêm nhân sự mới.');
                    }}
                    onUpdateUser={(userId, patch) => {
                      if (backendMode === 'live') {
                        return runAction(
                          () => backendAdapter.updateUser(userId, patch),
                          'Đã cập nhật thông tin & chức danh nhân sự.',
                          { sync: 'upsert:users' }
                        );
                      }
                      store.editUser(userId, patch);
                      refresh();
                      notify('Đã cập nhật thông tin & chức danh nhân sự.');
                    }}
                    onUpdateUserRole={(userId, systemRole) =>
                      runAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.updateUserRole(userId, systemRole)
                          : store.updateUserRole(userId, systemRole)),
                        'Đã cập nhật vai trò hệ thống.',
                        { sync: 'upsert:users' }
                      )
                    }
                    onUpdateProjectMembers={(projectId, memberIds) =>
                      runAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.updateProjectMembers(projectId, memberIds)
                          : store.updateProjectMembers(projectId, memberIds)),
                        'Đã cập nhật danh sách nhân sự được phân vào dự án.',
                        { sync: 'upsert:projects' }
                      )
                    }
                    onBulkImportUsers={(rows) => {
                      if (backendMode === 'live') {
                        return runAction(
                          () => backendAdapter.bulkCreateUsers(rows),
                          `Đã import ${rows.length} nhân sự.`,
                          { sync: 'upsert:users' }
                        );
                      }
                      const res = store.bulkAddUsers(rows);
                      refresh();
                      notify(`Đã import ${res.added} nhân sự${res.skipped ? ` (bỏ qua ${res.skipped} dòng lỗi)` : ''}.`);
                    }}
                    isLeader={leaderMode}
                    onFetchTelegramStatus={() => (
                      backendMode === 'live'
                        ? backendAdapter.fetchTelegramStatus()
                        : Promise.resolve({
                          enabled: false,
                          ready: false,
                          tokenConfigured: false,
                          groupConfigured: false,
                          groupChatId: '',
                          linkedUsersCount: state.users.filter((u) => u.telegramUsername).length,
                          chatLinkedCount: 0,
                          totalActiveUsers: state.users.length
                        })
                    )}
                    onSendTelegramTest={(message) => {
                      if (backendMode !== 'live') {
                        throw new Error('Cần kết nối Backend Live để gửi tin nhắn Telegram thật.');
                      }
                      return backendAdapter.sendTelegramTestMessage(message);
                    }}
                  />
                )}

                {effectiveTab === 'bidding' && (
                  <BiddingPage
                    bidPackages={accessibleBidPackages}
                    users={state.users}
                    bidTasks={state.projectTasks || []}
                    initialSelectedBidId={biddingJump.bidId}
                    initialStep={biddingJump.step}
                    jumpStamp={biddingJump.stamp}
                    onLoadBidTasks={async (bidId) => {
                      if (backendMode !== 'live' || !bidId) return;
                      const tasks = await backendAdapter.fetchBidTasks(bidId).catch(() => null);
                      if (Array.isArray(tasks)) {
                        store.mergeSlice({ bidPackageId: bidId, projectTasks: tasks });
                        refresh();
                      }
                    }}
                    onCreateBidTask={(bidId, input) =>
                      runBidTaskMutation(
                        bidId,
                        () => (backendMode === 'live' ? backendAdapter.createBidTask(bidId, input) : store.addBidTask(bidId, input)),
                        'Đã thêm đầu việc mới cho gói thầu.'
                      )
                    }
                    onApplyBidTaskTemplate={(bidId, mode) =>
                      runBidTaskMutation(
                        bidId,
                        () => (backendMode === 'live' ? backendAdapter.applyBidTaskTemplate(bidId, mode) : store.applyBidTaskTemplate(bidId, mode)),
                        'Đã nạp bộ khung mẫu đầu việc 2 giai đoạn.'
                      )
                    }
                    onUpdateBidTask={(bidId, taskId, patch) =>
                      runBidTaskMutation(
                        bidId,
                        () => (backendMode === 'live' ? backendAdapter.updateBidTask(bidId, taskId, patch) : store.editBidTask(bidId, taskId, patch)),
                        'Đã cập nhật đầu việc gói thầu.'
                      )
                    }
                    onClaimBidTask={(bidId, taskId) =>
                      runBidTaskMutation(
                        bidId,
                        () => (backendMode === 'live' ? backendAdapter.claimBidTask(bidId, taskId) : store.claimBidTask(bidId, taskId)),
                        'Bạn đã tự nhận đầu việc gói thầu.'
                      )
                    }
                    onDeleteBidTask={(bidId, taskId) =>
                      runBidTaskMutation(
                        bidId,
                        () => (backendMode === 'live' ? backendAdapter.deleteBidTask(bidId, taskId) : store.removeBidTask(bidId, taskId)),
                        'Đã xóa đầu việc gói thầu.'
                      )
                    }
                    onCreatePackage={async (input) => {
                      const created = await runBidAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.createBidPackage({ ...input, createdBy: input.createdBy || currentUser?.id })
                          : store.addBidPackage(input)),
                        'Đã tạo thư mục gói thầu mới.'
                      );
                      if (created?.id) {
                        setActiveEntityKey(`bid:${created.id}`);
                        writeStoredValue(ACTIVE_ENTITY_STORAGE_KEY, `bid:${created.id}`);
                        setBiddingJump({ bidId: created.id, step: 1, stamp: Date.now() });
                      }
                      return created;
                    }}
                    onUpdateStep1={(bidId, patch) =>
                      runBidAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.updateBidStep1(bidId, patch)
                          : store.updateBidStep1(bidId, patch)),
                        'Đã cập nhật Bước 1 (Báo giá).'
                      )
                    }
                    onAddStep1File={(bidId, fileInput) =>
                      runBidAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.addBidStep1File(bidId, fileInput)
                          : store.addBidStep1File(bidId, fileInput)),
                        'Đã tải file báo giá.'
                      )
                    }
                    onUpdateStep2={(bidId, patch) =>
                      runBidAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.updateBidStep2(bidId, patch)
                          : store.updateBidStep2(bidId, patch)),
                        'Đã cập nhật Bước 2 (Lập dự toán).'
                      )
                    }
                    onAddStep2File={(bidId, fileInput) =>
                      runBidAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.addBidStep2File(bidId, fileInput)
                          : store.addBidStep2File(bidId, fileInput)),
                        'Đã tải file dự toán.'
                      )
                    }
                    onInitStep3={(bidId, input) =>
                      runBidAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.updateBidStep3(bidId, input)
                          : store.initBidStep3(bidId, input)),
                        'Đã khởi tạo Bước 3 (Checklist 6 hồ sơ).'
                      )
                    }
                    onUpdateStep3={(bidId, patch) =>
                      runBidAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.updateBidStep3(bidId, patch)
                          : store.updateBidStep3(bidId, patch)),
                        'Đã cập nhật khung thời gian Bước 3.'
                      )
                    }
                    onAddStep3Doc={(bidId, input) =>
                      runBidAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.addBidStep3Doc(bidId, input)
                          : store.addBidStep3Doc(bidId, input)),
                        'Đã thêm hồ sơ bổ sung.'
                      )
                    }
                    onUpdateStep3Doc={(bidId, docId, patch) =>
                      runBidAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.updateBidStep3Doc(bidId, docId, patch)
                          : store.updateBidStep3Doc(bidId, docId, patch)),
                        'Đã cập nhật hạn nội bộ hồ sơ.'
                      )
                    }
                    onUploadStep3DocFile={(bidId, docId, fileInput) =>
                      runBidAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.uploadBidStep3DocFile(bidId, docId, fileInput)
                          : store.uploadBidStep3DocFile(bidId, docId, fileInput)),
                        'Đã tải lên hồ sơ Bước 3.'
                      )
                    }
                    onRemoveStep3DocFile={(bidId, docId, fileId) =>
                      runBidAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.removeBidStep3DocFile(bidId, docId, fileId)
                          : store.removeBidStep3DocFile(bidId, docId, fileId)),
                        'Đã xóa phiên bản file.'
                      )
                    }
                    onReviewStep3Doc={(bidId, docId, input) =>
                      runBidAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.reviewBidStep3Doc(bidId, docId, input)
                          : store.reviewBidStep3Doc(bidId, docId, input)),
                        'Đã cập nhật trạng thái rà soát hồ sơ.'
                      )
                    }
                    onUnlockStep3Doc={(bidId, docId, input) =>
                      runBidAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.unlockBidStep3Doc(bidId, docId, input)
                          : store.unlockBidStep3Doc(bidId, docId, input)),
                        'Leader đã mở khóa hồ sơ để chỉnh sửa.'
                      )
                    }
                    onFinalizeStep3={(bidId, input) =>
                      runBidAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.finalizeBidStep3(bidId, input)
                          : store.finalizeBidStep3(bidId, input)),
                        'Đã chốt kết quả Bước 3.'
                      )
                    }
                    onUpdateStep4={async (bidId, patch) => {
                      const updated = await runBidAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.updateBidStep4(bidId, patch)
                          : store.updateBidStep4(bidId, patch)),
                        patch?.signStatus === 'da_ky'
                          ? 'Đã xác nhận ký hợp đồng.'
                          : 'Đã cập nhật Bước 4 (Ký hợp đồng).'
                      );
                      if (updated && patch?.signStatus === 'da_ky' && !updated.linkedProjectId) {
                        const converted = await runBidAction(
                          () => (backendMode === 'live'
                            ? backendAdapter.convertBidToProject(bidId)
                            : store.convertBidToProject(bidId)),
                          'Đã tự động mở khóa GĐ2 Triển khai & Cây Địa điểm.'
                        );
                        if (converted?.project?.id) {
                          setActiveProjectId(converted.project.id);
                          const nextKey = `proj:${converted.project.id}`;
                          setActiveEntityKey(nextKey);
                          writeStoredValue(ACTIVE_ENTITY_STORAGE_KEY, nextKey);
                        }
                      }
                    }}
                    onAddStep4File={(bidId, fileInput) =>
                      runBidAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.addBidStep4File(bidId, fileInput)
                          : store.addBidStep4File(bidId, fileInput)),
                        'Đã tải file hợp đồng.'
                      )
                    }
                    onConvertToProject={async (bidId) => {
                      const res = await runBidAction(
                        () => (backendMode === 'live'
                          ? backendAdapter.convertBidToProject(bidId)
                          : store.convertBidToProject(bidId)),
                        'Đã chuyển giao gói thầu thành Dự án triển khai.'
                      );
                      if (res?.project?.id) {
                        setActiveProjectId(res.project.id);
                        const nextKey = `proj:${res.project.id}`;
                        setActiveEntityKey(nextKey);
                        writeStoredValue(ACTIVE_ENTITY_STORAGE_KEY, nextKey);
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
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 overflow-y-auto">
                <form onSubmit={handleCreateProject} className="w-full max-w-2xl bg-white rounded-xl p-5 my-6 max-h-[90vh] overflow-y-auto space-y-3 shadow-xl border border-slate-200">
                  <h3 className="text-base font-bold text-slate-900">
                    {newProjectForm.recordType === RECORD_TYPES.CONTRACT ? 'Tạo Hợp đồng mới (Không dự thầu)' : 'Tạo Dự án mới (Có đấu thầu)'}
                  </h3>

                  {/* Record type switcher: Project vs Contract */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const existingCodes = [
                          ...(state.projects || []).map((p) => p?.code),
                          ...(state.bidPackages || []).map((b) => b?.code)
                        ].filter(Boolean);
                        setNewProjectForm((prev) => ({
                          ...prev,
                          recordType: RECORD_TYPES.PROJECT,
                          code: prev.code.startsWith('HD-') ? generateMonthlyCode('DA', existingCodes) : prev.code
                        }));
                      }}
                      className={`rounded-lg border px-3 py-2 text-left text-xs transition cursor-pointer ${newProjectForm.recordType !== RECORD_TYPES.CONTRACT
                          ? 'border-blue-500 bg-blue-50 text-blue-900 font-bold ring-1 ring-blue-500/30'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                    >
                      <div>Dự án (Đấu thầu)</div>
                      <div className="text-[10px] font-normal text-slate-500">Đủ 8 bước GĐ1 Đấu thầu &amp; GĐ2 Triển khai</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const existingCodes = [
                          ...(state.projects || []).map((p) => p?.code),
                          ...(state.bidPackages || []).map((b) => b?.code)
                        ].filter(Boolean);
                        setNewProjectForm((prev) => ({
                          ...prev,
                          recordType: RECORD_TYPES.CONTRACT,
                          sourceBidPackageId: '',
                          code: prev.code.startsWith('DA-') ? generateMonthlyCode('HD', existingCodes) : prev.code
                        }));
                      }}
                      className={`rounded-lg border px-3 py-2 text-left text-xs transition cursor-pointer ${newProjectForm.recordType === RECORD_TYPES.CONTRACT
                          ? 'border-teal-500 bg-teal-50 text-teal-900 font-bold ring-1 ring-teal-500/30'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                    >
                      <div>Hợp đồng (Không dự thầu)</div>
                      <div className="text-[10px] font-normal text-slate-500">Bỏ bước Đấu thầu, tự chọn các bước cần làm</div>
                    </button>
                  </div>

                  {newProjectForm.recordType === RECORD_TYPES.CONTRACT && (
                    <WorkflowStepsSelector
                      selectedSteps={newProjectForm.enabledSteps}
                      onChange={(nextSteps) => setNewProjectForm((prev) => ({ ...prev, enabledSteps: nextSteps }))}
                    />
                  )}

                  {/* Source Signed Bid Package Selector (optional template for Project) */}
                  {newProjectForm.recordType !== RECORD_TYPES.CONTRACT && signedAvailableBids.length > 0 && (
                    <div className="rounded-xl bg-blue-50/70 border border-blue-200 p-3 space-y-2">
                      <label className="text-xs font-bold text-blue-900">
                        Chọn mẫu từ Gói thầu đã ký Hợp đồng ({signedAvailableBids.length})
                      </label>
                      <select
                        aria-label="Chọn gói thầu đã ký hợp đồng"
                        value={newProjectForm.sourceBidPackageId}
                        onChange={(e) => applyBidPackageToProjectForm(e.target.value)}
                        className="w-full rounded-lg border border-blue-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800"
                      >
                        <option value="">-- Không chọn (tạo dự án mới từ GĐ1) --</option>
                        {signedAvailableBids.map((pkg) => (
                          <option key={pkg.id} value={pkg.id}>
                            [{pkg.code}] {pkg.displayName} ({countBidFiles(pkg)} file hồ sơ &amp; HĐ)
                          </option>
                        ))}
                      </select>
                      {newProjectForm.sourceBidPackageId && (
                        <div className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                          Tự động kế thừa toàn bộ <strong>{countBidFiles(signedAvailableBids.find((b) => b.id === newProjectForm.sourceBidPackageId))} file tài liệu &amp; Hợp đồng</strong> từ Bước 1–4 Đấu thầu.
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {newProjectForm.recordType === RECORD_TYPES.CONTRACT ? 'Mã hợp đồng' : 'Mã dự án'} <span className="text-rose-500">*</span>
                      </label>
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          required
                          value={newProjectForm.code}
                          onChange={(e) => setNewProjectForm({ ...newProjectForm, code: e.target.value })}
                          placeholder={newProjectForm.recordType === RECORD_TYPES.CONTRACT ? 'VD: 176/HĐ' : 'VD: DA-202612-001'}
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono"
                        />
                        <button
                          type="button"
                          title="Tự sinh mã"
                          aria-label="Tự sinh mã"
                          onClick={() => {
                            const existingCodes = [
                              ...(state.projects || []).map((p) => p?.code),
                              ...(state.bidPackages || []).map((b) => b?.code)
                            ].filter(Boolean);
                            const prefix = newProjectForm.recordType === RECORD_TYPES.CONTRACT ? 'HD' : 'DA';
                            setNewProjectForm((prev) => ({
                              ...prev,
                              code: generateMonthlyCode(prefix, existingCodes)
                            }));
                          }}
                          className="p-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 text-slate-600 hover:text-blue-600 cursor-pointer shrink-0"
                        >
                          <Wand2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {newProjectForm.recordType === RECORD_TYPES.CONTRACT ? 'Tên hợp đồng' : 'Tên dự án'} <span className="text-rose-500">*</span>
                      </label>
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
                    <button type="submit" className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">
                      {newProjectForm.recordType === RECORD_TYPES.CONTRACT ? 'Tạo hợp đồng' : 'Tạo dự án'}
                    </button>
                  </div>
                </form>
              </div>
            )}
            {editingProject && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
                <form onSubmit={handleSaveEditProject} className="w-full max-w-lg bg-white rounded-xl p-5 space-y-3 shadow-xl border border-slate-200">
                  <h3 className="text-base font-bold text-slate-900">Chỉnh sửa dự án</h3>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Mã dự án <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={editProjectForm.code}
                        onChange={(e) => setEditProjectForm({ ...editProjectForm, code: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Tên dự án <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={editProjectForm.name}
                        onChange={(e) => setEditProjectForm({ ...editProjectForm, name: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Leader phụ trách</label>
                      <select
                        value={editProjectForm.leaderId}
                        onChange={(e) => setEditProjectForm({ ...editProjectForm, leaderId: e.target.value })}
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
                        value={editProjectForm.totalBudget}
                        onChange={(e) => setEditProjectForm({ ...editProjectForm, totalBudget: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Định mức CP ngoài</label>
                      <input
                        type="number"
                        min="0"
                        value={editProjectForm.externalCostBudget}
                        onChange={(e) => setEditProjectForm({ ...editProjectForm, externalCostBudget: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Mô tả</label>
                    <textarea
                      rows={2}
                      value={editProjectForm.description}
                      onChange={(e) => setEditProjectForm({ ...editProjectForm, description: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button type="button" onClick={() => setEditingProject(null)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer">Hủy</button>
                    <button type="submit" className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">Lưu thay đổi</button>
                  </div>
                </form>
              </div>
            )}
            <FileViewerModal
              file={viewingFile}
              users={state.users}
              onClose={() => setViewingFile(null)}
            />
            {currentUser?.mustChangePassword && (
              <ForceChangePasswordModal
                user={currentUser}
                onSubmit={async (currentPassword, newPassword) => {
                  if (backendMode === 'live') {
                    const updated = await backendAdapter.changePassword(currentPassword, newPassword);
                    const nextUser = { ...currentUser, ...(updated || {}), mustChangePassword: false };
                    store.setAuthenticatedUser(nextUser);
                    store.upsertEntity('users', nextUser);
                  } else {
                    store.editUser(currentUser.id, { password: newPassword, mustChangePassword: false });
                  }
                  refresh();
                  notify('Đã đổi mật khẩu thành công.');
                }}
                onLogout={handleLogout}
              />
            )}
          </div>
        </FileViewerProvider>
      </ConfirmProvider>
    </AuthProvider>
  );
}

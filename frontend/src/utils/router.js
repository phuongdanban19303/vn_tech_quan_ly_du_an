/**
 * Lightweight zero-dependency SPA History Router (HTML5 History API).
 * Supports clean URLs:
 *  - /login
 *  - /portfolio
 *  - /bidding
 *  - /projects/:projectId/dashboard
 *  - /projects/:projectId/fulfillment
 *  - /projects/:projectId/allocations
 *  - /projects/:projectId/locations
 *  - /partners
 *  - /users
 */

export const PROJECT_SCOPED_TABS = new Set(['dashboard', 'order_tracking', 'fulfillment', 'locations']);
export const LEADER_ONLY_TABS = new Set(['portfolio', 'users']);
export const GLOBAL_TABS = new Set([
  'projects_hub',
  'tasks',
  'documents',
  'portfolio',
  'bidding',
  'daily_tasks',
  'daily_tickets',
  'my_daily_tasks',
  'daily_overview',
  'daily_documents',
  'products',
  'partners',
  'users'
]);

function safeDecode(segment) {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/**
 * Parse a browser pathname into { tab, projectId }.
 * @param {string | null | undefined} rawPath
 * @returns {{ tab: string, projectId: string }}
 */
export function parseRoute(rawPath) {
  if (!rawPath || typeof rawPath !== 'string') {
    return { tab: 'dashboard', projectId: '' };
  }
  const clean = rawPath.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  if (clean === '/' || clean === '/dashboard') {
    return { tab: 'dashboard', projectId: '' };
  }
  if (clean === '/login') {
    return { tab: 'login', projectId: '' };
  }

  const parts = clean.split('/').filter(Boolean);
  if (parts.length === 1 && (parts[0] === 'projects' || parts[0] === 'projects_hub')) {
    return { tab: 'projects_hub', projectId: '' };
  }
  if (parts.length === 1 && (parts[0] === 'my-tasks' || parts[0] === 'my_tasks' || parts[0] === 'tasks')) {
    return { tab: 'tasks', projectId: '' };
  }
  if (parts.length === 1 && (parts[0] === 'daily-tasks' || parts[0] === 'daily_tasks')) {
    return { tab: 'daily_tasks', projectId: '' };
  }
  if (parts.length === 1 && (parts[0] === 'daily-tickets' || parts[0] === 'daily_tickets')) {
    return { tab: 'daily_tickets', projectId: '' };
  }
  if (parts.length === 1 && (parts[0] === 'my-daily-tasks' || parts[0] === 'my_daily_tasks')) {
    return { tab: 'my_daily_tasks', projectId: '' };
  }
  if (parts.length === 1 && (parts[0] === 'daily-overview' || parts[0] === 'daily_overview')) {
    return { tab: 'daily_overview', projectId: '' };
  }
  if (parts.length === 1 && (parts[0] === 'daily-documents' || parts[0] === 'daily_documents')) {
    return { tab: 'daily_documents', projectId: '' };
  }
  if (parts.length === 1 && (parts[0] === 'order-tracking' || parts[0] === 'order_tracking')) {
    return { tab: 'order_tracking', projectId: '' };
  }
  if (parts.length === 1 && GLOBAL_TABS.has(parts[0])) {
    return { tab: parts[0], projectId: '' };
  }
  if (parts.length === 1 && PROJECT_SCOPED_TABS.has(parts[0])) {
    return { tab: parts[0], projectId: '' };
  }
  if (parts[0] === 'projects' && parts.length >= 2) {
    const projectId = safeDecode(parts[1]);
    const subTab = parts[2] || 'dashboard';
    if (subTab === 'order-tracking' || subTab === 'order_tracking') {
      return { tab: 'order_tracking', projectId };
    }
    if (subTab === 'allocations') {
      return { tab: 'fulfillment', projectId };
    }
    if (subTab === 'tasks') {
      return { tab: 'tasks', projectId };
    }
    if (PROJECT_SCOPED_TABS.has(subTab)) {
      return { tab: subTab, projectId };
    }
    return { tab: 'dashboard', projectId };
  }

  return { tab: 'dashboard', projectId: '' };
}

/**
 * Build a clean URL path from { tab, projectId }.
 * @param {{ tab: string, projectId?: string }} params
 * @returns {string}
 */
export function buildRoutePath({ tab, projectId = '' }) {
  if (tab === 'login') {
    return '/login';
  }
  if (tab === 'projects_hub') return '/projects';
  if (tab === 'my_tasks' || tab === 'tasks') {
    return '/tasks';
  }
  if (tab === 'daily_tasks') return '/daily-tasks';
  if (tab === 'daily_tickets') return '/daily-tickets';
  if (tab === 'my_daily_tasks') return '/my-daily-tasks';
  if (tab === 'daily_overview') return '/daily-overview';
  if (tab === 'daily_documents') return '/daily-documents';
  if (GLOBAL_TABS.has(tab)) {
    return `/${tab}`;
  }
  const safeTab = PROJECT_SCOPED_TABS.has(tab) ? tab : 'dashboard';
  const urlSubTab = safeTab === 'order_tracking' ? 'order-tracking' : safeTab;
  if (projectId && String(projectId).trim()) {
    return `/projects/${encodeURIComponent(String(projectId).trim())}/${urlSubTab}`;
  }
  return `/${urlSubTab}`;
}

/**
 * Enforce role guard on a parsed route.
 * @param {{ tab: string, projectId: string }} route
 * @param {boolean} isLeader
 * @param {string} fallbackProjectId
 * @returns {{ tab: string, projectId: string }}
 */
export function resolveAuthorizedRoute(route, isLeader, fallbackProjectId = '') {
  const rawTab = route?.tab || 'dashboard';
  const tab = rawTab === 'my_tasks' ? 'tasks' : rawTab;
  const projectId = route?.projectId || fallbackProjectId || '';

  if (!isLeader && LEADER_ONLY_TABS.has(tab)) {
    return fallbackProjectId
      ? { tab: 'dashboard', projectId: fallbackProjectId }
      : { tab: 'bidding', projectId: '' };
  }

  if (PROJECT_SCOPED_TABS.has(tab)) {
    return { tab, projectId };
  }

  if (tab === 'tasks') {
    return { tab: 'tasks', projectId: route?.projectId || '' };
  }

  return { tab: GLOBAL_TABS.has(tab) ? tab : 'dashboard', projectId: '' };
}

/**
 * Push or replace browser URL without full page reload.
 * @param {string} path
 * @param {{ replace?: boolean }} options
 */
export function navigateTo(path, { replace = false } = {}) {
  if (typeof window === 'undefined' || !window.history) return;
  const current = window.location.pathname || '/';
  if (current === path) return;
  try {
    if (replace) {
      window.history.replaceState({}, '', path);
    } else {
      window.history.pushState({}, '', path);
    }
  } catch {
    // Ignore history API errors in restricted test environments
  }
}

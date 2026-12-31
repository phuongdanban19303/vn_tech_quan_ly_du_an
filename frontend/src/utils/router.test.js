import { describe, expect, it } from 'vitest';
import {
  buildRoutePath,
  parseRoute,
  resolveAuthorizedRoute
} from './router.js';

describe('SPA URL Router (SPEC-012)', () => {
  it('parses all standard application routes accurately', () => {
    expect(parseRoute('/login')).toEqual({ tab: 'login', projectId: '' });
    expect(parseRoute('/tasks')).toEqual({ tab: 'tasks', projectId: '' });
    expect(parseRoute('/my-tasks')).toEqual({ tab: 'tasks', projectId: '' });
    expect(parseRoute('/portfolio/')).toEqual({ tab: 'portfolio', projectId: '' });
    expect(parseRoute('/bidding')).toEqual({ tab: 'bidding', projectId: '' });
    expect(parseRoute('/products')).toEqual({ tab: 'products', projectId: '' });
    expect(parseRoute('/partners')).toEqual({ tab: 'partners', projectId: '' });
    expect(parseRoute('/users')).toEqual({ tab: 'users', projectId: '' });
    expect(parseRoute('/projects/proj-yb04/dashboard')).toEqual({ tab: 'dashboard', projectId: 'proj-yb04' });
    expect(parseRoute('/projects/proj-yb04/order-tracking')).toEqual({ tab: 'order_tracking', projectId: 'proj-yb04' });
    expect(parseRoute('/projects/proj-yb04/order_tracking')).toEqual({ tab: 'order_tracking', projectId: 'proj-yb04' });
    expect(parseRoute('/projects/proj-yb04/tasks')).toEqual({ tab: 'tasks', projectId: 'proj-yb04' });
    expect(parseRoute('/projects/proj-yb04/fulfillment')).toEqual({ tab: 'fulfillment', projectId: 'proj-yb04' });
    expect(parseRoute('/projects/proj-yb04/allocations')).toEqual({ tab: 'fulfillment', projectId: 'proj-yb04' });
    expect(parseRoute('/projects/proj-yb04/locations')).toEqual({ tab: 'locations', projectId: 'proj-yb04' });
    expect(parseRoute('/projects/proj%2001/dashboard')).toEqual({ tab: 'dashboard', projectId: 'proj 01' });
  });

  it('falls back safely on root, empty, null, or unknown paths', () => {
    expect(parseRoute('/')).toEqual({ tab: 'dashboard', projectId: '' });
    expect(parseRoute('')).toEqual({ tab: 'dashboard', projectId: '' });
    expect(parseRoute(null)).toEqual({ tab: 'dashboard', projectId: '' });
    expect(parseRoute('/unknown/path/123')).toEqual({ tab: 'dashboard', projectId: '' });
  });

  it('builds canonical clean URLs for every tab and project', () => {
    expect(buildRoutePath({ tab: 'login' })).toBe('/login');
    expect(buildRoutePath({ tab: 'my_tasks' })).toBe('/tasks');
    expect(buildRoutePath({ tab: 'portfolio' })).toBe('/portfolio');
    expect(buildRoutePath({ tab: 'bidding' })).toBe('/bidding');
    expect(buildRoutePath({ tab: 'products' })).toBe('/products');
    expect(buildRoutePath({ tab: 'partners' })).toBe('/partners');
    expect(buildRoutePath({ tab: 'users' })).toBe('/users');
    expect(buildRoutePath({ tab: 'tasks', projectId: 'proj-yb04' })).toBe('/tasks');
    expect(buildRoutePath({ tab: 'fulfillment', projectId: 'proj-yb04' })).toBe('/projects/proj-yb04/fulfillment');
    expect(buildRoutePath({ tab: 'order_tracking', projectId: 'proj-yb04' })).toBe('/projects/proj-yb04/order-tracking');
    expect(buildRoutePath({ tab: 'dashboard', projectId: '' })).toBe('/dashboard');
    expect(parseRoute('/daily-tasks')).toEqual({ tab: 'daily_tasks', projectId: '' });
    expect(parseRoute('/daily-tickets')).toEqual({ tab: 'daily_tickets', projectId: '' });
    expect(parseRoute('/my-daily-tasks')).toEqual({ tab: 'my_daily_tasks', projectId: '' });
    expect(parseRoute('/daily-overview')).toEqual({ tab: 'daily_overview', projectId: '' });
    expect(buildRoutePath({ tab: 'daily_tasks' })).toBe('/daily-tasks');
    expect(buildRoutePath({ tab: 'daily_tickets' })).toBe('/daily-tickets');
    expect(buildRoutePath({ tab: 'my_daily_tasks' })).toBe('/my-daily-tasks');
    expect(buildRoutePath({ tab: 'daily_overview' })).toBe('/daily-overview');
  });

  it('blocks STAFF from LEADER-only routes and redirects cleanly', () => {
    expect(resolveAuthorizedRoute({ tab: 'portfolio', projectId: '' }, false, 'proj-1'))
      .toEqual({ tab: 'dashboard', projectId: 'proj-1' });
    expect(resolveAuthorizedRoute({ tab: 'users', projectId: '' }, false, ''))
      .toEqual({ tab: 'bidding', projectId: '' });
    expect(resolveAuthorizedRoute({ tab: 'portfolio', projectId: '' }, true, 'proj-1'))
      .toEqual({ tab: 'portfolio', projectId: '' });
    expect(resolveAuthorizedRoute({ tab: 'my_tasks', projectId: '' }, false, ''))
      .toEqual({ tab: 'tasks', projectId: '' });
    expect(resolveAuthorizedRoute({ tab: 'tasks', projectId: 'proj-1' }, false, ''))
      .toEqual({ tab: 'tasks', projectId: 'proj-1' });
  });
});

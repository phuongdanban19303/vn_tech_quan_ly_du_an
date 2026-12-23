import { describe, expect, it } from 'vitest';
import {
  buildUnifiedProjectEntities,
  filterProjectScopedDocs,
  filterProjectScopedTasks,
  resolveEntityContext
} from './workspaceContext.js';

describe('SPEC-026 F1: workspaceContext helper', () => {
  const sampleBidOpen = {
    id: 'bid-1',
    code: 'BID-001',
    displayName: 'Gói thầu Ba Vì',
    overallStatus: 'step3_bidding',
    linkedProjectId: null,
    step4: { signStatus: 'cho_ky' }
  };

  const sampleBidWon = {
    id: 'bid-2',
    code: 'BID-002',
    displayName: 'Gói thầu Sơn Tây',
    overallStatus: 'won_contract_signed',
    linkedProjectId: 'proj-2',
    step4: { signStatus: 'da_ky' }
  };

  const sampleProjectLinked = {
    id: 'proj-2',
    code: 'PRJ-002',
    name: 'Dự án Sơn Tây',
    status: 'in_progress',
    sourceBidPackageId: 'bid-2'
  };

  const sampleProjectDirect = {
    id: 'proj-3',
    code: 'PRJ-003',
    name: 'Dự án tạo thẳng',
    status: 'completed',
    sourceBidPackageId: null
  };

  it('xử lý an toàn null/undefined/mảng rỗng', () => {
    expect(buildUnifiedProjectEntities(null, undefined)).toEqual([]);
    expect(resolveEntityContext([], 'proj:unknown')).toBeNull();
    expect(filterProjectScopedTasks(null, null)).toEqual([]);
    expect(filterProjectScopedDocs(undefined, null)).toEqual([]);
  });

  it('hợp nhất gói thầu và dự án không bị trùng, tính đúng isExecutionUnlocked', () => {
    const entities = buildUnifiedProjectEntities(
      [sampleProjectLinked, sampleProjectDirect],
      [sampleBidOpen, sampleBidWon]
    );

    expect(entities).toHaveLength(3);

    const openBid = entities.find((e) => e.bidPackageId === 'bid-1');
    expect(openBid.stage).toBe('bidding');
    expect(openBid.isExecutionUnlocked).toBe(false);
    expect(openBid.projectId).toBeNull();

    const wonLinked = entities.find((e) => e.projectId === 'proj-2');
    expect(wonLinked.bidPackageId).toBe('bid-2');
    expect(wonLinked.stage).toBe('execution');
    expect(wonLinked.isExecutionUnlocked).toBe(true);

    const directDone = entities.find((e) => e.projectId === 'proj-3');
    expect(directDone.bidPackageId).toBeNull();
    expect(directDone.stage).toBe('completed');
    expect(directDone.isExecutionUnlocked).toBe(true);
  });

  it('mở khóa GĐ2 ngay khi GĐ1 đã ký hợp đồng kể cả chưa tạo project', () => {
    const signedBid = {
      id: 'bid-4',
      code: 'BID-004',
      displayName: 'Đã ký chờ chuyển giao',
      overallStatus: 'won_contract_signed',
      linkedProjectId: null,
      step4: { signStatus: 'da_ky' }
    };
    const [entity] = buildUnifiedProjectEntities([], [signedBid]);
    expect(entity.isExecutionUnlocked).toBe(true);
  });

  it('resolveEntityContext hỗ trợ tra theo key, bidPackageId hoặc projectId', () => {
    const entities = buildUnifiedProjectEntities(
      [sampleProjectLinked],
      [sampleBidOpen, sampleBidWon]
    );
    expect(resolveEntityContext(entities, 'bid:bid-1')?.code).toBe('BID-001');
    expect(resolveEntityContext(entities, 'proj:proj-2')?.bidPackageId).toBe('bid-2');
    expect(resolveEntityContext(entities, 'bid:bid-2')?.projectId).toBe('proj-2');
    expect(resolveEntityContext(entities, 'proj:missing')).toBeNull();
  });

  it('lọc đúng tasks và documents theo ngữ cảnh dự án/gói thầu đang mở', () => {
    const [linked] = buildUnifiedProjectEntities([sampleProjectLinked], [sampleBidWon]);
    const tasks = [
      { id: 't1', bidPackageId: 'bid-2', projectId: null },
      { id: 't2', bidPackageId: null, projectId: 'proj-2' },
      { id: 't3', bidPackageId: 'bid-1', projectId: null }
    ];
    expect(filterProjectScopedTasks(tasks, linked).map((t) => t.id)).toEqual(['t1', 't2']);

    const docs = [
      { id: 'd1', bidPackageId: 'bid-2', projectId: null },
      { id: 'd2', bidPackageId: null, projectId: 'proj-2' },
      { id: 'd3', bidPackageId: 'bid-1', projectId: null }
    ];
    expect(filterProjectScopedDocs(docs, linked).map((d) => d.id)).toEqual(['d1', 'd2']);
  });
});

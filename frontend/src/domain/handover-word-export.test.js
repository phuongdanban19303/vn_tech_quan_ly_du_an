import { describe, it, expect } from 'vitest';
import {
  buildConstructionHandoverPayload,
  buildConstructionHandoverDocxBlob,
  buildHandoverFileName
} from './handover-word-export.js';

describe('handover-word-export (Bien ban ban giao .docx)', () => {
  const project = {
    id: 'proj-1',
    code: 'DA-YB04',
    name: 'Dự án thiết bị trường học Yên Bài 04'
  };

  const locations = [
    { id: 'loc-root', projectId: 'proj-1', parentId: null, name: 'Xã Yên Bài', active: true },
    {
      id: 'loc-school',
      projectId: 'proj-1',
      parentId: 'loc-root',
      name: 'Trường Tiểu học Yên Bài',
      active: true,
      contacts: [
        { contactRole: 'MANAGER', contactName: 'Cô Lan', phone: '0911000111' },
        { contactRole: 'RECEIVER', contactName: 'Bác Hùng', phone: '0988777666' }
      ]
    }
  ];

  const users = [
    { id: 'user-1', fullName: 'Nguyễn Văn A', phone: '0901234567' }
  ];

  const installers = [
    { id: 'inst-1', type: 'INSTALLER', name: 'Đội lắp đặt Minh Đức', phone: '0909888777' }
  ];

  const products = [
    { id: 'prod-1', sku: 'TV-65', name: 'Tivi 65 inch', unit: 'Chiếc' },
    { id: 'prod-2', sku: 'GT-01', name: 'Giá treo tivi', unit: 'Bộ' }
  ];

  it('builds complete handover payload from task items, location contacts, installer & supervisor', () => {
    const task = {
      id: 'tc-1',
      code: 'TC-DA-YB04-01',
      workTitle: 'Lắp đặt Tivi phòng học tầng 2',
      locationNodeId: 'loc-school',
      assigneeId: 'user-1',
      installerId: 'inst-1',
      completedAt: '2026-12-26',
      items: [
        { productId: 'prod-1', productName: 'Tivi 65 inch', unit: 'Chiếc', quantity: 10, completedQty: 10 },
        { productId: 'prod-2', productName: 'Giá treo tivi', unit: 'Bộ', quantity: 10, completedQty: 8 }
      ]
    };

    const payload = buildConstructionHandoverPayload({
      project,
      task,
      locations,
      users,
      partners: installers,
      products
    });

    expect(payload.projectName).toBe('Dự án thiết bị trường học Yên Bài 04');
    expect(payload.projectCode).toBe('DA-YB04');
    expect(payload.taskCode).toBe('TC-DA-YB04-01');
    expect(payload.workTitle).toBe('Lắp đặt Tivi phòng học tầng 2');
    expect(payload.handoverDateText).toBe('26/12/2026');
    expect(payload.locationPath).toContain('Trường Tiểu học Yên Bài');
    expect(payload.supervisorName).toBe('Nguyễn Văn A');
    expect(payload.installerName).toBe('Đội lắp đặt Minh Đức');
    expect(payload.managers[0].contactName).toBe('Cô Lan');
    expect(payload.receivers[0].contactName).toBe('Bác Hùng');
    expect(payload.items).toHaveLength(2);
    expect(payload.items[0]).toMatchObject({
      stt: 1,
      sku: 'TV-65',
      productName: 'Tivi 65 inch',
      unit: 'Chiếc',
      quantity: 10
    });
    expect(payload.items[1].quantity).toBe(8);
  });

  it('falls back to linked delivery/procurement items and external workers when task.items is empty', () => {
    const task = {
      id: 'tc-2',
      code: 'TC-DA-YB04-02',
      workTitle: 'Thi công bảng tương tác',
      locationNodeId: 'loc-school',
      assigneeId: 'user-1',
      usesExternalWorkers: true,
      externalWorkers: [
        { name: 'Thợ Nam', phone: '0977111222' }
      ],
      promisedHandoverAt: '2026-12-30',
      items: []
    };

    const linkedBatch = {
      id: 'del-1',
      items: [{ productName: 'Tivi 65 inch', unit: 'Chiếc', quantity: 5 }]
    };

    const payload = buildConstructionHandoverPayload({
      project,
      task,
      linkedBatch,
      locations,
      users,
      partners: [],
      products
    });

    expect(payload.installerName).toContain('Thợ Nam');
    expect(payload.handoverDateText).toBe('30/12/2026');
    expect(payload.items).toHaveLength(1);
    expect(payload.items[0].sku).toBe('TV-65');
    expect(payload.items[0].quantity).toBe(5);
  });

  it('throws on invalid input (missing task or project)', () => {
    expect(() => buildConstructionHandoverPayload({ project: null, task: {} })).toThrow();
    expect(() => buildConstructionHandoverPayload({ project, task: null })).toThrow();
  });

  it('builds a valid .docx Blob and clean filename', async () => {
    const payload = buildConstructionHandoverPayload({
      project,
      task: {
        id: 'tc-3',
        code: 'TC-01',
        workTitle: 'Lắp đặt thiết bị',
        locationNodeId: 'loc-school',
        items: [{ productId: 'prod-1', productName: 'Tivi 65 inch', unit: 'Chiếc', quantity: 2 }]
      },
      locations,
      users,
      partners: installers,
      products
    });

    const blob = await buildConstructionHandoverDocxBlob(payload);
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.size).toBeGreaterThan(1000);
    expect(buildHandoverFileName('TC-01')).toBe('Bien-ban-ban-giao-TC-01.docx');
  });
});

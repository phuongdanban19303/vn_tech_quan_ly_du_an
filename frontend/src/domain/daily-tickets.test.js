import { describe, expect, it } from 'vitest';
import {
  DAILY_TICKET_FILTERS,
  createDailyTicket,
  extractMentionQueryAtCursor,
  filterDailyTickets,
  linkTaskToDailyTicket,
  normalizeMentionSearch,
  splitContentWithMentions
} from './daily-tickets.js';

describe('SPEC-031 F2: daily-tickets pure domain', () => {
  const actorA = { id: 'u-1', fullName: 'Nguyễn Văn Minh' };
  const actorB = { id: 'u-2', fullName: 'Ngọc Điệp' };

  it('throws on null/undefined or completely empty ticket (no text and no attachments)', () => {
    expect(() => createDailyTicket(null, { actor: actorA })).toThrow();
    expect(() => createDailyTicket({ content: '   ', attachments: [] }, { actor: actorA })).toThrow();
  });

  it('creates image-only ticket (no text required) and text+file ticket with TK- code', () => {
    const imgTicket = createDailyTicket(
      {
        content: '',
        attachments: [{ fileName: 'zalo-chat.png', mimeType: 'image/png', dataUrl: 'data:image/png;base64,AAA' }]
      },
      { actor: actorA, existingTickets: [], now: '2026-12-31T08:30:00+07:00' }
    );
    expect(imgTicket.code).toMatch(/^TK-202612-001$/);
    expect(imgTicket.attachments).toHaveLength(1);
    expect(imgTicket.linkedTasks).toEqual([]);
    expect(imgTicket.createdByName).toBe('Nguyễn Văn Minh');

    const textTicket = createDailyTicket(
      { content: 'Anh B yêu cầu gửi hợp đồng' },
      { actor: actorA, existingTickets: [imgTicket], now: '2026-12-31T08:35:00+07:00' }
    );
    expect(textTicket.code).toBe('TK-202612-002');
  });

  it('allows multiple staff to link multiple tasks to the same ticket and filters accurately', () => {
    const tk1 = createDailyTicket(
      { content: 'Gửi hợp đồng + xuất hóa đơn cho Hải Sơn' },
      { actor: actorA, existingTickets: [], now: '2026-12-31T08:30:00+07:00' }
    );
    const tk2 = createDailyTicket(
      { content: 'Kiểm tra lịch bảo hành điều hòa' },
      { actor: actorA, existingTickets: [tk1], now: '2026-12-31T08:35:00+07:00' }
    );

    const updated1 = linkTaskToDailyTicket(
      tk1,
      { id: 'dt-1', title: 'Gửi bản mềm hợp đồng' },
      { actor: actorB, now: '2026-12-31T08:40:00+07:00' }
    );
    const updated2 = linkTaskToDailyTicket(
      updated1,
      { id: 'dt-2', title: 'Xuất hóa đơn VAT' },
      { actor: actorA, now: '2026-12-31T08:45:00+07:00' }
    );

    expect(updated2.linkedTasks).toHaveLength(2);
    expect(updated2.linkedTasks[0].createdByName).toBe('Ngọc Điệp');
    expect(updated2.linkedTasks[1].createdByName).toBe('Nguyễn Văn Minh');

    const all = [updated2, tk2];
    expect(filterDailyTickets(all, { statusFilter: DAILY_TICKET_FILTERS.OPEN })).toHaveLength(1);
    expect(filterDailyTickets(all, { statusFilter: DAILY_TICKET_FILTERS.CONVERTED })).toHaveLength(1);
    expect(filterDailyTickets(all, { query: 'hải sơn' })).toHaveLength(1);
  });

  it('detects @mention token at cursor (ignoring emails) and splits highlighted mention segments', () => {
    expect(extractMentionQueryAtCursor('Nhờ @diep', 9)).toEqual({ start: 4, end: 9, query: 'diep' });
    expect(extractMentionQueryAtCursor('abc@gmail.com', 13)).toBeNull();
    expect(normalizeMentionSearch('Ngọc Điệp')).toBe('ngoc diep');

    const segments = splitContentWithMentions(
      'Nhờ @Ngọc Điệp gửi hợp đồng cho @Duy Phương nhé',
      [{ fullName: 'Ngọc Điệp' }, { fullName: 'Duy Phương' }]
    );
    expect(segments.filter((s) => s.isMention).map((s) => s.text)).toEqual(['@Ngọc Điệp', '@Duy Phương']);
  });
});

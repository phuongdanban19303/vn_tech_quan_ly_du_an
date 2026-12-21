import { describe, expect, it } from 'vitest';
import {
  DOC_DEADLINE_STATUSES,
  DOC_UPLOAD_STATUSES,
  evaluateDocumentStatus,
  summarizeProjectDocuments
} from './project-documents.js';

describe('SPEC-019 F3: project-documents domain', () => {
  it('đánh giá chính xác trạng thái đã tải / chưa tải, đúng hạn / quá hạn bao nhiêu ngày', () => {
    const overduePending = evaluateDocumentStatus(
      { id: 'd1', dueDate: '2026-12-15', file: null, uploadedAt: null },
      '2026-12-21'
    );
    expect(overduePending.uploadStatus).toBe(DOC_UPLOAD_STATUSES.PENDING);
    expect(overduePending.deadlineStatus).toBe(DOC_DEADLINE_STATUSES.OVERDUE);
    expect(overduePending.overdueDays).toBe(6);

    const onTrackPending = evaluateDocumentStatus(
      { id: 'd2', dueDate: '2026-12-25', file: null, uploadedAt: null },
      '2026-12-21'
    );
    expect(onTrackPending.uploadStatus).toBe(DOC_UPLOAD_STATUSES.PENDING);
    expect(onTrackPending.deadlineStatus).toBe(DOC_DEADLINE_STATUSES.ON_TRACK);
    expect(onTrackPending.overdueDays).toBe(0);

    const uploadedOnTime = evaluateDocumentStatus(
      { id: 'd3', dueDate: '2026-12-20', file: { fileName: 'co.pdf' }, uploadedAt: '2026-12-19T10:00:00+07:00' },
      '2026-12-21'
    );
    expect(uploadedOnTime.uploadStatus).toBe(DOC_UPLOAD_STATUSES.UPLOADED);
    expect(uploadedOnTime.deadlineStatus).toBe(DOC_DEADLINE_STATUSES.ON_TIME);
    expect(uploadedOnTime.overdueDays).toBe(0);

    const uploadedLate = evaluateDocumentStatus(
      {
        id: 'd4',
        dueDate: '2026-12-18',
        file: { fileName: 'cq.pdf' },
        uploadedAt: '2026-12-21T09:00:00+07:00',
        lateReason: 'NCC gửi chậm'
      },
      '2026-12-21'
    );
    expect(uploadedLate.uploadStatus).toBe(DOC_UPLOAD_STATUSES.UPLOADED);
    expect(uploadedLate.deadlineStatus).toBe(DOC_DEADLINE_STATUSES.LATE);
    expect(uploadedLate.overdueDays).toBe(3);
  });

  it('tính toán báo cáo tổng quan các file chính xác', () => {
    const docs = [
      { id: 'd1', dueDate: '2026-12-15', file: null }, // overdue pending
      { id: 'd2', dueDate: '2026-12-25', file: null }, // on-track pending
      { id: 'd3', dueDate: '2026-12-20', file: { fileName: 'a.pdf' }, uploadedAt: '2026-12-19' }, // on_time
      { id: 'd4', dueDate: '2026-12-18', file: { fileName: 'b.pdf' }, uploadedAt: '2026-12-21', lateReason: 'Chờ dấu' } // late
    ];
    const summary = summarizeProjectDocuments(docs, '2026-12-21');
    expect(summary).toEqual({
      total: 4,
      uploadedCount: 2,
      pendingCount: 2,
      overduePendingCount: 1,
      completedOnTimeCount: 1,
      completedLateCount: 1
    });
  });
});

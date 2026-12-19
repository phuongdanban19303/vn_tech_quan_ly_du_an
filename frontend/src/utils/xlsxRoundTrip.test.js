import { describe, it, expect } from 'vitest';
import { buildXlsxBytesFromRows, parseCsvTextToRows } from './xlsxWriter.js';
import { readXlsxRowsFromArrayBuffer } from './xlsxReader.js';
import { buildProjectBomCsvTemplate } from '../domain/project-bom-import.js';
import { buildEntityCsvTemplate, IMPORT_ENTITY_TYPES } from '../domain/excel-bulk-import.js';

describe('xlsxWriter + xlsxReader round-trip (.xlsx chuẩn Excel)', () => {
  it('xuất file .xlsx từ mẫu Bảng kê Hàng hóa và đọc ngược lại chính xác tiếng Việt có dấu', async () => {
    const csv = buildProjectBomCsvTemplate();
    const expectedRows = parseCsvTextToRows(csv);
    const bytes = buildXlsxBytesFromRows(expectedRows, 'BangKeHangHoa');
    // Kiểm tra chữ ký ZIP PK\x03\x04
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);

    const parsedBack = await readXlsxRowsFromArrayBuffer(bytes.buffer);
    expect(parsedBack.length).toBe(expectedRows.length);
    expect(parsedBack[0]).toEqual(expectedRows[0]);
    expect(parsedBack[1][0]).toBe(expectedRows[1][0]);
  });

  it('xuất và đọc ngược lại thành công tất cả 6 mẫu Import Excel toàn hệ thống', async () => {
    for (const entityType of Object.values(IMPORT_ENTITY_TYPES)) {
      const rows = parseCsvTextToRows(buildEntityCsvTemplate(entityType));
      const bytes = buildXlsxBytesFromRows(rows, entityType);
      const back = await readXlsxRowsFromArrayBuffer(bytes.buffer);
      expect(back.length).toBe(rows.length);
      expect(back[0]).toEqual(rows[0]);
    }
  });
});

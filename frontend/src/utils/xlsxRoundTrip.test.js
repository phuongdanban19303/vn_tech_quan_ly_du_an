import { describe, it, expect } from 'vitest';
import { buildXlsxBytesFromRows, parseCsvTextToRows } from './xlsxWriter.js';
import { readXlsxRowsFromArrayBuffer, readXlsxWorkbookFromArrayBuffer } from './xlsxReader.js';
import { buildProjectBomCsvTemplate } from '../domain/project-bom-import.js';
import { buildEntityCsvTemplate, IMPORT_ENTITY_TYPES } from '../domain/excel-bulk-import.js';

function buildStoredZipBytes(entries) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { name, content } of entries) {
    const nameBytes = encoder.encode(name);
    const dataBytes = encoder.encode(content);

    const local = new Uint8Array(30 + nameBytes.length + dataBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 0, true); // stored
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(dataBytes, 30 + nameBytes.length);
    localParts.push(local);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centralParts.push(central);

    offset += local.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const out = new Uint8Array(offset + centralSize + eocd.length);
  let pos = 0;
  for (const p of localParts) { out.set(p, pos); pos += p.length; }
  for (const p of centralParts) { out.set(p, pos); pos += p.length; }
  out.set(eocd, pos);
  return out.buffer;
}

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

  it('bỏ qua sheet ẩn/trống ở đầu và đọc đúng sheet hiển thị có dữ liệu', async () => {
    const buffer = buildStoredZipBytes([
      {
        name: 'xl/workbook.xml',
        content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="SGV" sheetId="1" state="hidden" r:id="rId1"/>
    <sheet name="BANG TONG HOP" sheetId="2" r:id="rId2"/>
    <sheet name="CHI TIET" sheetId="3" r:id="rId3"/>
  </sheets>
</workbook>`
      },
      {
        name: 'xl/_rels/workbook.xml.rels',
        content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Target="/xl/worksheets/sheet3.xml"/>
</Relationships>`
      },
      {
        name: 'xl/worksheets/sheet1.xml',
        content: `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData/></worksheet>`
      },
      {
        name: 'xl/worksheets/sheet2.xml',
        content: `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>
          <row r="1"><c r="A1" t="inlineStr"><is><t>STT</t></is></c><c r="B1" t="inlineStr"><is><t>Tổng tiền</t></is></c></row>
          <row r="2"><c r="A2"><v>1</v></c><c r="B2"><v>7210140700</v></c></row>
        </sheetData></worksheet>`
      },
      {
        name: 'xl/worksheets/sheet3.xml',
        content: `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>
          <row r="1"><c r="A1" t="inlineStr"><is><t>Thiết bị A</t></is></c></row>
        </sheetData></worksheet>`
      }
    ]);

    const rows = await readXlsxRowsFromArrayBuffer(buffer);
    expect(rows).toEqual([
      ['STT', 'Tổng tiền'],
      ['1', '7210140700']
    ]);

    const wb = await readXlsxWorkbookFromArrayBuffer(buffer);
    expect(wb.sheets.map((s) => ({ name: s.name, hidden: s.hidden }))).toEqual([
      { name: 'SGV', hidden: true },
      { name: 'BANG TONG HOP', hidden: false },
      { name: 'CHI TIET', hidden: false }
    ]);
    expect(wb.sheets[1].rows).toEqual([
      ['STT', 'Tổng tiền'],
      ['1', '7210140700']
    ]);
    expect(wb.sheets[2].rows).toEqual([['Thiết bị A']]);
  });
});

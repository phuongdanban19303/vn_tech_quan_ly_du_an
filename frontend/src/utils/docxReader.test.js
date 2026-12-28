import { describe, it, expect } from 'vitest';
import { readDocxBlocksFromArrayBuffer } from './docxReader.js';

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
    lv.setUint16(8, 0, true);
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

describe('docxReader formatting & table merges', () => {
  it('đọc đúng căn lề, màu chữ, gạch chân của đoạn văn và gridSpan/vMerge/shading của bảng', async () => {
    const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p>
      <w:pPr><w:jc w:val="center"/></w:pPr>
      <w:r>
        <w:rPr><w:b/><w:color w:val="FF0000"/><w:u w:val="single"/><w:sz w:val="28"/></w:rPr>
        <w:t>PHỤ LỤC 1</w:t>
      </w:r>
    </w:p>
    <w:tbl>
      <w:tr>
        <w:tc>
          <w:tcPr><w:vMerge w:val="restart"/><w:shd w:val="clear" w:fill="D9D9D9"/></w:tcPr>
          <w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t>STT</w:t></w:r></w:p>
        </w:tc>
        <w:tc>
          <w:tcPr><w:gridSpan w:val="2"/><w:shd w:val="clear" w:fill="D9D9D9"/></w:tcPr>
          <w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t>VN TECH</w:t></w:r></w:p>
        </w:tc>
      </w:tr>
      <w:tr>
        <w:tc>
          <w:tcPr><w:vMerge/></w:tcPr>
          <w:p/>
        </w:tc>
        <w:tc>
          <w:p><w:r><w:t>KL</w:t></w:r></w:p>
        </w:tc>
        <w:tc>
          <w:p><w:r><w:t>Thành tiền</w:t></w:r></w:p>
        </w:tc>
      </w:tr>
      <w:tr>
        <w:tc>
          <w:tcPr><w:gridSpan w:val="2"/></w:tcPr>
          <w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:r><w:rPr><w:i/></w:rPr><w:t>Cộng</w:t></w:r></w:p>
        </w:tc>
        <w:tc>
          <w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t>100.000</w:t></w:r></w:p>
        </w:tc>
      </w:tr>
    </w:tbl>
  </w:body>
</w:document>`;

    const buffer = buildStoredZipBytes([{ name: 'word/document.xml', content: docXml }]);
    const blocks = await readDocxBlocksFromArrayBuffer(buffer);

    expect(blocks[0].align).toBe('center');
    expect(blocks[0].runs[0]).toMatchObject({
      text: 'PHỤ LỤC 1',
      bold: true,
      color: '#FF0000',
      underline: true,
      fontSizePt: 14
    });

    const table = blocks[1];
    expect(table.type).toBe('table');
    // Row 0: STT (rowSpan 2, colSpan 1), VN TECH (rowSpan 1, colSpan 2, bgColor #D9D9D9)
    expect(table.rows[0]).toHaveLength(2);
    expect(table.rows[0][0]).toMatchObject({ rowSpan: 2, colSpan: 1, bgColor: '#D9D9D9' });
    expect(table.rows[0][1]).toMatchObject({ rowSpan: 1, colSpan: 2, bgColor: '#D9D9D9' });
    // Row 1: vMerge continuation cell is omitted; only KL and Thành tiền remain
    expect(table.rows[1]).toHaveLength(2);
    expect(table.rows[1][0].paragraphs[0].text).toBe('KL');
    expect(table.rows[1][1].paragraphs[0].text).toBe('Thành tiền');
    // Row 2: Cộng (colSpan 2, right-aligned italic), 100.000 (right-aligned bold)
    expect(table.rows[2][0]).toMatchObject({ colSpan: 2 });
    expect(table.rows[2][0].paragraphs[0].align).toBe('right');
    expect(table.rows[2][0].paragraphs[0].runs[0].italic).toBe(true);
    expect(table.rows[2][1].paragraphs[0].align).toBe('right');
    expect(table.rows[2][1].paragraphs[0].runs[0].bold).toBe(true);
  });
});

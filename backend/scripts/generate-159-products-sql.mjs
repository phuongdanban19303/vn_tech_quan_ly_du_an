import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const EXCEL_PATH = path.resolve('Document/15.12 Thông tin theo dõi quản lý dự án Yên Bài 04.xlsx');
const OUT_SQL_PATH = path.resolve('backend/scripts/import-159-products.sql');

function decodeXml(s) {
  return String(s || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

function readZip(b) {
  let e = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i -= 1) {
    if (b.readUInt32LE(i) === 0x06054b50) {
      e = i;
      break;
    }
  }
  const sz = b.readUInt32LE(e + 12);
  const off = b.readUInt32LE(e + 16);
  const res = new Map();
  let o = off;
  while (o < off + sz) {
    if (b.readUInt32LE(o) !== 0x02014b50) break;
    const m = b.readUInt16LE(o + 10);
    const c = b.readUInt32LE(o + 20);
    const nl = b.readUInt16LE(o + 28);
    const el = b.readUInt16LE(o + 30);
    const cl = b.readUInt16LE(o + 32);
    const lh = b.readUInt32LE(o + 42);
    const name = b.toString('utf8', o + 46, o + 46 + nl);
    o += 46 + nl + el + cl;
    const lnl = b.readUInt16LE(lh + 26);
    const lel = b.readUInt16LE(lh + 28);
    const d = b.subarray(lh + 30 + lnl + lel, lh + 30 + lnl + lel + c);
    res.set(name, (m === 8 ? zlib.inflateRawSync(d) : d).toString('utf8'));
  }
  return res;
}

function inferCategory(name, rawCategory) {
  const normalized = (rawCategory || '').trim().toUpperCase();
  if (['TV', 'AT', 'G-B', 'ĐL', 'BEP', 'SAT', 'MT', 'YTE', 'KHAC'].includes(normalized)) {
    return normalized;
  }
  const lower = String(name || '').toLowerCase();
  if (lower.includes('tivi') || lower.includes('giá treo')) return 'TV';
  if (lower.includes('loa') || lower.includes('âm thanh') || lower.includes('micro')) return 'AT';
  if (lower.includes('bàn') || lower.includes('ghế') || lower.includes('bảng')) return 'G-B';
  if (lower.includes('điều hòa') || lower.includes('tủ lạnh') || lower.includes('cây nước') || lower.includes('lọc nước')) return 'ĐL';
  if (lower.includes('bếp') || lower.includes('inox') || lower.includes('nấu cơm') || lower.includes('sấy bát') || lower.includes('hấp khăn') || lower.includes('tủ inox') || lower.includes('kệ inox')) return 'BEP';
  if (lower.includes('tủ đựng') || lower.includes('tủ sắt') || lower.includes('giá giày')) return 'SAT';
  if (lower.includes('máy tính') || lower.includes('máy in') || lower.includes('laptop') || lower.includes('microsoft')) return 'MT';
  if (lower.includes('y tế') || lower.includes('thuốc')) return 'YTE';
  return 'KHAC';
}

function inferRequiresInstallation(name, category) {
  const lower = String(name || '').toLowerCase();
  const nonInstallKeywords = [
    'chăn', 'ga ', 'màn', 'gối', 'đệm', 'thảm', 'khăn', 'xoong', 'nồi', 'chảo',
    'bát', 'đĩa', 'thìa', 'cốc', 'ca ', 'khay', 'rổ', 'rá', 'thớt', 'dao',
    'cân', 'nhiệt kế', 'túi thuốc', 'y tế', 'bóng', 'cầu lông', 'cờ vua',
    'bàn chải', 'ấm siêu tốc', 'phích', 'sọt rác', 'xô', 'chậu', 'vỉ nướng',
    'microsoft', 'phần mềm', 'loa kéo', 'micro', 'bảng đo thị lực', 'ống nghe', 'huyết áp', 'nẹp'
  ];
  if (nonInstallKeywords.some((kw) => lower.includes(kw))) {
    return false;
  }
  const installKeywords = [
    'tivi', 'giá treo', 'bảng trượt', 'bảng từ', 'điều hòa', 'tủ lạnh', 'cây nước',
    'lọc nước', 'bình nóng lạnh', 'tủ cơm', 'tủ sấy', 'bếp', 'chụp hút', 'tủ inox',
    'kệ inox', 'bàn thí nghiệm', 'bàn giáo viên', 'bàn ghế', 'bàn cho trẻ', 'ghế cho trẻ',
    'tủ sắt', 'tủ đựng', 'máy tính', 'quạt trần', 'quạt treo', 'loa gắn tường', 'âm ly'
  ];
  if (installKeywords.some((kw) => lower.includes(kw))) {
    return true;
  }
  if (['YTE', 'KHAC'].includes(category) && !lower.includes('tủ') && !lower.includes('quạt')) {
    return false;
  }
  return true;
}

function sqlStr(val) {
  return `'${String(val ?? '').replace(/'/g, "''")}'`;
}

const ent = readZip(fs.readFileSync(EXCEL_PATH));
const ss = [];
for (const m of ent.get('xl/sharedStrings.xml').matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
  let t = '';
  for (const tm of m[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)) t += decodeXml(tm[1]);
  ss.push(t);
}
const wb = ent.get('xl/workbook.xml');
const rels = ent.get('xl/_rels/workbook.xml.rels');
const rm = new Map();
for (const m of rels.matchAll(/Id="([^"]+)"[^>]*Target="([^"]+)"/g)) {
  rm.set(m[1], m[2].startsWith('xl/') ? m[2] : `xl/${m[2].replace(/^\/+/, '')}`);
}

function readSheet(sheetName) {
  let target = '';
  for (const m of wb.matchAll(/sheet\b[^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g)) {
    if (decodeXml(m[1]) === sheetName) target = rm.get(m[2]);
  }
  const rows = [];
  for (const rm2 of ent.get(target).matchAll(/<row\b[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
    const rnum = Number(rm2[1]);
    const cells = {};
    for (const cm of rm2[2].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
      const col = /\br="([A-Z]+)\d+"/.exec(cm[1])?.[1];
      const tp = /\bt="([^"]+)"/.exec(cm[1])?.[1] || '';
      let val = '';
      if (tp === 'inlineStr') val = decodeXml(/<t\b[^>]*>([\s\S]*?)<\/t>/.exec(cm[2])?.[1] || '');
      else {
        const v = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(cm[2])?.[1];
        if (v !== undefined) val = tp === 's' ? ss[Number(v)] : v;
      }
      if (col) cells[col] = String(val).trim();
    }
    rows.push({ rnum, cells });
  }
  return rows;
}

const mergedRows = readSheet('Tổng hợp gộp').filter((r) => r.rnum >= 5 && /^\d+$/.test(r.cells.A || '') && r.cells.B);
const originBySku = new Map(mergedRows.map((r) => [(r.cells.C || '').toUpperCase(), r.cells.F || 'Việt Nam']));
const vntRows = readSheet('VN Tech nhập hàng').filter((r) => r.rnum >= 5 && r.cells.D);
const catBySku = new Map(vntRows.map((r) => [(r.cells.D || '').toUpperCase(), (r.cells.C || '').toUpperCase()]));

const rows159 = readSheet('Chi tiết 159 dòng').filter((r) => r.rnum >= 5 && r.rnum <= 163 && /^\d+$/.test(r.cells.A || ''));
if (rows159.length !== 159) {
  throw new Error(`Expected 159 product rows, found ${rows159.length}`);
}

const seenSkus = new Set();
const sqlLines = [
  '-- ============================================================================',
  '-- Import 159 dong san pham tu sheet "Chi tiet 159 dong" vao PostgreSQL',
  '-- File nguon: Document/15.12 Thong tin theo doi quan ly du an Yen Bai 04.xlsx',
  '-- ============================================================================',
  'BEGIN;'
];

for (const row of rows159) {
  const stt = Number(row.cells.A);
  const name = row.cells.B || '';
  const baseSku = (row.cells.C || `SP-${stt}`).trim().toUpperCase();
  const brand = row.cells.D || '';
  const unit = row.cells.E || 'Chiếc';
  const unitPriceVat = Number(row.cells.F || 0) || 0;
  const tenderQty = Number(row.cells.G || 0) || 0;

  let uniqueSku = baseSku;
  if (seenSkus.has(uniqueSku)) {
    uniqueSku = `${baseSku}#${stt}`;
  }
  seenSkus.add(uniqueSku);

  const origin = originBySku.get(baseSku) || 'Việt Nam';
  const originType = origin.toLowerCase().includes('việt nam') ? 'DOMESTIC_VN' : 'IMPORTED';
  const category = inferCategory(name, catBySku.get(baseSku));
  const requiresInstall = inferRequiresInstallation(name, category);
  const id = `prd-159-${String(stt).padStart(3, '0')}`;
  const note = `Dòng ${stt}/159 (Mẫu 12.1A · Mã gốc: ${baseSku} · KL: ${tenderQty})`;

  sqlLines.push(
    `INSERT INTO products (id, sku, name, category, brand, manufacturer_id, origin, origin_type, default_requires_installation, unit, unit_price_vat, note, active) ` +
    `VALUES (${sqlStr(id)}, ${sqlStr(uniqueSku)}, ${sqlStr(name)}, ${sqlStr(category)}, ${sqlStr(brand)}, NULL, ${sqlStr(origin)}, ${sqlStr(originType)}, ${requiresInstall ? 'TRUE' : 'FALSE'}, ${sqlStr(unit)}, ${unitPriceVat}, ${sqlStr(note)}, TRUE) ` +
    `ON CONFLICT (id) DO UPDATE SET sku = EXCLUDED.sku, name = EXCLUDED.name, category = EXCLUDED.category, brand = EXCLUDED.brand, origin = EXCLUDED.origin, origin_type = EXCLUDED.origin_type, default_requires_installation = EXCLUDED.default_requires_installation, unit = EXCLUDED.unit, unit_price_vat = EXCLUDED.unit_price_vat, note = EXCLUDED.note, active = TRUE;`
  );
}

sqlLines.push('COMMIT;');
sqlLines.push('SELECT count(*) AS products_count FROM products;');

fs.writeFileSync(OUT_SQL_PATH, `${sqlLines.join('\n')}\n`, 'utf8');
console.log(`Generated ${OUT_SQL_PATH} with ${rows159.length} rows.`);

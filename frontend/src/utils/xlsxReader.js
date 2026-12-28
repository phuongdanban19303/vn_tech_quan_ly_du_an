/**
 * Zero-dependency browser XLSX (OOXML) reader.
 * Extracts ZIP entries using native DecompressionStream('deflate-raw') and parses XML with DOMParser.
 */

const ZIP_LOCAL_HEADER_SIG = 0x04034b50;
const ZIP_CENTRAL_DIR_SIG = 0x02014b50;
const ZIP_EOCD_SIG = 0x06054b50;
const METHOD_STORED = 0;
const METHOD_DEFLATE = 8;

async function inflateRawBytes(compressedBytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Trình duyệt chưa hỗ trợ giải nén .xlsx trực tiếp. Vui lòng lưu file sang .csv hoặc Copy-Paste trực tiếp từ Excel.');
  }
  const stream = new Blob([compressedBytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
}

function findEocdOffset(view) {
  const minOffset = Math.max(0, view.byteLength - 65557);
  for (let i = view.byteLength - 22; i >= minOffset; i -= 1) {
    if (view.getUint32(i, true) === ZIP_EOCD_SIG) {
      return i;
    }
  }
  return -1;
}

export async function readZipTextEntries(arrayBuffer, wantedPaths) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);
  const eocdOffset = findEocdOffset(view);
  if (eocdOffset < 0) {
    throw new Error('File .xlsx không đúng định dạng ZIP hợp lệ.');
  }

  const centralDirSize = view.getUint32(eocdOffset + 12, true);
  const centralDirOffset = view.getUint32(eocdOffset + 16, true);
  const decoder = new TextDecoder('utf-8');
  const results = new Map();

  let offset = centralDirOffset;
  const end = centralDirOffset + centralDirSize;

  while (offset < end && offset + 46 <= view.byteLength) {
    if (view.getUint32(offset, true) !== ZIP_CENTRAL_DIR_SIG) break;
    const compressionMethod = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const nameLen = view.getUint16(offset + 28, true);
    const extraLen = view.getUint16(offset + 30, true);
    const commentLen = view.getUint16(offset + 32, true);
    const localHeaderOffset = view.getUint32(offset + 42, true);

    const fileName = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLen));
    offset += 46 + nameLen + extraLen + commentLen;

    const shouldExtract = wantedPaths.some((matcher) =>
      typeof matcher === 'function' ? matcher(fileName) : matcher === fileName
    );
    if (!shouldExtract) continue;

    if (view.getUint32(localHeaderOffset, true) !== ZIP_LOCAL_HEADER_SIG) continue;
    const localNameLen = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const slice = bytes.subarray(dataStart, dataStart + compressedSize);

    let unpacked;
    if (compressionMethod === METHOD_STORED) {
      unpacked = slice;
    } else if (compressionMethod === METHOD_DEFLATE) {
      unpacked = await inflateRawBytes(slice);
    } else {
      continue;
    }
    results.set(fileName, decoder.decode(unpacked));
  }

  return results;
}

function colRefToIndex(cellRef) {
  const letters = String(cellRef || '').replace(/[0-9]/g, '').toUpperCase();
  let index = 0;
  for (let i = 0; i < letters.length; i += 1) {
    index = index * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, index - 1);
}

function parseSharedStrings(xmlText) {
  if (!xmlText) return [];
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  const siNodes = Array.from(doc.getElementsByTagName('si'));
  return siNodes.map((si) => {
    const tNodes = Array.from(si.getElementsByTagName('t'));
    return tNodes.map((t) => t.textContent || '').join('');
  });
}

function parseSheetXml(xmlText, sharedStrings) {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  const rowNodes = Array.from(doc.getElementsByTagName('row'));
  const rows = [];

  for (const rowNode of rowNodes) {
    const cellNodes = Array.from(rowNode.getElementsByTagName('c'));
    const rowArr = [];
    for (const cell of cellNodes) {
      const ref = cell.getAttribute('r');
      const colIdx = ref ? colRefToIndex(ref) : rowArr.length;
      const type = cell.getAttribute('t');
      let value = '';
      if (type === 's') {
        const v = cell.getElementsByTagName('v')[0]?.textContent;
        const idx = Number(v);
        value = Number.isInteger(idx) && sharedStrings[idx] !== undefined ? sharedStrings[idx] : '';
      } else if (type === 'inlineStr') {
        const tNodes = Array.from(cell.getElementsByTagName('t'));
        value = tNodes.map((t) => t.textContent || '').join('');
      } else {
        value = cell.getElementsByTagName('v')[0]?.textContent || '';
      }
      rowArr[colIdx] = value;
    }
    rows.push(rowArr.map((v) => (v === undefined ? '' : v)));
  }

  return rows;
}

function normalizeSheetTargetPath(target) {
  const cleaned = String(target || '').trim().replace(/^\/+/, '');
  if (!cleaned) return '';
  return cleaned.startsWith('xl/') ? cleaned : `xl/${cleaned}`;
}

function getSheetNumericIndex(path) {
  const match = String(path || '').match(/sheet(\d+)\.xml$/i);
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
}

function resolveWorkbookSheets(entries) {
  const availableSheetPaths = Array.from(entries.keys())
    .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
    .sort((a, b) => getSheetNumericIndex(a) - getSheetNumericIndex(b));

  const workbookXml = entries.get('xl/workbook.xml');
  const relsXml = entries.get('xl/_rels/workbook.xml.rels');

  if (workbookXml && relsXml) {
    const relDoc = new DOMParser().parseFromString(relsXml, 'application/xml');
    const relMap = new Map();
    for (const rel of Array.from(relDoc.getElementsByTagName('Relationship'))) {
      const id = rel.getAttribute('Id');
      const target = normalizeSheetTargetPath(rel.getAttribute('Target'));
      if (id && target) relMap.set(id, target);
    }

    const wbDoc = new DOMParser().parseFromString(workbookXml, 'application/xml');
    const resolved = [];
    for (const sheetNode of Array.from(wbDoc.getElementsByTagName('sheet'))) {
      const rId =
        sheetNode.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') ||
        sheetNode.getAttribute('r:id');
      const path = rId ? relMap.get(rId) : '';
      if (!path || !entries.has(path)) continue;
      const state = sheetNode.getAttribute('state') || 'visible';
      resolved.push({
        name: sheetNode.getAttribute('name') || `Sheet ${resolved.length + 1}`,
        hidden: state === 'hidden' || state === 'veryHidden',
        path
      });
    }
    if (resolved.length > 0) return resolved;
  }

  return availableSheetPaths.map((path, idx) => ({
    name: `Sheet ${idx + 1}`,
    hidden: false,
    path
  }));
}

export function hasNonEmptyRows(rows) {
  return Array.isArray(rows) && rows.some((row) => Array.isArray(row) && row.some((cell) => String(cell ?? '').trim() !== ''));
}

/**
 * Read all worksheets of an .xlsx ArrayBuffer in workbook order with visibility metadata.
 * @param {ArrayBuffer} arrayBuffer
 * @returns {Promise<{ sheets: Array<{ name: string, hidden: boolean, rows: string[][] }> }>}
 */
export async function readXlsxWorkbookFromArrayBuffer(arrayBuffer) {
  const entries = await readZipTextEntries(arrayBuffer, [
    'xl/workbook.xml',
    'xl/_rels/workbook.xml.rels',
    'xl/sharedStrings.xml',
    (name) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name)
  ]);

  const sheetMetas = resolveWorkbookSheets(entries);
  if (sheetMetas.length === 0) {
    throw new Error('Không tìm thấy trang tính (worksheet) hợp lệ trong file .xlsx.');
  }

  const sharedStrings = parseSharedStrings(entries.get('xl/sharedStrings.xml'));
  const sheets = sheetMetas.map((meta) => ({
    name: meta.name,
    hidden: meta.hidden,
    rows: parseSheetXml(entries.get(meta.path), sharedStrings)
  }));

  return { sheets };
}

/**
 * Read the first visible non-empty worksheet of an .xlsx ArrayBuffer into a 2D array of string cells.
 * @param {ArrayBuffer} arrayBuffer
 * @returns {Promise<string[][]>}
 */
export async function readXlsxRowsFromArrayBuffer(arrayBuffer) {
  const { sheets } = await readXlsxWorkbookFromArrayBuffer(arrayBuffer);
  const firstVisibleWithData = sheets.find((s) => !s.hidden && hasNonEmptyRows(s.rows));
  if (firstVisibleWithData) return firstVisibleWithData.rows;

  const firstWithData = sheets.find((s) => hasNonEmptyRows(s.rows));
  if (firstWithData) return firstWithData.rows;

  const firstVisible = sheets.find((s) => !s.hidden);
  return (firstVisible || sheets[0]).rows;
}

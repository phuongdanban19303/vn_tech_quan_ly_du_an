import { readZipTextEntries } from './xlsxReader.js';

function getDirectChildrenByLocalName(node, localName) {
  const matched = [];
  if (!node || !node.childNodes) return matched;
  for (let i = 0; i < node.childNodes.length; i += 1) {
    const child = node.childNodes[i];
    if (child.nodeType === 1 && (child.localName === localName || child.nodeName === `w:${localName}`)) {
      matched.push(child);
    }
  }
  return matched;
}

function findFirstByLocalName(node, localName) {
  if (!node || !node.getElementsByTagName) return null;
  const byNs = node.getElementsByTagNameNS ? node.getElementsByTagNameNS('*', localName) : [];
  if (byNs && byNs.length > 0) return byNs[0];
  const byTag = node.getElementsByTagName(`w:${localName}`);
  return byTag.length > 0 ? byTag[0] : null;
}

function getWAttr(node, name) {
  if (!node || !node.getAttribute) return '';
  return node.getAttribute(`w:${name}`) || node.getAttribute(name) || '';
}

function isToggleOn(rPr, tag) {
  const node = rPr ? findFirstByLocalName(rPr, tag) : null;
  if (!node) return false;
  const val = getWAttr(node, 'val').toLowerCase();
  return val !== '0' && val !== 'false' && val !== 'none';
}

function parseHexColor(raw) {
  const val = String(raw || '').trim().replace(/^#/, '');
  if (!val || val.toLowerCase() === 'auto') return '';
  return /^[0-9a-fA-F]{6}$/.test(val) ? `#${val.toUpperCase()}` : '';
}

function normalizeParagraphAlign(jcVal) {
  const val = String(jcVal || '').toLowerCase();
  if (val === 'center') return 'center';
  if (val === 'right' || val === 'end') return 'right';
  if (val === 'both' || val === 'distribute') return 'justify';
  return 'left';
}

function extractParagraphData(pNode) {
  const pPr = getDirectChildrenByLocalName(pNode, 'pPr')[0] || null;
  const pStyleNode = pPr ? findFirstByLocalName(pPr, 'pStyle') : null;
  const styleVal = getWAttr(pStyleNode, 'val');
  const isListItem = Boolean(pPr && findFirstByLocalName(pPr, 'numPr'));
  const jcNode = pPr ? findFirstByLocalName(pPr, 'jc') : null;
  const align = normalizeParagraphAlign(getWAttr(jcNode, 'val'));

  let headingLevel = 0;
  const headingMatch = /Heading([1-4])|Title/i.exec(styleVal);
  if (headingMatch) {
    headingLevel = headingMatch[1] ? Number(headingMatch[1]) : 1;
  }

  const runs = [];
  const runNodes = getDirectChildrenByLocalName(pNode, 'r');
  for (const rNode of runNodes) {
    const rPr = getDirectChildrenByLocalName(rNode, 'rPr')[0] || null;
    const bold = isToggleOn(rPr, 'b');
    const italic = isToggleOn(rPr, 'i');
    const underline = isToggleOn(rPr, 'u');
    const colorNode = rPr ? findFirstByLocalName(rPr, 'color') : null;
    const color = parseHexColor(getWAttr(colorNode, 'val'));
    const szNode = rPr ? findFirstByLocalName(rPr, 'sz') : null;
    const szHalfPt = Number(getWAttr(szNode, 'val'));
    const fontSizePt = Number.isFinite(szHalfPt) && szHalfPt > 0 ? szHalfPt / 2 : 0;

    let text = '';
    for (let i = 0; i < rNode.childNodes.length; i += 1) {
      const child = rNode.childNodes[i];
      if (child.nodeType !== 1) continue;
      const name = child.localName || child.nodeName.replace(/^w:/, '');
      if (name === 't') {
        text += child.textContent || '';
      } else if (name === 'tab') {
        text += '    ';
      } else if (name === 'br') {
        text += '\n';
      }
    }
    if (text.length > 0) {
      runs.push({ text, bold, italic, underline, color, fontSizePt });
    }
  }

  const fullText = runs.map((r) => r.text).join('').trim();
  return {
    type: 'paragraph',
    headingLevel,
    isListItem,
    align,
    runs,
    text: fullText
  };
}

function extractTableData(tblNode) {
  const rows = [];
  const activeVMerge = new Map();
  const trNodes = getDirectChildrenByLocalName(tblNode, 'tr');

  for (const tr of trNodes) {
    const rowCells = [];
    const tcNodes = getDirectChildrenByLocalName(tr, 'tc');
    let colIdx = 0;

    for (const tc of tcNodes) {
      const tcPr = getDirectChildrenByLocalName(tc, 'tcPr')[0] || null;
      const gridSpanNode = tcPr ? findFirstByLocalName(tcPr, 'gridSpan') : null;
      const colSpan = Math.max(1, Number(getWAttr(gridSpanNode, 'val')) || 1);

      const vMergeNode = tcPr ? findFirstByLocalName(tcPr, 'vMerge') : null;
      const vMergeVal = vMergeNode ? (getWAttr(vMergeNode, 'val').toLowerCase() || 'continue') : '';

      if (vMergeNode && vMergeVal !== 'restart') {
        const rootCell = activeVMerge.get(colIdx);
        if (rootCell) {
          rootCell.rowSpan += 1;
        }
        colIdx += colSpan;
        continue;
      }

      for (let c = colIdx; c < colIdx + colSpan; c += 1) {
        activeVMerge.delete(c);
      }

      const shdNode = tcPr ? findFirstByLocalName(tcPr, 'shd') : null;
      const bgColor = parseHexColor(getWAttr(shdNode, 'fill'));
      const vAlignNode = tcPr ? findFirstByLocalName(tcPr, 'vAlign') : null;
      const rawVAlign = getWAttr(vAlignNode, 'val').toLowerCase();
      const vAlign = rawVAlign === 'top' || rawVAlign === 'bottom' ? rawVAlign : 'middle';

      const pNodes = getDirectChildrenByLocalName(tc, 'p');
      const paragraphs = pNodes
        .map((p) => extractParagraphData(p))
        .filter((p) => p.text.length > 0);

      const cellObj = {
        paragraphs,
        colSpan,
        rowSpan: 1,
        bgColor,
        vAlign
      };

      if (vMergeVal === 'restart') {
        activeVMerge.set(colIdx, cellObj);
      }

      rowCells.push(cellObj);
      colIdx += colSpan;
    }

    if (rowCells.length > 0) {
      rows.push(rowCells);
    }
  }

  return {
    type: 'table',
    rows
  };
}

/**
 * Parse a .docx (OOXML Word) ArrayBuffer into renderable paragraph and table blocks.
 * Zero external dependencies — uses native ZIP inflation and DOMParser.
 * @param {ArrayBuffer} arrayBuffer
 * @returns {Promise<Array<{ type: 'paragraph' | 'table', [key: string]: any }>>}
 */
export async function readDocxBlocksFromArrayBuffer(arrayBuffer) {
  const entries = await readZipTextEntries(arrayBuffer, ['word/document.xml']);
  const docXml = entries.get('word/document.xml');
  if (!docXml) {
    throw new Error('Không tìm thấy nội dung word/document.xml trong file .docx.');
  }

  const doc = new DOMParser().parseFromString(docXml, 'application/xml');
  const body = findFirstByLocalName(doc, 'body');
  if (!body) {
    return [];
  }

  const blocks = [];
  for (let i = 0; i < body.childNodes.length; i += 1) {
    const child = body.childNodes[i];
    if (child.nodeType !== 1) continue;
    const localName = child.localName || child.nodeName.replace(/^w:/, '');
    if (localName === 'p') {
      const para = extractParagraphData(child);
      if (para.text.length > 0) {
        blocks.push(para);
      }
    } else if (localName === 'tbl') {
      const table = extractTableData(child);
      if (table.rows.length > 0) {
        blocks.push(table);
      }
    }
  }

  return blocks;
}

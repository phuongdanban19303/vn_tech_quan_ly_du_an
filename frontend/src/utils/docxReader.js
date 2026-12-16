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

function extractParagraphData(pNode) {
  const pPr = getDirectChildrenByLocalName(pNode, 'pPr')[0] || null;
  const pStyleNode = pPr ? findFirstByLocalName(pPr, 'pStyle') : null;
  const styleVal = pStyleNode
    ? (pStyleNode.getAttribute('w:val') || pStyleNode.getAttribute('val') || '')
    : '';
  const isListItem = Boolean(pPr && findFirstByLocalName(pPr, 'numPr'));

  let headingLevel = 0;
  const headingMatch = /Heading([1-4])|Title/i.exec(styleVal);
  if (headingMatch) {
    headingLevel = headingMatch[1] ? Number(headingMatch[1]) : 1;
  }

  const runs = [];
  const runNodes = getDirectChildrenByLocalName(pNode, 'r');
  for (const rNode of runNodes) {
    const rPr = getDirectChildrenByLocalName(rNode, 'rPr')[0] || null;
    const bold = Boolean(rPr && findFirstByLocalName(rPr, 'b'));
    const italic = Boolean(rPr && findFirstByLocalName(rPr, 'i'));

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
      runs.push({ text, bold, italic });
    }
  }

  const fullText = runs.map((r) => r.text).join('').trim();
  return {
    type: 'paragraph',
    headingLevel,
    isListItem,
    runs,
    text: fullText
  };
}

function extractTableData(tblNode) {
  const rows = [];
  const trNodes = getDirectChildrenByLocalName(tblNode, 'tr');
  for (const tr of trNodes) {
    const cells = [];
    const tcNodes = getDirectChildrenByLocalName(tr, 'tc');
    for (const tc of tcNodes) {
      const pNodes = getDirectChildrenByLocalName(tc, 'p');
      const lines = pNodes
        .map((p) => extractParagraphData(p).text)
        .filter((line) => line.length > 0);
      cells.push(lines.join('\n'));
    }
    if (cells.length > 0) {
      rows.push(cells);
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

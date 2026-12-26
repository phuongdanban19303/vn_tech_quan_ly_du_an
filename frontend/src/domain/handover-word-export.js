import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType
} from 'docx';
import { getLocationPath, splitLocationContacts } from './partners-locations.js';

const FONT_FAMILY = 'Times New Roman';
const BODY_SIZE_HALF_PT = 26; // 13pt
const SMALL_SIZE_HALF_PT = 24; // 12pt
const TITLE_SIZE_HALF_PT = 30; // 15pt
const PAGE_MARGIN_TWIPS = 1134; // ~2cm

const THIN_BORDER = { style: BorderStyle.SINGLE, size: 6, color: '1F2937' };
const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const ALL_BORDERS = { top: THIN_BORDER, bottom: THIN_BORDER, left: THIN_BORDER, right: THIN_BORDER };
const NO_BORDERS = { top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER };

function formatDisplayDate(rawDate) {
  const value = String(rawDate || '').trim();
  const isoMatch = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function formatContactList(contacts = []) {
  if (!Array.isArray(contacts) || contacts.length === 0) return '........................................';
  return contacts
    .map((c) => {
      const name = String(c?.contactName || c?.name || '').trim();
      const phone = String(c?.phone || '').trim();
      if (!name && !phone) return '';
      return phone ? `${name} (SĐT: ${phone})` : name;
    })
    .filter(Boolean)
    .join('; ') || '........................................';
}

function resolveInstallerSummary(task, partners = []) {
  const partnerMap = new Map((partners || []).map((p) => [p.id, p]));
  const installer = task.installerId ? partnerMap.get(task.installerId) : null;
  if (installer) {
    return {
      name: installer.name || '—',
      phone: installer.phone || ''
    };
  }
  if (task.usesExternalWorkers && Array.isArray(task.externalWorkers) && task.externalWorkers.length > 0) {
    return {
      name: formatContactList(task.externalWorkers),
      phone: ''
    };
  }
  if (task.workerName) {
    return {
      name: task.workerName,
      phone: task.workerPhone || ''
    };
  }
  return { name: 'Đội thi công trực tiếp', phone: '' };
}

function normalizeHandoverItems(task, linkedBatch, products = [], allProducts = [], allocations = []) {
  const combinedProducts = [...(products || []), ...(allProducts || [])];
  const productMap = new Map(combinedProducts.filter(Boolean).map((p) => [p.id, p]));
  const productByNameMap = new Map(
    combinedProducts
      .filter((p) => p?.name)
      .map((p) => [String(p.name).trim().toLowerCase(), p])
  );
  const allocMap = new Map((allocations || []).filter(Boolean).map((a) => [a.id, a]));
  const linkedItemByProdId = new Map(
    (linkedBatch?.items || []).filter((it) => it?.productId).map((it) => [it.productId, it])
  );
  const rawItems = Array.isArray(task.items) && task.items.length > 0
    ? task.items
    : (Array.isArray(linkedBatch?.items) ? linkedBatch.items : []);

  if (rawItems.length === 0) {
    return [
      {
        stt: 1,
        sku: task.code || '—',
        productName: task.workTitle || 'Hạng mục lắp đặt theo phiếu thi công',
        unit: 'Gói',
        quantity: 1,
        note: task.status === 'DA_XONG' ? 'Đã lắp đặt hoàn chỉnh' : 'Theo tiến độ thi công'
      }
    ];
  }

  return rawItems.map((item, idx) => {
    const alloc = item.allocationId ? allocMap.get(item.allocationId) : null;
    const prodId = item.productId || alloc?.productId;
    const prodById = prodId ? productMap.get(prodId) : null;
    const prodByName = !prodById && item.productName
      ? productByNameMap.get(String(item.productName).trim().toLowerCase())
      : null;
    const prod = prodById || prodByName;
    const linkedItem = prodId ? linkedItemByProdId.get(prodId) : null;
    const qty = Number(item.completedQty) > 0
      ? Number(item.completedQty)
      : Number(item.quantity || 0);
    return {
      stt: idx + 1,
      sku: item.sku || item.productCode || linkedItem?.sku || alloc?.sku || prod?.sku || '—',
      productName: item.productName || prod?.name || 'Thiết bị / Sản phẩm',
      unit: item.unit || prod?.unit || 'Cái',
      quantity: qty,
      note: item.note || 'Đạt yêu cầu kỹ thuật, bàn giao đưa vào sử dụng'
    };
  });
}

/**
 * Builds structured handover data from a construction ticket and related project master data.
 */
export function buildConstructionHandoverPayload({
  project,
  task,
  linkedBatch = null,
  locations = [],
  users = [],
  partners = [],
  products = [],
  allProducts = [],
  allocations = []
}) {
  if (!project || typeof project !== 'object') {
    throw new Error('Thiếu thông tin dự án để xuất biên bản bàn giao.');
  }
  if (!task || typeof task !== 'object') {
    throw new Error('Thiếu thông tin phiếu thi công để xuất biên bản bàn giao.');
  }

  const projectLocations = (locations || []).filter((l) => l.projectId === project.id && l.active !== false);
  const loc = projectLocations.find((l) => l.id === task.locationNodeId) || null;
  const locationPath = loc
    ? getLocationPath(loc.id, projectLocations).map((n) => n.name).join(' › ')
    : (task.locationNodeId || '........................................');

  const { managers, receivers } = splitLocationContacts(loc?.contacts || []);
  const userMap = new Map((users || []).map((u) => [u.id, u]));
  const supervisor = task.assigneeId ? userMap.get(task.assigneeId) : null;
  const installerInfo = resolveInstallerSummary(task, partners);

  return {
    projectCode: project.code || '',
    projectName: project.name || 'Dự án',
    taskCode: task.code || 'TC',
    workTitle: task.workTitle || linkedBatch?.batchName || `Thi công ${task.code || ''}`.trim(),
    handoverDateText: formatDisplayDate(task.completedAt || task.promisedHandoverAt),
    locationName: loc?.name || locationPath,
    locationPath,
    managers,
    receivers,
    managersText: formatContactList(managers),
    receiversText: formatContactList(receivers),
    supervisorName: supervisor?.fullName || '........................................',
    supervisorPhone: supervisor?.phone || '',
    installerName: installerInfo.name,
    installerPhone: installerInfo.phone,
    items: normalizeHandoverItems(task, linkedBatch, products, allProducts, allocations),
    note: task.note || ''
  };
}

export function buildHandoverFileName(taskCode) {
  const safeCode = String(taskCode || 'phieu-thi-cong')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-');
  return `Bien-ban-ban-giao-${safeCode}.docx`;
}

function makeTextRun(text, options = {}) {
  return new TextRun({
    text: String(text ?? ''),
    font: FONT_FAMILY,
    size: options.size || BODY_SIZE_HALF_PT,
    bold: Boolean(options.bold),
    italics: Boolean(options.italics)
  });
}

function makeParagraph(runs, options = {}) {
  return new Paragraph({
    alignment: options.alignment || AlignmentType.LEFT,
    spacing: {
      before: options.before ?? 60,
      after: options.after ?? 80,
      line: options.line ?? 276
    },
    children: Array.isArray(runs) ? runs : [makeTextRun(runs, options)]
  });
}

function makeTableCell(text, options = {}) {
  return new TableCell({
    width: options.widthPct ? { size: options.widthPct, type: WidthType.PERCENTAGE } : undefined,
    borders: options.borders || ALL_BORDERS,
    margins: { top: 80, bottom: 80, left: 100, right: 100 },
    shading: options.shading ? { fill: options.shading } : undefined,
    children: Array.isArray(text)
      ? text
      : [
          makeParagraph([makeTextRun(text, { bold: options.bold, italics: options.italics, size: options.size || SMALL_SIZE_HALF_PT })], {
            alignment: options.alignment || AlignmentType.LEFT,
            before: 0,
            after: 0
          })
        ]
  });
}

/**
 * Generates a real .docx Blob for the construction handover minutes.
 */
export async function buildConstructionHandoverDocxBlob(payload) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Dữ liệu biên bản bàn giao không hợp lệ.');
  }

  const headerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          makeTableCell(
            [
              makeParagraph([makeTextRun('CÔNG TY / ĐƠN VỊ THI CÔNG', { bold: true, size: SMALL_SIZE_HALF_PT })], {
                alignment: AlignmentType.CENTER,
                before: 0,
                after: 40
              }),
              makeParagraph([makeTextRun(`Số: ${payload.taskCode}/BBBG`, { italics: true, size: SMALL_SIZE_HALF_PT })], {
                alignment: AlignmentType.CENTER,
                before: 0,
                after: 0
              })
            ],
            { widthPct: 45, borders: NO_BORDERS }
          ),
          makeTableCell(
            [
              makeParagraph([makeTextRun('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', { bold: true, size: SMALL_SIZE_HALF_PT })], {
                alignment: AlignmentType.CENTER,
                before: 0,
                after: 20
              }),
              makeParagraph([makeTextRun('Độc lập - Tự do - Hạnh phúc', { bold: true, size: SMALL_SIZE_HALF_PT })], {
                alignment: AlignmentType.CENTER,
                before: 0,
                after: 20
              }),
              makeParagraph([makeTextRun('---------------', { size: SMALL_SIZE_HALF_PT })], {
                alignment: AlignmentType.CENTER,
                before: 0,
                after: 0
              })
            ],
            { widthPct: 55, borders: NO_BORDERS }
          )
        ]
      })
    ]
  });

  const itemRows = [
    new TableRow({
      tableHeader: true,
      children: [
        makeTableCell('STT', { widthPct: 7, bold: true, alignment: AlignmentType.CENTER, shading: 'F1F5F9' }),
        makeTableCell('Mã SP', { widthPct: 14, bold: true, alignment: AlignmentType.CENTER, shading: 'F1F5F9' }),
        makeTableCell('Tên thiết bị / Hạng mục lắp đặt', { widthPct: 37, bold: true, shading: 'F1F5F9' }),
        makeTableCell('ĐVT', { widthPct: 10, bold: true, alignment: AlignmentType.CENTER, shading: 'F1F5F9' }),
        makeTableCell('SL', { widthPct: 10, bold: true, alignment: AlignmentType.CENTER, shading: 'F1F5F9' }),
        makeTableCell('Tình trạng / Ghi chú', { widthPct: 22, bold: true, shading: 'F1F5F9' })
      ]
    }),
    ...payload.items.map(
      (item) =>
        new TableRow({
          children: [
            makeTableCell(String(item.stt), { alignment: AlignmentType.CENTER }),
            makeTableCell(item.sku),
            makeTableCell(item.productName),
            makeTableCell(item.unit, { alignment: AlignmentType.CENTER }),
            makeTableCell(String(item.quantity), { alignment: AlignmentType.CENTER }),
            makeTableCell(item.note)
          ]
        })
    )
  ];

  const itemsTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: itemRows
  });

  const signatureTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          makeTableCell(
            [
              makeParagraph([makeTextRun('ĐẠI DIỆN BÊN GIAO (ĐỘI THI CÔNG)', { bold: true, size: SMALL_SIZE_HALF_PT })], {
                alignment: AlignmentType.CENTER,
                before: 60,
                after: 20
              }),
              makeParagraph([makeTextRun('(Ký, ghi rõ họ tên)', { italics: true, size: SMALL_SIZE_HALF_PT })], {
                alignment: AlignmentType.CENTER,
                before: 0,
                after: 600
              }),
              makeParagraph([makeTextRun(payload.installerName || '', { bold: true, size: SMALL_SIZE_HALF_PT })], {
                alignment: AlignmentType.CENTER,
                before: 0,
                after: 0
              })
            ],
            { widthPct: 50, borders: NO_BORDERS }
          ),
          makeTableCell(
            [
              makeParagraph([makeTextRun('ĐẠI DIỆN BÊN NHẬN (GIÁM SÁT CÔNG TY)', { bold: true, size: SMALL_SIZE_HALF_PT })], {
                alignment: AlignmentType.CENTER,
                before: 60,
                after: 20
              }),
              makeParagraph([makeTextRun('(Ký, ghi rõ họ tên)', { italics: true, size: SMALL_SIZE_HALF_PT })], {
                alignment: AlignmentType.CENTER,
                before: 0,
                after: 600
              }),
              makeParagraph(
                [makeTextRun(payload.supervisorName, { bold: true, size: SMALL_SIZE_HALF_PT })],
                { alignment: AlignmentType.CENTER, before: 0, after: 0 }
              )
            ],
            { widthPct: 50, borders: NO_BORDERS }
          )
        ]
      })
    ]
  });

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: PAGE_MARGIN_TWIPS,
              bottom: PAGE_MARGIN_TWIPS,
              left: PAGE_MARGIN_TWIPS,
              right: PAGE_MARGIN_TWIPS
            }
          }
        },
        children: [
          headerTable,
          makeParagraph([makeTextRun('BIÊN BẢN BÀN GIAO LẮP ĐẶT THIẾT BỊ', { bold: true, size: TITLE_SIZE_HALF_PT })], {
            alignment: AlignmentType.CENTER,
            before: 200,
            after: 40
          }),
          makeParagraph([makeTextRun(`Dự án / Gói thầu: ${payload.projectName}${payload.projectCode ? ` (${payload.projectCode})` : ''}`, { bold: true })], {
            alignment: AlignmentType.CENTER,
            before: 0,
            after: 160
          }),
          makeParagraph([
            makeTextRun(`Hôm nay, ngày ${payload.handoverDateText}, tại `),
            makeTextRun(payload.locationPath, { bold: true }),
            makeTextRun(', chúng tôi tiến hành bàn giao và nghiệm thu lắp đặt hạng mục: '),
            makeTextRun(payload.workTitle, { bold: true }),
            makeTextRun('.')
          ]),
          makeParagraph([makeTextRun('I. THÀNH PHẦN THAM GIA BÀN GIAO', { bold: true })], { before: 120, after: 60 }),
          makeParagraph([makeTextRun('1. Bên giao (Đơn vị / Đội thợ thi công):', { bold: true })], { before: 40, after: 40 }),
          makeParagraph([
            makeTextRun('   - Đơn vị / Tổ thi công: '),
            makeTextRun(payload.installerPhone ? `${payload.installerName} (SĐT: ${payload.installerPhone})` : payload.installerName)
          ]),
          makeParagraph([makeTextRun('2. Bên nhận (Đại diện Công ty / Giám sát phụ trách):', { bold: true })], { before: 60, after: 40 }),
          makeParagraph([
            makeTextRun('   - Giám sát phụ trách: '),
            makeTextRun(
              payload.supervisorPhone ? `${payload.supervisorName} (SĐT: ${payload.supervisorPhone})` : payload.supervisorName
            )
          ]),
          makeParagraph([makeTextRun('II. NỘI DUNG & DANH MỤC THIẾT BỊ BÀN GIAO', { bold: true })], { before: 140, after: 80 }),
          itemsTable,
          makeParagraph([
            makeTextRun('III. KẾT LUẬN: ', { bold: true }),
            makeTextRun(
              'Hai bên thống nhất xác nhận toàn bộ thiết bị, hạng mục nêu trên đã được lắp đặt đầy đủ số lượng, đúng vị trí và vận hành bình thường. Biên bản được lập thành 02 bản có giá trị pháp lý như nhau, mỗi bên giữ 01 bản.'
            )
          ], { before: 140, after: 80 }),
          ...(payload.note ? [makeParagraph([makeTextRun('Ghi chú thêm: ', { bold: true }), makeTextRun(payload.note)])] : []),
          signatureTable
        ]
      }
    ]
  });

  return Packer.toBlob(doc);
}

/**
 * Builds and triggers browser download of the .docx handover document.
 */
export async function exportConstructionHandoverDocx(params) {
  const payload = buildConstructionHandoverPayload(params);
  const blob = await buildConstructionHandoverDocxBlob(payload);
  const fileName = buildHandoverFileName(payload.taskCode);

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { fileName, payload };
}

// v1.10: one table out in four formats: CSV, Excel (.xlsx), Word (.docx) and PDF.
// Each library loads only when someone asks for that format. The Excel file is written by hand (it is a zip of a few
// XML files), so it needs no spreadsheet library.

import { defuse, tableToCsv, type TableExport } from '../../shared/dataTransfer';

export type ExportFormat = 'csv' | 'xlsx' | 'docx' | 'pdf';

export const FORMATS: { id: ExportFormat; label: string }[] = [
  { id: 'xlsx', label: 'Excel' },
  { id: 'csv', label: 'CSV' },
  { id: 'docx', label: 'Word' },
  { id: 'pdf', label: 'PDF' },
];

const INK = '14201B';
const MUTED = '56645E';

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const esc = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    // Characters XML 1.0 does not allow.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');

const colName = (i: number) => {
  let s = '';
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};

async function xlsx(t: TableExport): Promise<Blob> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const widths = t.columns.map(c => Math.min(48, Math.max(c.label.length, ...t.rows.map(r => String(r[c.key] ?? '').length)) + 2));
  const cell = (v: string | number, ref: string, style = 0) =>
    typeof v === 'number' && Number.isFinite(v)
      ? `<c r="${ref}"${style ? ` s="${style}"` : ''}><v>${v}</v></c>`
      : `<c r="${ref}" t="inlineStr"${style ? ` s="${style}"` : ''}><is><t xml:space="preserve">${esc(defuse(v))}</t></is></c>`;
  const rows = [
    `<row r="1">${t.columns.map((c, i) => cell(c.label, `${colName(i)}1`, 1)).join('')}</row>`,
    ...t.rows.map((r, n) => `<row r="${n + 2}">${t.columns.map((c, i) => cell(r[c.key] ?? '', `${colName(i)}${n + 2}`)).join('')}</row>`),
  ];
  const last = `${colName(t.columns.length - 1)}${t.rows.length + 1}`;
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>'
  );
  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>'
  );
  zip.file(
    'docProps/core.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(t.title)}</dc:title><dc:creator>Connection Matters</dc:creator><dc:description>${esc(t.note)}</dc:description></cp:coreProperties>`
  );
  zip.file(
    'xl/workbook.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${esc(t.title.slice(0, 31).replace(/[\\/?*[\]:]/g, ''))}" sheetId="1" r:id="rId1"/></sheets></workbook>`
  );
  zip.file(
    'xl/_rels/workbook.xml.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'
  );
  zip.file(
    'xl/styles.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFE7A3"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'
  );
  zip.file(
    'xl/worksheets/sheet1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:${last}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths
      .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
      .join('')}</cols><sheetData>${rows.join('')}</sheetData><autoFilter ref="A1:${last}"/></worksheet>`
  );
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

async function docx(t: TableExport): Promise<Blob> {
  const d = await import('docx');
  const run = (text: string, opts: { bold?: boolean; color?: string; size?: number } = {}) => new d.TextRun({ text, ...opts });
  const para = (text: string, opts: { bold?: boolean; color?: string; size?: number } = {}) => new d.Paragraph({ children: [run(text, opts)] });
  const header = new d.TableRow({
    tableHeader: true,
    children: t.columns.map(
      c => new d.TableCell({ children: [para(c.label, { bold: true, size: 18 })], shading: { type: d.ShadingType.CLEAR, color: 'auto', fill: 'FFE7A3' } })
    ),
  });
  const body = t.rows.map(r => new d.TableRow({ children: t.columns.map(c => new d.TableCell({ children: [para(String(r[c.key] ?? ''), { size: 18 })] })) }));
  const doc = new d.Document({
    creator: 'Connection Matters',
    title: t.title,
    sections: [
      {
        properties: { page: { size: { orientation: t.columns.length > 5 ? d.PageOrientation.LANDSCAPE : d.PageOrientation.PORTRAIT } } },
        children: [
          new d.Paragraph({ text: t.title, heading: d.HeadingLevel.TITLE }),
          new d.Paragraph({ children: [run(t.note, { color: MUTED, size: 18 })], spacing: { after: 200 } }),
          new d.Table({ width: { size: 100, type: d.WidthType.PERCENTAGE }, rows: [header, ...body] }),
          new d.Paragraph({ children: [run(`${t.rows.length} rows.`, { color: MUTED, size: 18 })], spacing: { before: 200 } }),
        ],
      },
    ],
  });
  return d.Packer.toBlob(doc);
}

async function pdf(t: TableExport): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: t.columns.length > 5 ? 'landscape' : 'portrait' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 40;
  const rgb = (hex: string) => [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)] as const;
  // Column widths follow the longest text in each column, within limits.
  const want = t.columns.map(c => Math.min(40, Math.max(c.label.length, ...t.rows.map(r => String(r[c.key] ?? '').length))) + 2);
  const total = want.reduce((a, b) => a + b, 0);
  const widths = want.map(n => ((W - 2 * M) * n) / total);
  const xs = widths.map((_, i) => M + widths.slice(0, i).reduce((a, b) => a + b, 0));
  const size = 9;
  const lineH = size * 1.3;
  let y = M;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(...rgb(INK));
  doc.text(t.title, M, y + 18);
  y += 28;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...rgb(MUTED));
  const note = doc.splitTextToSize(t.note, W - 2 * M) as string[];
  doc.text(note, M, y + 9);
  y += note.length * 12 + 10;
  const head = () => {
    doc.setFillColor(255, 231, 163);
    doc.rect(M, y, W - 2 * M, lineH + 6, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(size);
    doc.setTextColor(...rgb(INK));
    t.columns.forEach((c, i) => doc.text(c.label, xs[i] + 3, y + size + 3));
    y += lineH + 8;
    doc.setFont('helvetica', 'normal');
  };
  head();
  t.rows.forEach((r, n) => {
    const cells = t.columns.map((c, i) => doc.splitTextToSize(String(r[c.key] ?? ''), widths[i] - 6) as string[]);
    const h = Math.max(1, ...cells.map(c => c.length)) * lineH + 4;
    if (y + h > H - M) {
      doc.addPage();
      y = M;
      head();
    }
    if (n % 2) {
      doc.setFillColor(246, 242, 232);
      doc.rect(M, y - 2, W - 2 * M, h, 'F');
    }
    doc.setTextColor(...rgb(INK));
    cells.forEach((c, i) => doc.text(c, xs[i] + 3, y + size));
    y += h;
  });
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFontSize(8);
    doc.setTextColor(...rgb(MUTED));
    doc.text(`${t.title}, page ${p} of ${pages}`, M, H - 18);
  }
  return doc.output('blob');
}

/** Saves the table on this device in the chosen format. */
export async function exportTable(t: TableExport, format: ExportFormat) {
  if (format === 'csv') {
    save(new Blob([String.fromCharCode(0xfeff) + tableToCsv(t)], { type: 'text/csv;charset=utf-8' }), `${t.fileBase}.csv`);
  } else if (format === 'xlsx') save(await xlsx(t), `${t.fileBase}.xlsx`);
  else if (format === 'docx') save(await docx(t), `${t.fileBase}.docx`);
  else save(await pdf(t), `${t.fileBase}.pdf`);
}

/** A blank list with the columns the import reads best, as a starting point for the team. */
export const TEMPLATE: TableExport = {
  title: 'TWB import template',
  fileBase: 'twb-import-template',
  note: 'One person per row; the two rows here are examples, so replace them. Each person needs a phone number or an email. Dates can be 13/12/2026 or 2026-12-13.',
  columns: [
    { key: 'first', label: 'First name' },
    { key: 'last', label: 'Last name' },
    { key: 'phone', label: 'Phone' },
    { key: 'email', label: 'Email' },
    { key: 'area', label: 'Area' },
    { key: 'gender', label: 'Gender' },
    { key: 'group', label: 'Ministry' },
    { key: 'stage', label: 'Journey stage' },
    { key: 'date', label: 'First visit' },
    { key: 'consent', label: 'Can contact' },
  ],
  rows: [
    { first: 'Adaeze', last: 'Okafor', phone: '0803 555 0101', email: '', area: 'Lekki', gender: 'Female', group: 'Red Carpet', stage: 'Welcomed', date: '13/12/2026', consent: 'Yes' },
    { first: 'Tunde', last: 'Bello', phone: '', email: 'tunde@example.com', area: 'Yaba', gender: 'Male', group: '', stage: 'Second Sunday', date: '06/12/2026', consent: 'No' },
  ],
};

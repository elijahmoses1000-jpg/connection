// v1.10: reads a team's own list in the browser, so the file itself is never uploaded or stored anywhere.
// CSV and text are read directly; Excel (.xlsx) and Word (.docx) are zip files of XML, opened with JSZip;
// PDF text is read with PDF.js. Each library loads only when a file of that kind is chosen.

import { parseCsv } from '../../shared/dataTransfer';

export type FileKind = 'csv' | 'xlsx' | 'docx' | 'pdf';

export const ACCEPT = '.csv,.txt,.tsv,.xlsx,.docx,.pdf,text/csv,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export const MAX_BYTES = 8 * 1024 * 1024;

export function kindOf(name: string): FileKind | null {
  const ext = name.toLowerCase().split('.').pop() ?? '';
  if (['csv', 'txt', 'tsv'].includes(ext)) return 'csv';
  if (ext === 'xlsx' || ext === 'xlsm') return 'xlsx';
  if (ext === 'docx') return 'docx';
  if (ext === 'pdf') return 'pdf';
  return null;
}

/** A plain reason for a file we cannot read, or null. */
export function unsupported(name: string): string | null {
  const ext = name.toLowerCase().split('.').pop() ?? '';
  if (ext === 'xls') return 'This is an old Excel file (.xls). Open it in Excel or Google Sheets and save it as .xlsx or CSV, then choose it again.';
  if (ext === 'doc') return 'This is an old Word file (.doc). Open it in Word or Google Docs and save it as .docx, then choose it again.';
  if (!kindOf(name)) return 'Choose a CSV, Excel (.xlsx), Word (.docx) or PDF file.';
  return null;
}

const xml = (text: string) => new DOMParser().parseFromString(text, 'application/xml');
const byTag = (el: Document | Element, tag: string) => Array.from(el.getElementsByTagNameNS('*', tag));

/** Column letters to a zero-based index: A -> 0, AB -> 27. */
function colIndex(ref: string): number {
  const letters = /^[A-Z]+/.exec(ref)?.[0] ?? 'A';
  let n = 0;
  for (const c of letters) n = n * 26 + (c.charCodeAt(0) - 64);
  return n - 1;
}

async function readXlsx(buf: ArrayBuffer): Promise<string[][]> {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(buf);
  const text = async (path: string) => (await zip.file(path)?.async('string')) ?? '';
  // The first sheet in the workbook, wherever it is stored.
  const wb = xml(await text('xl/workbook.xml'));
  const firstSheet = byTag(wb, 'sheet')[0];
  const rid = firstSheet?.getAttribute('r:id') ?? firstSheet?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
  const rels = xml(await text('xl/_rels/workbook.xml.rels'));
  const target = byTag(rels, 'Relationship').find(r => r.getAttribute('Id') === rid)?.getAttribute('Target') ?? 'worksheets/sheet1.xml';
  const sheetPath = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;
  const shared = byTag(xml(await text('xl/sharedStrings.xml')), 'si').map(si => byTag(si, 't').map(t => t.textContent ?? '').join(''));
  const sheet = xml(await text(sheetPath));
  const rows: string[][] = [];
  for (const row of byTag(sheet, 'row')) {
    const cells: string[] = [];
    for (const c of byTag(row, 'c')) {
      const type = c.getAttribute('t');
      const v = byTag(c, 'v')[0]?.textContent ?? '';
      const value =
        type === 's' ? (shared[Number(v)] ?? '') : type === 'inlineStr' ? byTag(c, 't').map(t => t.textContent ?? '').join('') : type === 'b' ? (v === '1' ? 'TRUE' : 'FALSE') : v;
      cells[colIndex(c.getAttribute('r') ?? '')] = value.trim();
    }
    rows.push(Array.from(cells, x => x ?? ''));
  }
  return rows.filter(r => r.some(Boolean));
}

async function readDocx(buf: ArrayBuffer): Promise<string[][]> {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(buf);
  const doc = xml((await zip.file('word/document.xml')?.async('string')) ?? '');
  const cellText = (el: Element) =>
    byTag(el, 'p')
      .map(p => byTag(p, 't').map(t => t.textContent ?? '').join(''))
      .filter(Boolean)
      .join(' ')
      .trim();
  // A table in the document is the list. Take the largest one.
  const tables = byTag(doc, 'tbl')
    .map(t => byTag(t, 'tr').map(tr => byTag(tr, 'tc').map(cellText)))
    .sort((a, b) => b.length - a.length);
  if (tables[0]?.length) return tables[0].filter(r => r.some(Boolean));
  // No table: one person per line, with commas or tabs between the details.
  const lines = byTag(doc, 'p').map(p =>
    Array.from(p.getElementsByTagNameNS('*', '*'))
      .map(n => (n.localName === 't' ? (n.textContent ?? '') : n.localName === 'tab' ? '\t' : ''))
      .join('')
  );
  return parseCsv(lines.filter(l => l.trim()).join('\n'));
}

interface PdfItem {
  str: string;
  x: number;
  y: number;
  w: number;
}

async function readPdf(buf: ArrayBuffer): Promise<string[][]> {
  const pdfjs = await import('pdfjs-dist');
  const { default: workerUrl } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
  const lines: PdfItem[][] = [];
  for (let n = 1; n <= Math.min(pdf.numPages, 60); n++) {
    const page = await pdf.getPage(n);
    const content = await page.getTextContent();
    const items = (content.items as { str?: string; transform?: number[]; width?: number }[])
      .filter(i => i.str && i.str.trim() && i.transform)
      .map(i => ({ str: i.str!.trim(), x: i.transform![4], y: i.transform![5], w: i.width ?? 0 }));
    // Items on the same line share a baseline, give or take a couple of points.
    const pageLines: PdfItem[][] = [];
    for (const it of items.sort((a, b) => b.y - a.y || a.x - b.x)) {
      const line = pageLines.find(l => Math.abs(l[0].y - it.y) < 3);
      if (line) line.push(it);
      else pageLines.push([it]);
    }
    lines.push(...pageLines.map(l => l.sort((a, b) => a.x - b.x)));
  }
  // Words closer than a few points belong to one cell.
  const cellsOf = (line: PdfItem[]) => {
    const cells: { x: number; text: string }[] = [];
    let end = -Infinity;
    for (const it of line) {
      if (cells.length && it.x - end < 6) cells[cells.length - 1].text += (it.x - end > 1 ? ' ' : '') + it.str;
      else cells.push({ x: it.x, text: it.str });
      end = it.x + it.w;
    }
    return cells;
  };
  const split = lines.map(cellsOf);
  // The header is the line with the most cells near the top; its cells set the columns for every line below.
  const headerAt = split.slice(0, 12).reduce((best, l, i, all) => (l.length > all[best].length ? i : best), 0);
  const columns = split[headerAt]?.map(c => c.x) ?? [];
  if (columns.length < 2) return split.map(l => l.map(c => c.text));
  const rows: string[][] = [];
  for (const l of split.slice(headerAt)) {
    const row = columns.map(() => '');
    for (const c of l) {
      let at = 0;
      for (let i = 0; i < columns.length; i++) if (c.x >= columns[i] - 4) at = i;
      row[at] = row[at] ? `${row[at]} ${c.text}` : c.text;
    }
    // A header repeated on the next page is not a person.
    if (rows.length && row.join('|') === rows[0].join('|')) continue;
    rows.push(row);
  }
  return rows;
}

/** The file as rows of cells, whatever its kind. */
export async function readTable(file: File): Promise<string[][]> {
  const kind = kindOf(file.name);
  if (kind === 'csv') return parseCsv(await file.text());
  const buf = await file.arrayBuffer();
  if (kind === 'xlsx') return readXlsx(buf);
  if (kind === 'docx') return readDocx(buf);
  if (kind === 'pdf') return readPdf(buf);
  throw new Error(unsupported(file.name) ?? 'That file could not be read.');
}

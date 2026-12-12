// Growth report exports. Each library loads only when someone asks for that format.

export interface ReportContent {
  title: string;
  date: string;
  headline: string;
  summary: string;
  wins: string[];
  risks: string[];
  actions: string[];
  facts: [string, string][];
  charts: { title: string; rows: [string, number][] }[];
  note: string;
}

const FOREST = '1D5A46';
const SUN = 'A8540A';
const INK = '14201B';
const MUTED = '56645E';

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const fileBase = (r: ReportContent) => `twb-growth-report-${r.date}`;

export async function exportPptx(r: ReportContent) {
  const { default: PptxGenJS } = await import('pptxgenjs');
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.title = r.title;
  const head = (s: ReturnType<typeof pptx.addSlide>, text: string) =>
    s.addText(text, { x: 0.6, y: 0.4, w: 12, h: 0.8, fontFace: 'Calibri', fontSize: 28, bold: true, color: INK });

  const cover = pptx.addSlide();
  cover.background = { color: 'F4F6F4' };
  cover.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 0.35, h: 7.5, fill: { color: FOREST } });
  cover.addText(r.title, { x: 0.9, y: 2.0, w: 11.5, h: 1.2, fontSize: 40, bold: true, color: INK, fontFace: 'Calibri' });
  cover.addText(r.headline, { x: 0.9, y: 3.3, w: 11.5, h: 1.2, fontSize: 20, color: FOREST, fontFace: 'Calibri' });
  cover.addText(`The WaterBrook Church, Ikoyi. ${r.date}`, { x: 0.9, y: 6.4, w: 11.5, h: 0.5, fontSize: 14, color: MUTED });

  const s1 = pptx.addSlide();
  head(s1, 'Summary');
  s1.addText(r.summary, { x: 0.6, y: 1.4, w: 12, h: 1.4, fontSize: 18, color: INK, valign: 'top' });
  s1.addTable(
    r.facts.slice(0, 10).map(([k, v]) => [
      { text: k, options: { color: MUTED, fontSize: 12 } },
      { text: v, options: { color: INK, fontSize: 12, bold: true } },
    ]),
    { x: 0.6, y: 3.0, w: 12, colW: [7, 5], border: { type: 'none' }, rowH: 0.36 }
  );

  for (const [title, items, color] of [
    ['What went well', r.wins, FOREST],
    ['What to watch', r.risks, SUN],
    ['Next week', r.actions, FOREST],
  ] as const) {
    if (!items.length) continue;
    const s = pptx.addSlide();
    head(s, title);
    s.addText(
      items.map(t => ({ text: t, options: { bullet: { code: '25CF' }, color: INK, fontSize: 20, paraSpaceAfter: 14 } })),
      { x: 0.8, y: 1.5, w: 11.6, h: 5, valign: 'top' }
    );
    s.addShape(pptx.ShapeType.rect, { x: 0.6, y: 1.5, w: 0.08, h: 4.5, fill: { color } });
  }

  for (const c of r.charts) {
    if (!c.rows.length) continue;
    const s = pptx.addSlide();
    head(s, c.title);
    s.addChart(pptx.ChartType.bar, [{ name: c.title, labels: c.rows.map(x => x[0]), values: c.rows.map(x => x[1]) }], {
      x: 0.6,
      y: 1.4,
      w: 12,
      h: 5.6,
      barDir: c.rows.length > 6 ? 'bar' : 'col',
      chartColors: [FOREST],
      showValue: true,
      dataLabelColor: INK,
      catAxisLabelColor: MUTED,
      valAxisLabelColor: MUTED,
      valGridLine: { color: 'E3E8E5', size: 1 },
      showLegend: false,
    });
  }

  const end = pptx.addSlide();
  head(end, 'About these numbers');
  end.addText(r.note, { x: 0.6, y: 1.5, w: 12, h: 4, fontSize: 16, color: MUTED, valign: 'top' });
  const blob = (await pptx.write({ outputType: 'blob' })) as Blob;
  save(blob, `${fileBase(r)}.pptx`);
}

export async function exportDocx(r: ReportContent) {
  const d = await import('docx');
  const p = (text: string, opts: { bold?: boolean; color?: string; size?: number } = {}) =>
    new d.Paragraph({ children: [new d.TextRun({ text, bold: opts.bold, color: opts.color, size: opts.size })], spacing: { after: 120 } });
  const h = (text: string, level: (typeof d.HeadingLevel)[keyof typeof d.HeadingLevel]) => new d.Paragraph({ text, heading: level, spacing: { before: 240, after: 120 } });
  const bullets = (items: string[]) => items.map(t => new d.Paragraph({ text: t, bullet: { level: 0 } }));
  const table = (rows: [string, string][]) =>
    new d.Table({
      width: { size: 100, type: d.WidthType.PERCENTAGE },
      rows: rows.map(
        ([k, v]) =>
          new d.TableRow({
            children: [
              new d.TableCell({ children: [p(k, { color: MUTED })], width: { size: 65, type: d.WidthType.PERCENTAGE } }),
              new d.TableCell({ children: [p(v, { bold: true })], width: { size: 35, type: d.WidthType.PERCENTAGE } }),
            ],
          })
      ),
    });
  const doc = new d.Document({
    creator: 'Connection Matters',
    title: r.title,
    sections: [
      {
        children: [
          new d.Paragraph({ text: r.title, heading: d.HeadingLevel.TITLE }),
          p(`The WaterBrook Church, Ikoyi. ${r.date}`, { color: MUTED }),
          p(r.headline, { bold: true, color: FOREST, size: 28 }),
          p(r.summary),
          h('Key numbers', d.HeadingLevel.HEADING_1),
          table(r.facts),
          h('What went well', d.HeadingLevel.HEADING_1),
          ...bullets(r.wins),
          h('What to watch', d.HeadingLevel.HEADING_1),
          ...bullets(r.risks),
          h('Next week', d.HeadingLevel.HEADING_1),
          ...bullets(r.actions),
          ...r.charts.flatMap(c =>
            c.rows.length ? [h(c.title, d.HeadingLevel.HEADING_2), table(c.rows.map(([k, v]) => [k, String(v)]))] : []
          ),
          h('About these numbers', d.HeadingLevel.HEADING_2),
          p(r.note, { color: MUTED }),
        ],
      },
    ],
  });
  save(await d.Packer.toBlob(doc), `${fileBase(r)}.docx`);
}

export async function exportPdf(r: ReportContent) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 48;
  let y = M;
  const rgb = (hex: string) => [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)] as const;
  const need = (h: number) => {
    if (y + h > H - M) {
      doc.addPage();
      y = M;
    }
  };
  const text = (s: string, size = 11, color = INK, bold = false, gap = 6) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...rgb(color));
    const lines = doc.splitTextToSize(s, W - 2 * M) as string[];
    need(lines.length * size * 1.35);
    doc.text(lines, M, y + size);
    y += lines.length * size * 1.35 + gap;
  };
  doc.setFillColor(...rgb(FOREST));
  doc.rect(0, 0, 10, H, 'F');
  text(r.title, 24, INK, true, 4);
  text(`The WaterBrook Church, Ikoyi. ${r.date}`, 10, MUTED, false, 14);
  text(r.headline, 14, FOREST, true, 8);
  text(r.summary, 11, INK, false, 14);
  text('Key numbers', 14, INK, true, 6);
  for (const [k, v] of r.facts) {
    need(16);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...rgb(MUTED));
    doc.text(doc.splitTextToSize(k, 300) as string[], M, y + 10);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...rgb(INK));
    doc.text(doc.splitTextToSize(v, W - 2 * M - 320) as string[], M + 320, y + 10);
    y += 18;
  }
  y += 8;
  for (const [title, items] of [
    ['What went well', r.wins],
    ['What to watch', r.risks],
    ['Next week', r.actions],
  ] as const) {
    text(title, 14, INK, true, 4);
    for (const i of items) text(`•  ${i}`, 11, INK, false, 4);
    y += 8;
  }
  for (const c of r.charts) {
    if (!c.rows.length) continue;
    text(c.title, 13, INK, true, 6);
    const max = Math.max(1, ...c.rows.map(x => x[1]));
    for (const [label, value] of c.rows) {
      need(18);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(...rgb(MUTED));
      doc.text(label.slice(0, 32), M, y + 10);
      doc.setFillColor(...rgb(FOREST));
      const bw = ((W - 2 * M - 210) * value) / max;
      if (bw > 0) doc.roundedRect(M + 170, y + 2, bw, 10, 2, 2, 'F');
      doc.setTextColor(...rgb(INK));
      doc.text(String(value), M + 176 + bw, y + 10);
      y += 16;
    }
    y += 10;
  }
  text(r.note, 9, MUTED);
  save(doc.output('blob'), `${fileBase(r)}.pdf`);
}

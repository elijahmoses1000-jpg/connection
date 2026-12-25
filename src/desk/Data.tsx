import { DownloadSimple, FileArrowUp, Info, UploadSimple } from '@phosphor-icons/react';
import { useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { api } from '../api';
import { STAGES as STAGE_CHOICES } from '../../shared/people';
import { IMPORT_FIELDS, batches, findHeaderRow, guessMapping, isPrivateHeader, rowProblem, toImportRow, type ImportField, type TableExport } from '../../shared/dataTransfer';
import { ACCEPT, MAX_BYTES, readTable, unsupported } from './fileRead';
import { FORMATS, TEMPLATE, exportTable, type ExportFormat } from './tableExport';
import { deskError } from './Shell';

interface Loaded {
  name: string;
  headers: string[];
  body: string[][];
  mapping: (ImportField | '')[];
}

interface Result {
  row: number;
  status: 'added' | 'matched' | 'skipped';
  reason?: string;
  name?: string;
}

const DATASETS = [
  { id: 'people', label: 'People', hint: 'Everyone on the desk: first name, area, journey stage, group, consent and dates.' },
  { id: 'followups', label: 'Follow-ups', hint: 'Every follow-up: who, what kind, assigned to, due, status and outcome.' },
] as const;

/** v1.10: bring the follow-up team's own list in (CSV, Excel, Word or PDF), and take tables out in the same formats. */
export function DataPage() {
  const [file, setFile] = useState<Loaded | null>(null);
  const [reading, setReading] = useState(false);
  const [stage, setStage] = useState('welcomed');
  const [allContact, setAllContact] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [results, setResults] = useState<Result[] | null>(null);
  const [error, setError] = useState<string>();
  const [dataset, setDataset] = useState<(typeof DATASETS)[number]['id']>('people');
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState<string>();
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const rows = useMemo(
    () =>
      file
        ? file.body.map((cells, i) => {
            const r = toImportRow(cells, file.mapping);
            return { n: i + 1, r, problem: rowProblem(r) };
          })
        : [],
    [file]
  );
  const ready = rows.filter(x => !x.problem);
  const leftOut = file ? file.headers.filter((h, i) => !file.mapping[i] && h) : [];
  const privateLeftOut = leftOut.filter(isPrivateHeader);
  const hasConsentColumn = Boolean(file?.mapping.includes('canContact'));

  async function choose(f: File | undefined) {
    if (!f) return;
    setError(undefined);
    setResults(null);
    setNote(undefined);
    const why = unsupported(f.name);
    if (why) return setError(why);
    if (f.size > MAX_BYTES) return setError('That file is larger than 8 MB. Split it into smaller files, or save it as CSV.');
    setReading(true);
    try {
      const table = await readTable(f);
      const at = findHeaderRow(table);
      const headers = (table[at] ?? []).map(h => h.trim());
      const body = table.slice(at + 1).filter(r => r.some(c => c.trim()));
      if (!headers.length || !body.length) throw new Error('No rows were found in that file. Check it has one person per row, with a heading row on top.');
      if (body.length > 2000) throw new Error(`That file has ${body.length} rows. Import up to 2,000 at a time: split it into smaller files.`);
      setFile({ name: f.name, headers, body, mapping: guessMapping(headers) });
    } catch (e) {
      setFile(null);
      setError(e instanceof Error && e.message ? e.message : 'That file could not be read. Try saving it as CSV.');
    } finally {
      setReading(false);
      if (input.current) input.current.value = '';
    }
  }

  function remap(i: number, field: ImportField | '') {
    if (!file) return;
    // A field can only come from one column: choosing it here clears it elsewhere.
    const mapping = file.mapping.map((m, j) => (j === i ? field : m === field && field ? '' : m));
    setFile({ ...file, mapping });
  }

  async function runImport() {
    if (!file || !ready.length) return;
    setError(undefined);
    setResults(null);
    const payload = ready.map(x => ({ row: x.n, ...x.r }));
    const parts = batches(payload);
    const out: Result[] = rows.filter(x => x.problem).map(x => ({ row: x.n, status: 'skipped' as const, reason: x.problem! }));
    let sent = 0;
    setProgress({ done: 0, total: payload.length });
    try {
      for (let i = 0; i < parts.length; i++) {
        const last = i === parts.length - 1;
        const totals = last
          ? {
              added: out.filter(r => r.status === 'added').length,
              matched: out.filter(r => r.status === 'matched').length,
              skipped: out.filter(r => r.status === 'skipped').length,
            }
          : undefined;
        const r = await api<{ results: Result[] }>('/api/admin/people/import', {
          admin: true,
          body: { rows: parts[i], fileName: file.name, stage, canContact: allContact, last, totals },
        });
        out.push(...r.results);
        sent += parts[i].length;
        setProgress({ done: sent, total: payload.length });
      }
      setResults(out.sort((a, b) => a.row - b.row));
      setFile(null);
    } catch (e) {
      setResults(out.length ? out.sort((a, b) => a.row - b.row) : null);
      setError(`${deskError(e)} ${out.length ? 'The rows above were saved before it stopped; choosing the file again will match them rather than add them twice.' : ''}`.trim());
    } finally {
      setProgress(null);
    }
  }

  async function exportAs(format: ExportFormat) {
    setBusy(format);
    setError(undefined);
    setNote(undefined);
    try {
      const t = await api<TableExport>('/api/admin/data/export', { admin: true, body: { dataset } });
      await exportTable(t, format);
      setNote(`Downloaded ${t.rows.length} rows. It has first names only: no phone numbers, emails, notes or prayer requests.`);
    } catch (e) {
      setError(deskError(e));
    } finally {
      setBusy('');
    }
  }

  const count = (s: Result['status']) => results?.filter(r => r.status === s).length ?? 0;
  const skipped = results?.filter(r => r.status === 'skipped') ?? [];

  function downloadSkipped() {
    void exportTable(
      {
        title: 'Rows not imported',
        fileBase: 'twb-import-skipped',
        note: 'Fix these rows in your file and import it again. Rows already imported are matched, not added twice.',
        columns: [
          { key: 'row', label: 'Row in your file' },
          { key: 'reason', label: 'Why' },
        ],
        rows: skipped.map(s => ({ row: s.row, reason: s.reason ?? '' })),
      },
      'csv'
    );
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Import and export</h1>
          <p>Bring in the list your team already keeps, then take tables out as Excel, CSV, Word or PDF.</p>
        </div>
      </header>
      {error && (
        <p className="notice error" role="alert" style={{ marginBottom: '1rem' }}>
          {error}
        </p>
      )}
      {note && (
        <p className="notice good" role="status" style={{ marginBottom: '1rem' }}>
          {note}
        </p>
      )}

      <div className="crm-grid data-page">
        <section className="panel span-2" aria-labelledby="import-t">
          <h2 id="import-t">
            <FileArrowUp aria-hidden="true" /> Bring in your list
          </h2>
          <p className="small muted">
            A CSV, Excel (.xlsx), Word (.docx) or PDF file with one person per row. The file is read on this computer and is not uploaded or stored; only
            the rows you import are saved. Each person needs a phone number or an email. Someone already on the desk with the same phone or email is matched,
            not added twice. Notes and prayer columns are always left out. Only the lead or the pastor can import.
          </p>

          {!file && (
            <div
              className={`file-drop${drag ? ' over' : ''}`}
              onDragOver={(e: DragEvent) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e: DragEvent) => {
                e.preventDefault();
                setDrag(false);
                void choose(e.dataTransfer.files[0]);
              }}
            >
              <UploadSimple size={32} aria-hidden="true" />
              <label className="btn primary">
                {reading ? 'Reading the file' : 'Choose a file'}
                <input
                  ref={input}
                  type="file"
                  accept={ACCEPT}
                  className="visually-hidden"
                  disabled={reading}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => void choose(e.target.files?.[0])}
                />
              </label>
              <span className="small muted">or drop it here. Up to 2,000 people and 8 MB.</span>
              <span className="small">
                Starting fresh?{' '}
                <button type="button" className="linklike" onClick={() => void exportTable(TEMPLATE, 'xlsx')}>
                  Excel template
                </button>{' '}
                or{' '}
                <button type="button" className="linklike" onClick={() => void exportTable(TEMPLATE, 'csv')}>
                  CSV template
                </button>
              </span>
            </div>
          )}

          {file && (
            <div className="stack" style={{ ['--gap' as string]: '1rem', marginTop: '1rem' }}>
              <p className="small">
                <strong>{file.name}</strong>: {file.body.length} row{file.body.length === 1 ? '' : 's'}. {ready.length} ready to import
                {rows.length - ready.length ? `, ${rows.length - ready.length} will be skipped (see below)` : ''}.
              </p>

              <fieldset className="map-cols">
                <legend className="small">
                  <strong>Check the columns.</strong> We guessed what each column holds; change any that are wrong.
                </legend>
                {file.headers.map((h, i) => (
                  <label key={i} className="field">
                    <span>{h || `Column ${i + 1}`}</span>
                    <select value={file.mapping[i]} onChange={e => remap(i, e.target.value as ImportField | '')} disabled={isPrivateHeader(h)}>
                      <option value="">Leave out</option>
                      {IMPORT_FIELDS.map(f => (
                        <option key={f.id} value={f.id}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                    {isPrivateHeader(h) && <span className="hint">Notes and prayer requests are never imported.</span>}
                  </label>
                ))}
              </fieldset>
              {privateLeftOut.length > 0 && (
                <p className="notice info small">
                  <Info aria-hidden="true" /> Left out on purpose: {privateLeftOut.join(', ')}. Care notes stay with the pastoral team and are added on each person's
                  page, never from a file.
                </p>
              )}

              <div className="pair" style={{ alignItems: 'start' }}>
                <label className="field">
                  <span>Journey stage, where the file has none</span>
                  <select value={stage} onChange={e => setStage(e.target.value)}>
                    {STAGE_CHOICES.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                  <span className="hint">"Welcomed" puts them in the Mon-Tue calls. Choose "Integrated" for people already settled in the church.</span>
                </label>
                <label className="check" style={{ alignSelf: 'start' }}>
                  <input type="checkbox" checked={allContact} onChange={e => setAllContact(e.target.checked)} />
                  <span>
                    {hasConsentColumn ? 'Where the consent column is blank: ' : ''}these people agreed to be contacted by TWB.
                    <span className="hint block">Leave it off if you are not sure. They are kept, but no one calls them until they agree.</span>
                  </span>
                </label>
              </div>

              <div className="table-wrap">
                <table className="preview-table small">
                  <caption className="visually-hidden">The first rows as they will be imported</caption>
                  <thead>
                    <tr>
                      <th scope="col">Row</th>
                      <th scope="col">Name</th>
                      <th scope="col">Phone or email</th>
                      <th scope="col">Area</th>
                      <th scope="col">Stage</th>
                      <th scope="col">First visit</th>
                      <th scope="col">Check</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, 8).map(x => (
                      <tr key={x.n}>
                        <td className="mono">{x.n}</td>
                        <td>{[x.r.firstName, x.r.lastName].filter(Boolean).join(' ') || '—'}</td>
                        <td className="nowrap">{x.r.phone || x.r.email || '—'}</td>
                        <td>{x.r.area ?? ''}</td>
                        <td>{x.r.stage ? STAGE_CHOICES.find(s => s.id === x.r.stage)?.label : <span className="muted">default</span>}</td>
                        <td className="nowrap">{x.r.firstVisit ?? <span className="muted">today</span>}</td>
                        <td>{x.problem ? <span className="pill warn">{x.problem}</span> : <span className="pill">Ready</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {rows.length > 8 && <p className="tiny muted">Showing the first 8 of {rows.length}.</p>}

              <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
                <button type="button" className="btn primary" disabled={!ready.length || progress !== null} onClick={() => void runImport()}>
                  {progress ? `Importing ${progress.done} of ${progress.total}` : `Import ${ready.length} ${ready.length === 1 ? 'person' : 'people'}`}
                </button>
                <button type="button" className="btn quiet" disabled={progress !== null} onClick={() => setFile(null)}>
                  Choose another file
                </button>
              </div>
            </div>
          )}

          {results && (
            <div className="stack" style={{ ['--gap' as string]: '0.75rem', marginTop: '1rem' }} role="status">
              <p className="notice good">
                Done. {count('added')} added, {count('matched')} matched people already on the desk, {count('skipped')} skipped.
                {count('added') > 0 &&
                  ` New people are on the People page${stage === 'welcomed' ? ' and in the Mon-Tue calls' : ''}, marked "Imported from the team's own list".`}
              </p>
              {skipped.length > 0 && (
                <>
                  <ul className="plain-list small">
                    {skipped.slice(0, 10).map(s => (
                      <li key={s.row}>
                        Row {s.row}: {s.reason}
                      </li>
                    ))}
                  </ul>
                  <button type="button" className="btn small" onClick={downloadSkipped}>
                    <DownloadSimple aria-hidden="true" /> Download the skipped rows
                  </button>
                </>
              )}
              <a className="btn small" href="#/people">
                Open People
              </a>
            </div>
          )}
        </section>

        <section className="panel span-2" aria-labelledby="export-t">
          <h2 id="export-t">
            <DownloadSimple aria-hidden="true" /> Take your data out
          </h2>
          <p className="small muted">
            For reports, leaders' meetings or another system. Exports have first names only: no phone numbers, emails, notes or prayer requests. Each export
            is written in the audit log. Only the lead or the pastor can export.
          </p>
          <div className="segmented" role="radiogroup" aria-label="What to export" style={{ marginTop: '0.75rem' }}>
            {DATASETS.map(d => (
              <button key={d.id} type="button" role="radio" aria-checked={dataset === d.id} aria-pressed={dataset === d.id} onClick={() => setDataset(d.id)}>
                {d.label}
              </button>
            ))}
          </div>
          <p className="small" style={{ marginTop: '0.5rem' }}>
            {DATASETS.find(d => d.id === dataset)?.hint}
          </p>
          <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.75rem' }}>
            {FORMATS.map(f => (
              <button key={f.id} type="button" className={f.id === 'xlsx' ? 'btn primary' : 'btn'} disabled={busy !== ''} onClick={() => void exportAs(f.id)}>
                {busy === f.id ? 'Preparing' : f.label}
              </button>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}

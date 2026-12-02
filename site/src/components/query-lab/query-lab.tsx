"use client";

// Query worksheet, ported from the atlas (components/querylab/Worksheet.tsx): a Questions/Objects tree, Correct or Trap,
// line-numbered SQL, Replay (shows the stored result again), Results, Details and Notes. A phone swaps the tree for a select.
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import type { Value } from "@/components/schema/model";
import { ModIcon, modStyle } from "@/components/schema/module-mark";
import { TableSheet } from "@/components/schema/table-sheet";
import { highlight } from "./highlight";
import type { LabQuery, LabView, QueryLabModel } from "./model";
import "./query-lab.css";

type Pane = "results" | "details" | "notes";
const MAX_ROWS = 50;
const plural = (n: number, word: string) => `${n.toLocaleString("en-US")} ${word}${n === 1 ? "" : "s"}`;
/** Keys and ids are labels, not quantities: no thousands separators. */
const ID_COLUMN = /(^|_)(key|id)$/i;
const numeric = (v: Value) => typeof v === "number" || (typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v));

const Caret = () => <svg className="qw-car" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5l5 4.5-5 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;

/** Tab list with roving focus (arrow keys). */
function Tabs<T extends string>({ label, tabs, value, onPick, className }: { label: string; tabs: { id: T; label: string }[]; value: T; onPick(id: T): void; className: string }) {
  const move = (e: KeyboardEvent, i: number) => {
    const to = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 + tabs.length : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    const next = tabs[to % tabs.length];
    onPick(next.id);
    (e.currentTarget.parentElement?.children[to % tabs.length] as HTMLElement | undefined)?.focus();
  };
  return (
    <div role="tablist" aria-label={label} className={className}>
      {tabs.map((t, i) => (
        <button key={t.id} type="button" role="tab" aria-selected={value === t.id} tabIndex={value === t.id ? 0 : -1} onKeyDown={(e) => move(e, i)} onClick={() => onPick(t.id)}>{t.label}</button>
      ))}
    </div>
  );
}

/** Read-only SQL editor: line numbers, one `.line` per line; plain text until the highlighter arrives. */
function Editor({ code, label }: { code: string; label: string }) {
  const [done, setDone] = useState<{ code: string; html: string } | null>(null);
  useEffect(() => {
    let live = true;
    highlight(code).then((html) => { if (live) setDone({ code, html }); }).catch(() => { /* plain text stays */ });
    return () => { live = false; };
  }, [code]);
  return (
    <div className="qw-ed" role="region" aria-label={label} tabIndex={0}>
      {done?.code === code
        ? <div className="qw-hl" dangerouslySetInnerHTML={{ __html: done.html }} />
        : <pre className="qw-hl"><code>{code.split("\n").map((line, i) => <span className="line" key={i}>{line}{"\n"}</span>)}</code></pre>}
    </div>
  );
}

type DiffRow = { row: readonly Value[]; state?: "changed" | "extra" | "missing"; right?: readonly Value[] };

/** The trap rows against the correct ones, matched on the leading label columns (more of them while they are not unique). */
function against(trap: LabView, correct: LabView): DiffRow[] {
  const width = correct.columns.length;
  const measure = correct.columns.findIndex((_, j) => correct.rows.some((r) => numeric(r[j])));
  let k = measure < 0 ? width : Math.max(1, measure);
  const key = (r: readonly Value[]) => JSON.stringify(r.slice(0, k));
  const distinct = new Set(correct.rows.map((r) => JSON.stringify(r))).size;
  while (k < width && new Set(correct.rows.map(key)).size < distinct) k++;
  // Every copy is kept: a result may hold the same row twice. Identical rows pair off first.
  const left = new Map<string, (readonly Value[])[]>();
  for (const r of correct.rows) left.set(key(r), [...(left.get(key(r)) ?? []), r]);
  const exact = trap.rows.map((row) => {
    const same = left.get(key(row)) ?? [];
    const i = same.findIndex((r) => r.length === row.length && r.every((v, j) => v === row[j]));
    if (i >= 0) same.splice(i, 1);
    return i >= 0;
  });
  const rows = trap.rows.map((row, n): DiffRow => {
    if (exact[n]) return { row };
    const right = left.get(key(row))?.shift();
    return right ? { row, right, state: "changed" } : { row, state: "extra" };
  });
  return [...rows, ...[...left.values()].flat().map((row): DiffRow => ({ row, state: "missing" }))];
}

function Grid({ view, label, correct }: { view: LabView; label: string; correct?: LabView }) {
  // Rows are only compared when both results have the same columns.
  const reshaped = correct !== undefined && JSON.stringify(correct.columns) !== JSON.stringify(view.columns);
  const all: DiffRow[] = correct && !reshaped ? against(view, correct) : view.rows.map((row) => ({ row }));
  const rows = all.slice(0, MAX_ROWS);
  const right = view.columns.map((_, j) => rows.some((r) => r.row[j] !== null) && rows.every((r) => r.row[j] === null || numeric(r.row[j])));
  const show = (v: Value, column: string) => (v === null ? "NULL" : typeof v === "number" && !ID_COLUMN.test(column) ? v.toLocaleString("en-US", { maximumFractionDigits: 6 }) : String(v));
  const differ = all.filter((r) => r.state === "changed" || r.state === "extra").length;
  const missing = all.filter((r) => r.state === "missing").length;
  const captured = Math.min(view.rows.length, MAX_ROWS);
  return (
    <>
      {correct && (
        <p className="qw-diffsum">
          {reshaped ? "The trap returns different columns from the correct result." : `${differ} of ${view.rows.length} rows differ from the correct result.`}{missing > 0 && ` ${plural(missing, "correct row")} missing.`}
        </p>
      )}
      <div className="gridwrap" tabIndex={0} role="region" aria-label={`${label}, scrollable`}>
        <table className="dgrid" aria-label={label}>
          <thead><tr>{view.columns.map((c, j) => <th key={c} scope="col" className={right[j] ? "num" : undefined}>{c}</th>)}</tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} data-diff={r.state}>
                {r.row.map((v, j) => {
                  const wrong = r.right !== undefined && r.right[j] !== v;
                  return (
                    <td key={j} className={v === null ? "null" : right[j] ? "num" : undefined} data-wrong={wrong || undefined}>
                      {show(v, view.columns[j])}
                      {wrong && <span className="qw-right">{`correct ${show(r.right![j], view.columns[j])}`}</span>}
                      {j === 0 && r.state === "missing" && <span className="qw-right">missing from the trap</span>}
                      {j === 0 && r.state === "extra" && <span className="qw-right">not in the correct result</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
            {rows.length === 0 && <tr><td className="null" colSpan={view.columns.length}>0 rows</td></tr>}
          </tbody>
        </table>
      </div>
      {view.rowCount > captured && <p className="qw-more">Showing the first {captured} rows of {view.rowCount.toLocaleString("en-US")}.</p>}
    </>
  );
}

/** Reader -> question tree with roving focus. */
function QuestionTree({ queries, sel, onPick }: { queries: QueryLabModel["queries"]; sel: LabQuery; onPick(id: string): void }) {
  const groups = [...new Set(queries.map((q) => q.persona))];
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set([sel.persona]));
  const root = useRef<HTMLUListElement>(null);
  const set = (persona: string, on: boolean) => setOpen((o) => { const s = new Set(o); if (on) s.add(persona); else s.delete(persona); return s; });
  const onKey = (e: KeyboardEvent, group?: string) => {
    const all = [...(root.current?.querySelectorAll<HTMLElement>("[data-rv]") ?? [])];
    const i = all.indexOf(e.currentTarget as HTMLElement);
    const to = e.key === "ArrowDown" ? all[i + 1] : e.key === "ArrowUp" ? all[i - 1] : e.key === "Home" ? all[0] : e.key === "End" ? all[all.length - 1] : undefined;
    if (to) { e.preventDefault(); to.focus(); }
    else if (group && (e.key === "ArrowRight" || e.key === "ArrowLeft")) { e.preventDefault(); set(group, e.key === "ArrowRight"); }
    else if (!group && e.key === "ArrowLeft") { e.preventDefault(); e.currentTarget.closest("li.qw-g")?.querySelector<HTMLElement>("[data-group]")?.focus(); }
  };
  return (
    <ul className="qw-tree" role="tree" aria-label="Questions" ref={root}>
      {groups.map((persona) => {
        const items = queries.filter((q) => q.persona === persona), isOpen = open.has(persona) || persona === sel.persona;
        return (
          <li key={persona} className="qw-g" role="none">
            <button type="button" role="treeitem" data-group data-rv aria-expanded={isOpen} aria-selected={false} onKeyDown={(e) => onKey(e, persona)} onClick={() => set(persona, !isOpen)}>
              <Caret /><span className="qw-lbl">{persona}</span><span className="bm-chip">{items.length}</span>
            </button>
            {isOpen && (
              <ul role="group">
                {items.map((q) => (
                  <li key={q.id} role="none">
                    <button type="button" role="treeitem" data-rv data-qid={q.id} aria-selected={q === sel} className="qw-leaf" onKeyDown={(e) => onKey(e)} onClick={() => onPick(q.id)}>
                      <span className="qw-lbl">{q.label}</span>
                      <span className="qw-tags"><span className="bm-chip">{q.chip}</span>{q.modules.map((m) => <span key={m.id} style={modStyle(m.id)} title={`Needs ${m.name}`}><ModIcon id={m.id} label={`Needs ${m.name}`} /></span>)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Object browser: the database schema's tables, the ones the open query reads first and marked. */
function ObjectBrowser({ model, reads, onOpen }: { model: QueryLabModel; reads: readonly string[]; onOpen(table: string): void }) {
  const names = model.schema.tables.map((t) => t.name).sort((a, b) => Number(reads.includes(b)) - Number(reads.includes(a)) || a.localeCompare(b));
  return (
    <div className="qw-obj">
      <div className="qw-db">
        <svg viewBox="0 0 16 16" aria-hidden="true"><ellipse cx="8" cy="4" rx="5.5" ry="2.2" fill="none" stroke="currentColor" strokeWidth="1.4" /><path d="M2.5 4v8c0 1.2 2.5 2.2 5.5 2.2s5.5-1 5.5-2.2V4M2.5 8c0 1.2 2.5 2.2 5.5 2.2s5.5-1 5.5-2.2" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>
        <span>{model.database}</span>
      </div>
      <ul className="qw-ul">
        {names.map((t) => (
          <li key={t}>
            <button type="button" data-testid="qw-obj" data-table={t} data-read={reads.includes(t)} className="qw-tbl" title={reads.includes(t) ? "Read by this query. Open details." : "Open details"} onClick={() => onOpen(t)}>
              <span className="qw-dot" aria-hidden="true" /><code>{t}</code>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Details({ query, view, onOpen }: { query: LabQuery; view: LabView; onOpen(table: string): void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(view.sql); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* clipboard blocked */ }
  };
  return (
    <div className="qw-details" data-testid="qw-details">
      <dl>
        <div><dt>Tables read</dt><dd>{view.reads.map((t) => <button type="button" key={t} className="qw-link" onClick={() => onOpen(t)}><code>{t}</code></button>)}</dd></div>
        {query.reader && <div><dt>Asked by</dt><dd>{query.reader}</dd></div>}
      </dl>
      <button type="button" className="qw-btn" onClick={copy}>{copied ? "Copied" : "Copy SQL"}</button>
    </div>
  );
}

export function QueryLab({ model }: { model: QueryLabModel }) {
  const [id, setId] = useState(model.queries[0].id);
  const [trapped, setTrapped] = useState(false);
  const [pane, setPane] = useState<Pane>("results");
  const [rail, setRail] = useState<"q" | "o">("q");
  const [running, setRunning] = useState(false);
  const [runs, setRuns] = useState(0);
  const [sheet, setSheet] = useState<string | null>(null);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const query = model.queries.find((q) => q.id === id) ?? model.queries[0];
  const view = (trapped && query.trap) || query.correct;
  const isTrap = view !== query.correct;
  const rewind = () => { window.clearTimeout(timer.current); setRunning(false); setRuns(0); };
  // another question: back to Correct and Results
  const pick = (next: string) => { rewind(); setId(next); setTrapped(false); setPane("results"); };
  const version = (trap: boolean) => { rewind(); setTrapped(trap); };
  const run = useCallback(() => {
    window.clearTimeout(timer.current);
    setPane("results");
    setRunning(true);
    setRuns((n) => n + 1);
    timer.current = window.setTimeout(() => setRunning(false), window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? 100 : 300);
  }, []);
  const onKey = (e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); run(); return; }
    const m = e.altKey ? /^Digit([12])$/.exec(e.code) : null; // e.key is a symbol on some layouts when Alt is down
    if (m && query.trap) { e.preventDefault(); version(m[1] === "2"); }
  };

  const notes = query.notes;
  const tabs: { id: Pane; label: string }[] = [{ id: "results", label: "Results" }, { id: "details", label: "Details" }, ...(notes ? [{ id: "notes" as const, label: "Notes" }] : [])];
  const shownPane = pane === "notes" && !notes ? "results" : pane;
  const table = model.schema.tables.find((t) => t.name === sheet);
  const output = `${isTrap ? "Trap output" : "Output"} of ${query.id}`;

  return (
    <section className="qw" aria-label="Bike-share queries" data-qid={query.id} onKeyDown={onKey}>
      <header className="qw-bar">
        <div className="qw-title"><span className="qw-id">{query.chip}</span><span className="qw-name">{query.label}</span></div>
        <button type="button" className="qw-run" onClick={run} aria-label="Replay result" title="Replay result (Ctrl+Enter)">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 2.8v10.4L13 8z" fill="currentColor" /></svg><span>Replay</span>
        </button>
      </header>

      <div className="qw-body">
        <label className="qw-pick"><span>Question</span>
          <select aria-label="Question" value={query.id} onChange={(e) => pick(e.target.value)}>
            {[...new Set(model.queries.map((q) => q.persona))].map((persona) => (
              <optgroup key={persona} label={persona}>
                {model.queries.filter((q) => q.persona === persona).map((q) => <option key={q.id} value={q.id}>{q.chip} {q.label}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <nav className="qw-rail" aria-label="Worksheet browser">
          <Tabs<"q" | "o"> label="Browser" className="qw-rtabs" value={rail} onPick={setRail} tabs={[{ id: "q", label: "Questions" }, { id: "o", label: "Objects" }]} />
          <div className="qw-rpanel">
            {rail === "q" ? <QuestionTree queries={model.queries} sel={query} onPick={pick} /> : <ObjectBrowser model={model} reads={view.reads} onOpen={setSheet} />}
          </div>
        </nav>

        <div className="qw-main">
          <div className="qw-qbar">
            <div className="qw-q">
              <p>{query.question}</p>
              {query.modules.length > 0 && (
                <p className="qw-mods" data-testid="qw-mods">
                  Needs {query.modules.map((m) => <span key={m.id} className="qw-mod" style={modStyle(m.id)}><ModIcon id={m.id} />{m.name}</span>)}
                </p>
              )}
            </div>
            {query.trap && (
              <div className="qw-seg" role="group" aria-label="Query version" style={{ "--n": 2, "--i": isTrap ? 1 : 0 } as CSSProperties}>
                <span className="qw-thumb" aria-hidden="true" />
                <button type="button" aria-pressed={!isTrap} onClick={() => version(false)} title="Correct (Alt+1)">Correct</button>
                <button type="button" aria-pressed={isTrap} onClick={() => version(true)} title="Trap (Alt+2)">Trap</button>
              </div>
            )}
          </div>
          <div className="qw-edwrap">
            <Editor code={view.sql} label={`SQL of ${query.id}`} />
            {view.why && (
              <aside className="qw-why" aria-label="Why trap is wrong">
                <h3>Why this is wrong</h3>
                <p>{view.why}</p>
              </aside>
            )}
          </div>

          <div className="qw-res">
            <Tabs<Pane> label="Result views" className="qw-ptabs" value={shownPane} onPick={setPane} tabs={tabs} />
            <div className="qw-progress" data-on={running || undefined} role={running ? "progressbar" : undefined} aria-label={running ? "Replaying the result" : undefined}><span key={runs} /></div>
            <div className="qw-pane">
              {shownPane === "results" && (
                <div className="qw-grid" data-running={running || undefined} key={`${query.id}-${isTrap}-${runs}`}>
                  <Grid view={view} label={output} correct={isTrap ? query.correct : undefined} />
                </div>
              )}
              {shownPane === "details" && <Details query={query} view={view} onOpen={setSheet} />}
              {shownPane === "notes" && notes && (
                <div className="qw-notes">
                  {notes.approach?.length ? <><h3>Approach</h3><ul>{notes.approach.map((n) => <li key={n}>{n}</li>)}</ul></> : null}
                  {notes.why && <><h3>Why this way</h3><p>{notes.why}</p></>}
                  {notes.trap && <><h3>Trap</h3><p>{notes.trap}</p></>}
                </div>
              )}
            </div>
            <div className="qw-strip" data-testid="qw-strip" role="status">
              <span>{plural(view.rowCount, "row")}</span>
              {view.elapsedMs !== undefined && <span>{view.elapsedMs.toFixed(2)} ms</span>}
              <span>{model.engine}</span>
            </div>
          </div>
        </div>
      </div>
      {table && <TableSheet table={table} onClose={() => setSheet(null)} />}
    </section>
  );
}

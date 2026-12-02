"use client";

// Schema explorer, ported from the atlas (components/diagrams/schema/index.tsx): one star on a pan and zoom canvas,
// crow's-foot lines routed from foreign-key rows to key rows, a focus lens, "+N more" in the box, a detail sheet and a
// bus matrix. Module chips and the flat/normalized switch appear once the model carries them. Phones get a grouped list.
import { ReactFlow, ReactFlowProvider, ViewportPortal, useReactFlow, useStore } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { rowY, schemaBoxes, schemaLinks, tablesOf, type SBox } from "./boxes";
import { layoutSchema } from "./layout";
import { BusMatrix } from "./matrix";
import type { Mode, SchemaModel } from "./model";
import { DimSwitch, LensMenu, ModuleSwitches, SchemaList, TableBox, ViewSwitch, type View } from "./parts";
import { marks, pillSpot, routeSchema } from "./route/edges";
import { sample, type Box } from "./route/geom";
import { pushApart } from "./route/push";
import { TableSheet } from "./table-sheet";
import "./schema-explorer.css";

/** PAD / FIRST_PAD: margins of Fit and of the first view; READ_Z keeps 12 px header text at 11 px on screen. */
const PAD = 28, FIRST_PAD = 22, MOVE_MS = 500, GAP = 48, READ_Z = 11 / 12;
const NONE: ReadonlySet<string> = new Set();
const NOTE = 52;

const still = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const dur = (ms: number) => (still() ? 0 : ms);

const PHONE = "(max-width: 767px)";
/** null on the server: the drawing needs a screen, and its library's credit link must stay out of the exported HTML
    (external links in a page's markup live only under Sources; React Flow asks for the credit to stay). */
const useNarrow = () => useSyncExternalStore<boolean | null>(
  (changed) => { const m = window.matchMedia(PHONE); m.addEventListener("change", changed); return () => m.removeEventListener("change", changed); },
  () => !!window.matchMedia?.(PHONE).matches,
  () => null,
);

function bounds(bs: Box[]) {
  const x0 = Math.min(...bs.map((b) => b.x)), y0 = Math.min(...bs.map((b) => b.y));
  const x1 = Math.max(...bs.map((b) => b.x + b.w)), y1 = Math.max(...bs.map((b) => b.y + b.h));
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
}

type Shared = {
  model: SchemaModel; boxes: SBox[]; links: ReturnType<typeof schemaLinks>; mode: Mode; setMode(m: Mode): void;
  on: ReadonlySet<string>; setOn(on: Set<string>): void; view: View; setView(v: View): void; onDetail(id: string): void;
};

/** The bus matrix reads the flat tables: it is about which dimensions a fact joins, not how they are split. */
function Matrix({ model, on, onOpen, maxHeight }: { model: SchemaModel; on: ReadonlySet<string>; onOpen(fact: string): void; maxHeight?: number }) {
  const boxes = schemaBoxes(tablesOf(model, "flat", on));
  return <BusMatrix boxes={boxes} links={schemaLinks(boxes)} modules={model.modules} onOpen={onOpen} maxHeight={maxHeight} />;
}

function Canvas({ model, boxes, links, mode, setMode, on, setOn, view, setView, onDetail, lens, setLens }: Shared & { lens: string | null; setLens(id: string | null): void }) {
  const [open, setOpen] = useState<ReadonlySet<string>>(NONE);
  const [hoverRow, setHoverRow] = useState<{ t: string; c: string } | null>(null);
  const [tip, setTip] = useState<{ id: string; x: number; y: number } | null>(null);
  const hub = model.mainFact;
  const byId = useMemo(() => new Map(boxes.map((b) => [b.id, b])), [boxes]);
  const home = useMemo(() => layoutSchema(boxes, links, hub, model.slots), [boxes, links, hub, model.slots]);
  const heightOf = useCallback((b: SBox) => (open.has(b.id) ? b.hOpen : b.h), [open]);
  // a box that grew ("+N more") stays and pushes its neighbours away
  const rects: Box[] = useMemo(() => {
    const out = boxes.map((b) => ({ id: b.id, x: home[b.id].x, y: home[b.id].y, w: b.w, h: heightOf(b) }));
    if (!open.size) return out;
    const moved = pushApart(out, [...open], GAP);
    return out.map((r) => ({ ...r, ...moved.get(r.id) }));
  }, [boxes, home, heightOf, open]);
  const at = useMemo(() => new Map(rects.map((r) => [r.id, r])), [rects]);
  const ring = useMemo(() => new Set(links.filter((l) => l.source === hub).map((l) => l.target)), [links, hub]);
  const routes = useMemo(() => routeSchema(rects, links, (_, row) => rowY(row), { hub, ring }).filter((r) => r.drawn), [rects, links, hub, ring]);
  const linkById = useMemo(() => new Map(links.map((l) => [l.id, l])), [links]);
  // a line that carries several keys gets a pill ("2 keys") on its own straight middle
  const pills = useMemo(() => {
    const out: (Box & { n: number })[] = [];
    const samples = new Map(routes.map((r) => [r.id, sample(r.segs, 3)]));
    for (const r of routes) {
      const l = linkById.get(r.id)!;
      if (l.cols.length < 2) continue;
      const w = Math.ceil(`${l.cols.length} keys`.length * 7.2 + 12), h = 18;
      const others = routes.filter((q) => q.id !== r.id).map((q) => samples.get(q.id)!);
      const spot = pillSpot(r, others, [...rects, ...out.map((p) => ({ ...p, id: `pill:${p.id}` }))], rects.find((x) => x.id === hub), w, h)
        ?? { x: (r.a.x + r.b.x - w) / 2, y: (r.a.y + r.b.y - h) / 2 };
      out.push({ id: r.id, x: spot.x, y: spot.y, w, h, n: l.cols.length });
    }
    return out;
  }, [routes, linkById, rects, hub]);

  // focus lens: the fact, the dims it points at, its lines
  const related = useMemo(() => (lens && byId.has(lens) ? new Set([lens, ...links.filter((l) => l.source === lens).map((l) => l.target)]) : null), [lens, byId, links]);

  const hot = (id: string) => {
    const l = linkById.get(id)!;
    return tip?.id === id || (!!hoverRow && ((hoverRow.t === l.source && l.cols.includes(hoverRow.c)) || (hoverRow.t === l.target && hoverRow.c === l.tCol)));
  };
  const hotRows = new Map<string, Set<string>>();
  const light = (t: string, c: string) => hotRows.set(t, (hotRows.get(t) ?? new Set()).add(c));
  if (hoverRow) {
    light(hoverRow.t, hoverRow.c);
    for (const l of links.filter((x) => hot(x.id))) { l.cols.forEach((c) => light(l.source, c)); light(l.target, l.tCol); }
  }

  // camera
  const { setViewport, getViewport, zoomIn, zoomOut, screenToFlowPosition } = useReactFlow();
  const W = useStore((s) => s.width), H = useStore((s) => s.height), zoom = useStore((s) => s.transform[2]);
  const go = useCallback((cx: number, cy: number, z: number, ms = MOVE_MS) => {
    setViewport({ x: W / 2 - cx * z, y: H / 2 - cy * z, zoom: z }, { duration: dur(ms) });
  }, [W, H, setViewport]);
  /** The tables of the modules just switched on: whole modules, as many as stay readable together. */
  const showModules = useCallback((ids: string[]) => {
    const zoomFor = (b: ReturnType<typeof bounds>) => Math.min(1, (W - FIRST_PAD * 2) / b.w, (H - FIRST_PAD * 2) / b.h);
    let shown: Box[] = [];
    for (const id of ids) {
      const next = [...shown, ...rects.filter((r) => byId.get(r.id)!.module === id)];
      if (shown.length && zoomFor(bounds(next)) < READ_Z) break;
      shown = next;
    }
    const b = bounds(shown);
    go(b.cx, b.cy, Math.max(READ_Z, zoomFor(b)));
  }, [W, H, rects, byId, go]);
  /** First view: every table when they all stay readable, else the main fact and the dimensions it points at. */
  const firstView = useCallback((ms: number) => {
    if (!W || !H) return;
    const zoomFor = (b: ReturnType<typeof bounds>) => Math.min(1, (W - FIRST_PAD * 2) / b.w, (H - FIRST_PAD * 2) / b.h);
    const all = bounds(rects);
    const b = zoomFor(all) >= READ_Z ? all : bounds(rects.filter((r) => r.id === hub || ring.has(r.id)));
    go(b.cx, b.cy, Math.max(READ_Z, zoomFor(b)), ms);
  }, [W, H, rects, ring, hub, go]);
  const fit = useCallback((only?: Set<string>) => {
    if (!W || !H) return;
    // lines can swing past the outer tables, and the zoom notice takes the top strip
    const ends = routes.flatMap((r) => sample(r.segs, 3).map((p) => ({ id: r.id, x: p.x, y: p.y, w: 0, h: 0 })));
    const b = bounds(only ? rects.filter((r) => only.has(r.id)) : [...rects, ...ends]);
    const z = Math.max(0.3, Math.min(1, (W - PAD * 2) / b.w, (H - NOTE - PAD) / b.h));
    go(b.cx, b.cy - (NOTE - PAD) / 2 / z, z);
  }, [W, H, rects, routes, go]);
  // a new canvas size, the Normalized switch and a module chip re-frame; opening a table or returning from the matrix does not
  const framed = useRef("");
  const wasOn = useRef(on);
  useEffect(() => {
    const key = `${mode}|${[...on].join()}|${W}x${H}`;
    if (!W || !H || framed.current === key) return;
    const first = !framed.current;
    framed.current = key;
    const added = model.modules.map((m) => m.id).filter((id) => on.has(id) && !wasOn.current.has(id));
    wasOn.current = on;
    if (added.length) showModules(added);
    else firstView(first ? 0 : MOVE_MS);
  }, [mode, on, W, H, firstView, showModules, model.modules]);
  // choosing a fact in the lens brings it and its dims into view
  const seen = useRef<string | null>(null);
  useEffect(() => {
    if (!related) { seen.current = null; return; }
    if (seen.current === lens) return;
    seen.current = lens;
    fit(related);
  }, [related, lens, fit]);

  /** Keyboard focus on a table off screen pans to it. */
  const reveal = useCallback((id: string) => {
    const p = at.get(id);
    if (!p || !W || !H) return;
    const v = getViewport(), sx = p.x * v.zoom + v.x, sy = p.y * v.zoom + v.y;
    if (sx >= 0 && sy >= 0 && sx + p.w * v.zoom <= W && sy + Math.min(p.h, 160) * v.zoom <= H) return;
    go(p.x + p.w / 2, p.y + p.h / 2, v.zoom, 300);
  }, [at, W, H, getViewport, go]);

  const toggle = useCallback((id: string) => setOpen((o) => { const n = new Set(o); if (!n.delete(id)) n.add(id); return n; }), []);
  const lensTo = useCallback((id: string) => setLens(lens === id ? null : id), [lens, setLens]);
  const onRow = useCallback((t: string, c: string | null) => setHoverRow(c ? { t, c } : null), []);
  // with modules on, switching them off re-frames; else the camera has to be moved here
  const reset = () => { setOpen(NONE); setLens(null); if (on.size) setOn(new Set()); else firstView(MOVE_MS); };

  const onKey = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement;
    if (el.closest("input, select, textarea")) return;
    if (e.key === "+" || e.key === "=") { e.preventDefault(); zoomIn({ duration: dur(200) }); }
    else if (e.key === "-" || e.key === "_") { e.preventDefault(); zoomOut({ duration: dur(200) }); }
    else if (e.key === "0") { e.preventDefault(); fit(); }
    else if (e.key === "Escape" && lens) { e.preventDefault(); setLens(null); }
    else if (e.key === "f" || e.key === "F") {
      const id = el.closest<HTMLElement>(".sx-table")?.dataset.table;
      if (id && byId.get(id)?.layer === "fact") { e.preventDefault(); setLens(id); }
    }
  };

  const facts = boxes.filter((b) => b.layer === "fact");
  // reading order for Tab: top to bottom, then left to right
  const ordered = [...boxes].sort((a, b) => Math.round(at.get(a.id)!.y / 40) - Math.round(at.get(b.id)!.y / 40) || at.get(a.id)!.x - at.get(b.id)!.x);

  // the toolbar and the canvas fit under the site header, between 420 and 860 px
  const bar = useRef<HTMLDivElement>(null);
  const [canvasH, setCanvasH] = useState(560);
  useLayoutEffect(() => {
    const f = () => setCanvasH(Math.round(Math.max(420, Math.min(860, window.innerHeight - 56 - (bar.current?.offsetHeight ?? 110) - 24))));
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  // focusing a table off screen makes the browser scroll the clipped canvas itself; the camera pans instead
  const canvas = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const f = (e: Event) => { const t = e.target as HTMLElement; if (t.scrollTop || t.scrollLeft) { t.scrollTop = 0; t.scrollLeft = 0; } };
    el.addEventListener("scroll", f, true);
    return () => el.removeEventListener("scroll", f, true);
  }, []);

  return (
    <div onKeyDown={onKey}>
      <div className="sx-bar" ref={bar}>
        <ModuleSwitches modules={model.modules} on={on} setOn={setOn} />
        <div className="sx-r2">
          <ViewSwitch view={view} setView={setView} />
          {view === "diagram" && (
            <>
              <LensMenu facts={facts} lens={related ? lens : null} setLens={setLens} />
              {model.snowflake && <DimSwitch mode={mode} setMode={setMode} />}
              <span className="sx-view">
                <button type="button" className="sx-btn sx-icon" aria-label="Zoom out" onClick={() => zoomOut({ duration: dur(200) })}>{"−"}</button>
                <button type="button" className="sx-btn sx-icon" aria-label="Zoom in" onClick={() => zoomIn({ duration: dur(200) })}>+</button>
                <button type="button" className="sx-btn" onClick={() => fit()}>Fit</button>
                <button type="button" className="sx-btn" onClick={reset}>Reset</button>
              </span>
            </>
          )}
        </div>
      </div>
      {view === "matrix" && <Matrix model={model} on={on} maxHeight={canvasH} onOpen={(f) => { setLens(f); setView("diagram"); }} />}
      {/* the canvas stays mounted (camera, open tables) while the matrix is shown */}
      <div className="sx-canvas" ref={canvas} style={{ height: canvasH, display: view === "matrix" ? "none" : undefined }} role="group" aria-label="Schema diagram. Plus and minus zoom, 0 fits.">
        {zoom < 0.5
          ? (
            <p className="sx-note sx-note-matrix" role="status">
              <span>Too many tables to read at this zoom.</span>
              <button type="button" onClick={() => setView("matrix")}>Open the bus matrix</button>
            </p>
          )
          : zoom * 12 < 10.99 && <p className="sx-note" role="status">Zoom in to read</p>}
        <ReactFlow
          nodes={[]} edges={[]} minZoom={0.1} maxZoom={1.6} defaultViewport={{ x: 0, y: 0, zoom: READ_Z }}
          zoomOnScroll={false} preventScrolling={false} panOnScroll={false} zoomOnDoubleClick={false} zoomOnPinch
          nodesDraggable={false} nodesConnectable={false} nodesFocusable={false} edgesFocusable={false} elementsSelectable={false}
          attributionPosition="bottom-right"
        >
          <ViewportPortal>
            <svg className="sx-edges" width="1" height="1" aria-hidden="true">
              {routes.map((r) => {
                const l = linkById.get(r.id)!, lit = hot(r.id);
                return (
                  <g key={r.id} className="sx-edge" data-hot={lit || undefined} style={{ opacity: related && l.source !== lens ? 0.25 : 1 }}>
                    <path className="sx-line" d={r.d} data-edge={r.id} data-cols={l.cols.join(",")} />
                    <path className="sx-mark" d={marks(r)} />
                    <path className="sx-hit" d={r.d} onMouseEnter={(e) => { const q = screenToFlowPosition({ x: e.clientX, y: e.clientY }); setTip({ id: r.id, x: q.x, y: q.y }); }} onMouseLeave={() => setTip(null)} />
                  </g>
                );
              })}
            </svg>
            {pills.map((p) => (
              <button
                key={p.id} type="button" className="sx-pill nopan" style={{ left: p.x, top: p.y, width: p.w, height: p.h }}
                aria-label={`${linkById.get(p.id)!.cols.join(", ")}: ${p.n} keys from ${p.id.split(">")[0]} to ${p.id.split(">")[1]}`}
                onMouseEnter={() => setTip({ id: p.id, x: p.x + p.w / 2, y: p.y + p.h })} onMouseLeave={() => setTip(null)}
                onFocus={() => setTip({ id: p.id, x: p.x + p.w / 2, y: p.y + p.h })} onBlur={() => setTip(null)}
              >{p.n} keys</button>
            ))}
            {tip && linkById.get(tip.id) && (() => {
              const l = linkById.get(tip.id)!;
              return (
                <div className="sx-tip" role="tooltip" style={{ left: tip.x, top: tip.y + 8 }}>
                  <strong>{byId.get(l.source)!.label} to {byId.get(l.target)!.label}</strong>
                  <span>{l.cols.length > 1 ? `${l.cols.length} keys, one line:` : "Key:"}</span>
                  {l.cols.map((c) => <code key={c}>{c}</code>)}
                  <span>each points at {l.target}.{l.tCol}</span>
                </div>
              );
            })()}
            {ordered.map((b) => {
              const p = at.get(b.id)!;
              return (
                <TableBox
                  key={b.id} box={b} moduleName={model.modules.find((m) => m.id === b.module)?.name} x={p.x} y={p.y} w={p.w} h={p.h} open={open.has(b.id)} lensOn={lens === b.id}
                  opacity={related && !related.has(b.id) ? 0.25 : 1} hotRows={hotRows.get(b.id)}
                  onOpen={onDetail} onToggle={toggle} onLens={lensTo} onRow={onRow} onFocusBox={reveal}
                />
              );
            })}
          </ViewportPortal>
        </ReactFlow>
      </div>
    </div>
  );
}

function Phone({ model, boxes, links, mode, setMode, on, setOn, view, setView, onDetail, pick, setPick }: Shared & { pick: string | null; setPick(id: string | null): void }) {
  const lensId = useId();
  const keep = pick ? new Set([pick, ...links.filter((l) => l.source === pick).map((l) => l.target)]) : null;
  const shown = boxes.filter((b) => !keep || keep.has(b.id));
  // a switched-on module's group lands below the fold of a long list
  const list = useRef<HTMLDivElement>(null);
  const wasOn = useRef(on);
  useEffect(() => {
    const added = model.modules.find((m) => on.has(m.id) && !wasOn.current.has(m.id));
    wasOn.current = on;
    if (added) list.current?.querySelector(`[data-module="${added.id}"]`)?.scrollIntoView?.({ block: "nearest", behavior: still() ? "auto" : "smooth" });
  }, [on, model.modules]);
  const groups = [
    { title: "Facts", items: shown.filter((b) => !b.module && b.layer === "fact") },
    { title: "Dimensions", items: shown.filter((b) => !b.module && b.layer === "dim") },
    ...model.modules.map((m) => ({ id: m.id, title: m.name, items: shown.filter((b) => b.module === m.id) })),
  ];
  return (
    <>
      <div className="sx-bar">
        <ModuleSwitches modules={model.modules} on={on} setOn={setOn} />
        <div className="sx-row-ctl"><ViewSwitch view={view} setView={setView} first="Tables" /></div>
        {view === "diagram" && (
          <>
            <div className="sx-row-ctl">
              <label className="sx-lbl" htmlFor={lensId}>Focus</label>
              <select id={lensId} className="sx-lens-select" value={pick ?? ""} onChange={(e) => setPick(e.target.value || null)}>
                <option value="">All tables</option>
                {boxes.filter((b) => b.layer === "fact").map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
              </select>
            </div>
            {model.snowflake && <DimSwitch mode={mode} setMode={setMode} />}
          </>
        )}
      </div>
      {view === "matrix"
        ? <Matrix model={model} on={on} onOpen={(f) => { setPick(f); setView("diagram"); }} />
        : <div ref={list}><SchemaList groups={groups} onOpen={onDetail} /></div>}
    </>
  );
}

export function SchemaExplorer({ model }: { model: SchemaModel }) {
  const narrow = useNarrow();
  const [mode, setMode] = useState<Mode>("flat");
  const [on, setOn] = useState<ReadonlySet<string>>(NONE);
  const [lens, setLens] = useState<string | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const [view, setView] = useState<View>("diagram");
  const tables = useMemo(() => tablesOf(model, mode, on), [model, mode, on]);
  const boxes = useMemo(() => schemaBoxes(tables, model.mainFact), [tables, model.mainFact]);
  const links = useMemo(() => schemaLinks(boxes), [boxes]);
  const table = tables.find((t) => t.name === detail);
  const shared: Shared = { model, boxes, links, mode, setMode, on, setOn, view, setView, onDetail: setDetail };
  return (
    <section className="sx" aria-label={model.name}>
      {narrow === null ? <div className="sx-wait" />
        : narrow
          ? <Phone {...shared} pick={lens} setPick={setLens} />
          : <ReactFlowProvider><Canvas {...shared} lens={lens} setLens={setLens} /></ReactFlowProvider>}
      {table && (
        <TableSheet
          table={table} onClose={() => setDetail(null)}
          actions={!narrow && boxes.find((b) => b.id === table.name)?.layer === "fact"
            ? <button type="button" className="sx-btn sx-act" onClick={() => { setLens(table.name); setView("diagram"); setDetail(null); }}>Focus this fact</button>
            : undefined}
        />
      )}
    </section>
  );
}

// Pieces of the explorer, ported from the atlas (components/diagrams/schema/parts.tsx): the table box, module chips,
// the focus menu, the view and dimensions switches and the phone list. Class names keep the sx- prefix.
import { memo, useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { SBox } from "./boxes";
import type { Mode, SchemaModel } from "./model";
import { ModIcon, modStyle } from "./module-mark";

const KEY_TITLE: Record<string, string> = { PK: "Primary key", FK: "Foreign key", NK: "Natural key", DD: "Degenerate dimension", SK: "Surrogate key" };

type BoxProps = {
  box: SBox; moduleName?: string; x: number; y: number; w: number; h: number; open: boolean; opacity: number; hotRows?: Set<string>; lensOn: boolean;
  onOpen(id: string): void; onToggle(id: string): void; onLens(id: string): void;
  onRow(id: string, col: string | null): void; onFocusBox(id: string): void;
};

export const TableBox = memo(function TableBox(p: BoxProps) {
  const { box: b, open } = p;
  const rows = open ? b.rows.slice(0, b.openRows) : b.rows.slice(0, b.shown);
  const capped = open && b.openRows < b.rows.length;
  const fact = b.layer === "fact";
  const key = (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); p.onOpen(b.id); }
  };
  return (
    <div
      className="sx-table nopan" style={{ left: p.x, top: p.y, width: p.w, height: p.h, opacity: p.opacity, ...modStyle(b.module) }} data-module={b.module}
      data-table={b.id} data-layer={b.layer} tabIndex={0} role="group"
      aria-label={`${b.label}, ${b.id}, ${b.kind}, ${b.rows.length} columns${p.moduleName ? `, ${p.moduleName} module` : ""}. Enter opens the table${fact ? ", F focuses on it" : ""}.`}
      onClick={() => p.onOpen(b.id)} onKeyDown={key} onFocus={(e) => { if (e.target === e.currentTarget) p.onFocusBox(b.id); }}
    >
      <div className="sx-head">
        <div className="sx-l1">{b.module && <ModIcon id={b.module} label={`${p.moduleName} module`} />}<span className="sx-name" title={b.label}>{b.label}</span><span className="sx-count">{b.rows.length} cols</span></div>
        <div className="sx-l2">
          <span className="sx-tech" title={b.id}>{b.id}</span>
          <span className="sx-kind" title={b.kind}>{b.kind}</span>
          {fact && (
            <button
              type="button" className="sx-focus" aria-pressed={p.lensOn} aria-label={`Focus on ${b.label}`} title={p.lensOn ? "Clear the focus" : "Focus on this fact"}
              onClick={(e) => { e.stopPropagation(); p.onLens(b.id); }}
            >
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="5" fill="none" stroke="currentColor" strokeWidth="1.5" /><circle cx="8" cy="8" r="1.8" fill="currentColor" /></svg>
            </button>
          )}
        </div>
      </div>
      <div className="sx-body">
        {rows.map((r) => (
          <div
            key={r.name} className="sx-col" data-col={r.name} data-key={r.key ?? ""} data-hot={p.hotRows?.has(r.name) || undefined}
            title={`${r.name} ${r.type}${r.to ? `, points at ${r.to}` : ""}`}
            onMouseEnter={() => p.onRow(b.id, r.name)} onMouseLeave={() => p.onRow(b.id, null)}
          >
            <span className="sx-cn">{r.name}</span>
            {r.key && <span className="sx-badge" data-k={r.key} title={KEY_TITLE[r.key]}>{r.key}</span>}
          </div>
        ))}
        {b.more > 0 && (
          <button type="button" className="sx-more" aria-expanded={open} onClick={(e) => { e.stopPropagation(); p.onToggle(b.id); }}>
            {open ? "Show fewer" : `+ ${b.more} more`}
          </button>
        )}
        {capped && (
          <button type="button" className="sx-more sx-all-cols" onClick={(e) => { e.stopPropagation(); p.onOpen(b.id); }}>
            Open all {b.rows.length} columns
          </button>
        )}
      </div>
    </div>
  );
});

export function ModuleSwitches({ modules, on, setOn }: { modules: SchemaModel["modules"]; on: ReadonlySet<string>; setOn(next: Set<string>): void }) {
  if (!modules.length) return null;
  const allOn = on.size === modules.length;
  const toggle = (id: string) => { const next = new Set(on); if (!next.delete(id)) next.add(id); setOn(next); };
  return (
    <div className="sx-row-ctl" role="group" aria-label="Modules">
      <span className="sx-lbl">Modules</span>
      <div className="sx-chips">
        {modules.map((m) => (
          <button key={m.id} type="button" role="switch" aria-checked={on.has(m.id)} className="sx-mod" style={modStyle(m.id)} title={`${m.name}: ${m.blurb}`} onClick={() => toggle(m.id)}>
            <ModIcon id={m.id} />{m.name}
          </button>
        ))}
      </div>
      <button type="button" className="sx-all" onClick={() => setOn(new Set(allOn ? [] : modules.map((m) => m.id)))}>{allOn ? "All off" : "All on"}</button>
    </div>
  );
}

export type LensFact = { id: string; label: string };

/** The focus lens as a compact menu button ("Focus: None"). Arrow keys move, Escape closes and returns focus to the button. */
export function LensMenu({ facts, lens, setLens }: { facts: LensFact[]; lens: string | null; setLens(id: string | null): void }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null), btn = useRef<HTMLButtonElement>(null);
  const cur = facts.find((f) => f.id === lens);
  const items = () => [...(wrap.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])];
  useEffect(() => {
    if (!open) return;
    (items().find((e) => e.getAttribute("aria-checked") === "true") ?? items()[0])?.focus();
    const out = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", out);
    return () => document.removeEventListener("mousedown", out);
  }, [open]);
  const close = () => { setOpen(false); btn.current?.focus(); };
  const pick = (id: string | null) => { setLens(id); close(); };
  const key = (e: KeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key === "Tab") { setOpen(false); return; }
    const all = items(), i = all.indexOf(document.activeElement as HTMLElement);
    const to = e.key === "ArrowDown" ? (i + 1) % all.length : e.key === "ArrowUp" ? (i - 1 + all.length) % all.length : e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : -1;
    if (to >= 0) { e.preventDefault(); e.stopPropagation(); all[to]?.focus(); }
  };
  return (
    <div className="sx-lenswrap" ref={wrap}>
      <button ref={btn} type="button" className="sx-btn sx-lensbtn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        Focus: {cur?.label ?? "None"}
        <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
      </button>
      {open && (
        <div className="sx-lens" role="menu" aria-label="Focus on a fact" onKeyDown={key}>
          <button type="button" role="menuitemradio" aria-checked={!lens} onClick={() => pick(null)}>None</button>
          {facts.map((f) => (
            <button key={f.id} type="button" role="menuitemradio" aria-checked={lens === f.id} title={f.id} onClick={() => pick(f.id)}>
              <span className="sx-ll">{f.label}</span><span className="sx-lt">{f.id}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export type View = "diagram" | "matrix";

/** "Diagram | Bus matrix": the same tables as a drawing or as Kimball's bus matrix (phones: the grouped list or the matrix). */
export function ViewSwitch({ view, setView, first = "Diagram" }: { view: View; setView(v: View): void; first?: string }) {
  return (
    <div className="sx-seg" role="group" aria-label="View">
      <button type="button" aria-pressed={view === "diagram"} onClick={() => setView("diagram")}>{first}</button>
      <button type="button" aria-pressed={view === "matrix"} onClick={() => setView("matrix")}>Bus matrix</button>
    </div>
  );
}

export function DimSwitch({ mode, setMode }: { mode: Mode; setMode(m: Mode): void }) {
  return (
    <div className="sx-dims" role="group" aria-label="Dimensions">
      <span className="sx-lbl">Dimensions</span>
      <div className="sx-seg">
        <button type="button" aria-pressed={mode === "flat"} onClick={() => setMode("flat")}>Flat (star)</button>
        <button type="button" aria-pressed={mode === "normalized"} onClick={() => setMode("normalized")}>Normalized (snowflake)</button>
      </div>
    </div>
  );
}

/** Phone view: the tables as a grouped list; a row opens the detail. */
export function SchemaList({ groups, onOpen }: { groups: { id?: string; title: string; items: SBox[] }[]; onOpen(id: string): void }) {
  return (
    <div className="sx-list">
      {groups.filter((g) => g.items.length).map((g) => (
        <section key={g.title} className="sx-group" data-module={g.id}>
          <h4 style={modStyle(g.id)}>{g.id && <ModIcon id={g.id} />}{g.title}</h4>
          {g.items.map((b) => (
            <button key={b.id} type="button" className="sx-row" data-table={b.id} data-layer={b.layer} onClick={() => onOpen(b.id)}>
              <span className="sx-rl"><span className="sx-rname">{b.label}</span><span className="sx-rtech">{b.id}</span></span>
              <span className="sx-rr"><span className="sx-rkind">{b.kind}</span><span className="sx-rcount">{b.rows.length} cols</span></span>
            </button>
          ))}
        </section>
      ))}
    </div>
  );
}

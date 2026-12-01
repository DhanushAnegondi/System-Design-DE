// Table boxes of the explorer, ported from the atlas (components/diagrams/schema/boxes.ts). Pure.
// Sizes: 12 px mono at 7.2 px a character, 14 px names at about 8.4 px, 20 px rows, a two-line header.
import { labelOf, layerOf, type Mode, type SchemaModel, type SchemaTable } from "./model";

export const ROW = 20, HEAD = 54, BODY_PAD = 4, MORE = 24, CH = 7.2, NAME_CH = 8.4, MIN_W = 216, MAX_W = 360;
/** Rows past the keys that a collapsed fact or dimension still shows. */
const EXTRA = 4, EXTRA_DIM = 1;
/** "+N more" opens at most this many rows in the box; the sheet holds the rest. */
const OPEN_CAP = 20;
const KEY_ORDER = ["PK", "FK", "NK", "DD", "SK"];

export type SRow = { name: string; type: string; key: string | null; module?: string; /** Drawn table this row points at. */ to?: string };
export type SBox = {
  id: string; label: string; layer: "fact" | "dim"; kind: string; module?: string; outrigger: boolean;
  /** Primary key first, then foreign keys, then the rest in table order. */
  rows: SRow[];
  shown: number; more: number; openRows: number;
  w: number; h: number; hOpen: number;
};

/** The tables of one view: normalized lays the snowflake's tables over the flat ones; a module's tables and columns show only while it is on. */
export function tablesOf(model: SchemaModel, mode: Mode, on: ReadonlySet<string>): SchemaTable[] {
  const all = new Map(model.tables.map((t) => [t.name, t]));
  if (mode === "normalized") for (const t of model.snowflake ?? []) all.set(t.name, t);
  const off = (module?: string) => !!module && !on.has(module);
  return [...all.values()].filter((t) => !off(t.module)).map((t) => {
    const keep = t.columns.map((c) => !off(c.module));
    // the sample rows lose the same positions, or the values slide under the wrong headers
    return { ...t, columns: t.columns.filter((_, i) => keep[i]), sampleRows: t.sampleRows.map((r) => r.filter((_, i) => keep[i])) };
  });
}

const height = (shown: number, foot: number) => HEAD + BODY_PAD * 2 + 1 + shown * ROW + foot * MORE;

/** `hub` (the main fact) shows its key rows only, so the star round it fits a readable first view. */
export function schemaBoxes(tables: SchemaTable[], hub?: string): SBox[] {
  const drawn = new Set(tables.map((t) => t.name));
  return tables.map((t) => {
    const layer = layerOf(t);
    const rows: SRow[] = t.columns.map((c) => {
      const to = c.references && c.references !== t.name && drawn.has(c.references) ? c.references : undefined;
      return { name: c.name, type: c.type, key: KEY_ORDER.find((k) => c.keys.includes(k)) ?? null, module: c.module, to };
    });
    const rank = (r: SRow) => (r.key === "PK" ? 0 : r.key === "FK" || r.to ? 1 : r.module ? 2 : 3);
    const ordered = [...rows].sort((a, b) => rank(a) - rank(b));
    const pinned = ordered.filter((r) => rank(r) < 2).length;
    const shown = Math.min(ordered.length, pinned + (t.name === hub ? 0 : layer === "dim" ? EXTRA_DIM : EXTRA));
    const more = ordered.length - shown;
    const openRows = Math.min(ordered.length, Math.max(OPEN_CAP, shown));
    const capped = openRows < ordered.length;
    const label = labelOf(t);
    const head = Math.max(
      label.length * NAME_CH + 10 + `${ordered.length} cols`.length * CH + (t.module ? 22 : 0),
      t.name.length * CH + 10 + t.kind.length * 6.8 + (layer === "fact" ? 30 : 0),
    );
    const body = Math.max(0, ...ordered.map((r) => r.name.length * CH + (r.key ? 34 : 0)), more ? 11 * CH : 0);
    return {
      id: t.name, label, layer, kind: t.kind, module: t.module, outrigger: t.kind === "Outrigger",
      rows: ordered, shown, more, openRows,
      w: Math.min(MAX_W, Math.max(MIN_W, Math.ceil((Math.max(head, body) + 26) / 8) * 8)),
      h: height(shown, more > 0 ? 1 : 0),
      hOpen: height(openRows, capped ? 2 : more > 0 ? 1 : 0),
    };
  });
}

/** Centre line of row i, from the top of the box. */
export const rowY = (i: number) => HEAD + BODY_PAD + i * ROW + ROW / 2;

export type SLinkDef = {
  /** `${source}>${target}`: one line per table pair. */
  id: string; source: string; target: string;
  /** Every key of the pair, in row order (two station keys from a ride are one line). */
  cols: string[]; sRow: number; tRow: number; tCol: string;
};

export function schemaLinks(boxes: SBox[]): SLinkDef[] {
  const byId = new Map(boxes.map((b) => [b.id, b]));
  const out = new Map<string, SLinkDef>();
  for (const b of boxes) b.rows.forEach((r, i) => {
    const t = r.to ? byId.get(r.to) : undefined;
    if (!t) return;
    const id = `${b.id}>${t.id}`, have = out.get(id);
    if (have) { have.cols.push(r.name); return; }
    const tRow = Math.max(0, t.rows.findIndex((x) => x.key === "PK"));
    out.set(id, { id, source: b.id, target: t.id, cols: [r.name], sRow: i, tRow, tCol: t.rows[tRow].name });
  });
  return [...out.values()];
}

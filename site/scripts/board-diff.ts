// Compares two board-audit runs (open item 2): the totals side by side, then every board and width that changed.
//   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/board-diff.ts <before.json> <after.json> [out.md]
import { readFileSync, writeFileSync } from "node:fs";

type Audit = { routes: number; threw: string | null; sharedHeads: unknown[]; nearHeads: unknown[]; crossings: unknown[]; strikes: unknown[]; length: number };
type Report = { boards: { slug: string; wide: Audit; narrow: Audit }[]; totals: Record<"wide" | "narrow", Record<string, number>> };

const [beforePath, afterPath, out] = process.argv.slice(2);
const [before, after] = [beforePath, afterPath].map((p) => JSON.parse(readFileSync(p, "utf8")) as Report);
const keys = ["throws", "sharedHeads", "nearHeads", "crossings", "strikes", "length"];
const lines = ["## Totals, before then after", "", "| width | " + keys.join(" | ") + " |", "|---|" + keys.map(() => "---|").join("")];
for (const w of ["wide", "narrow"] as const) {
  lines.push(`| ${w} | ` + keys.map((k) => `${before.totals[w][k]} to ${after.totals[w][k]}`).join(" | ") + " |");
}
const n = (a: Audit) => ({ shared: a.sharedHeads.length, near: a.nearHeads.length, cross: a.crossings.length, strikes: a.strikes.length, threw: a.threw, length: a.length });
const rows: string[] = [];
for (const b of before.boards) {
  const a = after.boards.find((x) => x.slug === b.slug)!;
  for (const w of ["wide", "narrow"] as const) {
    const [x, y] = [n(b[w]), n(a[w])];
    if (JSON.stringify(x) === JSON.stringify(y)) continue;
    rows.push(`| ${b.slug} | ${w} | ${x.shared} to ${y.shared} | ${x.near} to ${y.near} | ${x.cross} to ${y.cross} | ${x.strikes} to ${y.strikes} | ${x.threw ?? "-"} to ${y.threw ?? "-"} | ${x.length} to ${y.length} |`);
  }
}
lines.push("", `## Boards and widths whose routes changed (${rows.length})`, "", "| board | width | shared heads | near heads | crossings | strikes | throw | route length px |", "|---|---|---|---|---|---|---|---|", ...rows, "");
const text = lines.join("\n");
if (out) writeFileSync(out, text);
else console.log(text);

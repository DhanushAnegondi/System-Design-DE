// J2 (DL-J2-2, option D): where could an Airflow node with schedule edges sit on the production board with no crossing and no shared head?
// Run from site/: node scripts/board-airflow-search.mjs [files,old,new,recon]. Prints the cells that pass wide and narrow, or "none".
// brute force: where can an Airflow node with 4 schedule edges sit on the production board with no crossing, no shared head, wide and narrow
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const site = fileURLToPath(new URL("..", import.meta.url)).replaceAll("\\", "/").replace(/\/$/, "");
const req = createRequire(site + "/package.json");
const { createJiti } = req("jiti");
const jiti = createJiti(site + "/package.json", { alias: { "@": site + "/src" }, fsCache: false, moduleCache: false });
await (async () => {
  const { placeTiers } = await jiti.import(site + "/src/components/preview/layout.ts");
  const base = (await jiti.import(site + "/src/content/arch/warehouse-migration-cutover.ts")).default;
  const check = (topic, narrow) => {
    let placed;
    try { placed = placeTiers(topic, narrow); } catch { return "throws"; }
    const lines = placed.edges.map(({ edge, points }) => ({ name: edge.from + ">" + edge.to, points, runs: points.slice(1).map((end, i) => [points[i], end]) }));
    const between = (v, a, b) => v > Math.min(a, b) + 1 && v < Math.max(a, b) - 1;
    const crossed = lines.flatMap((a) => lines.flatMap((b) => a !== b && a.runs.some(([p, q]) => Math.abs(p[0] - q[0]) < 0.01 && b.runs.some(([r, s]) => Math.abs(r[1] - s[1]) < 0.01 && between(p[0], r[0], s[0]) && between(r[1], p[1], q[1]))) ? [a.name + " x " + b.name] : []));
    const ends = lines.map((l) => l.points.at(-1).join(",") + " " + l.name);
    const at = ends.map((e) => e.split(" ")[0]);
    const shared = ends.filter((_, i) => at.indexOf(at[i]) !== i);
    if (placed.width > (narrow ? 341 : 972)) return "wide";
    return crossed.length || shared.length ? "bad " + crossed.join(";") + " " + shared.join(";") : "ok";
  };
  const edgesAir = (targets) => targets.map((to) => ({ from: "airflow", to, kind: "schedule" }));
  const targets = (process.argv[2] || "files,old,new,recon").split(",");
  const results = [];
  for (let c = 0; c < 6; c++) for (let r = 0; r < 4; r++) {
    if (base.nodes.some((n) => n.at[0] === c && n.at[1] === r)) continue;
    for (let idx = 0; idx <= base.tiers.length; idx++) for (const first of [false, true]) {
      const air = { id: "airflow", icon: "airflow", name: "Airflow", role: "starts the nightly jobs", job: "x", at: [c, r], cards: [] };
      const tiers = [...base.tiers]; tiers.splice(idx, 0, { nodes: ["airflow"] });
      const ae = edgesAir(targets);
      const topic = { ...base, tiers, nodes: [...base.nodes, air], edges: first ? [...ae, ...base.edges] : [...base.edges, ...ae] };
      const w = check(topic, false), n = check(topic, true);
      if (w === "ok" && n === "ok") results.push(`OK at [${c},${r}] tier idx ${idx} first=${first}`);
    }
  }
  console.log(results.length ? results.join("\n") : "none");
})();

// F2 page parts against values worked out by hand from content/claims/f2.md (claims 8, 11, 17, 18 and the practice set).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import { placeTiers } from "@/components/preview/layout";
import parts from "@/components/stages/medallion-lakehouse";
import { Actions, Choices, Failures, FollowUps, Gates, Layers, Sizes } from "@/components/stages/medallion-lakehouse/data";
import { BRONZE, checkDay, held, permille, rawMegabytes, usd } from "@/components/stages/medallion-lakehouse/rules";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "medallion-lakehouse";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const body = () => document.body.textContent!;
const mdx = () => readFileSync(join(process.cwd(), `src/content/concepts/${SLUG}.mdx`), "utf-8");
const asked = () => [...document.querySelectorAll("[data-reveal] details")].map((d) => ({ question: d.querySelector("summary span")!.textContent!, answer: d.textContent! }));
const cells = () => [...document.querySelectorAll("tbody tr")].map((tr) => [...tr.children].map((c) => c.textContent));

describe("Medallion lakehouse", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  // Claims 11 and 18, by hand: 7 bronze rows = 5 valid + 1 quarantined (r6, fare below 0) + 1 duplicate (r2 in two files);
  // 3.50 + 4.00 + 2.50 + 5.00 + 4.25 = 19.25.
  it("checks the 8 March rows and the share gate", () => {
    expect(BRONZE).toHaveLength(7);
    const day = checkDay(BRONZE);
    expect(day.valid.map((r) => r.id)).toEqual(["r1", "r2", "r3", "r4", "r5"]);
    expect(day.quarantined.map((q) => [q.row.id, q.reason])).toEqual([["r6", "fare below 0"]]);
    expect(day.duplicates).toBe(1);
    expect(day.valid.length + day.quarantined.length + day.duplicates).toBe(BRONZE.length);
    expect(usd(day.valid.reduce((sum, r) => sum + r.cents, 0))).toBe("19.25");
    // r4 is in the second file, and r2 was read from both files.
    expect(day.valid.find((r) => r.id === "r4")!.file).toBe("part-0002.json");
    expect(BRONZE.filter((r) => r.id === "r2").map((r) => r.file)).toEqual(["part-0001.json", "part-0002.json"]);
    // The copy from the first file path in sort order is kept, whatever order the rows arrive in.
    expect(checkDay([...BRONZE].reverse()).valid.find((r) => r.id === "r2")!.file).toBe("part-0001.json");
    // Two contents for one ride id at one input version are both quarantined (protocol, "One row per ride id").
    const clash = checkDay([...BRONZE, { id: "r3", cents: 300, file: "part-0002.json" }]);
    expect(clash.quarantined.filter((q) => q.row.id === "r3").map((q) => q.reason)).toEqual(["conflicting copies", "conflicting copies"]);
    expect(clash.valid.map((r) => r.id)).not.toContain("r3");
    // Practice 2: 9,000 of 300,000 is 3%, over the 2% limit; 6,000 is exactly the limit and is not over it.
    expect([held(9_000, 300_000, 2), held(6_000, 300_000, 2), held(1_500, 300_000, 2)]).toEqual([true, false, false]);
    // The 7-row sample: one row in 7 is 14%, which passes the sample's 20% limit and would be held at 2%.
    expect([held(1, 7, 20), held(1, 7, 2)]).toEqual([false, true]);
  });

  // Claim 17: 300,000 x 400 bytes = 120 MB, x 365 = 43,800 MB; 0.5% and 2% of 300,000.
  it("works out the sizes", () => {
    expect([rawMegabytes(300_000, 400), rawMegabytes(300_000, 400) * 365]).toEqual([120, 43_800]);
    expect([permille(300_000, 5), permille(300_000, 20)]).toEqual([1_500, 6_000]);
  });

  it("walks one record through bronze, silver, gold and back along its trace", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="f2" trace={trace}>
        <StepControls playerId="f2" />
        {stage}
      </PlayerProvider>,
    );
    const keys = ["raw", "bronze", "silver", "gate", "gold", "trace"];
    const read = () => keys.map((k) => container.querySelector(`[data-value=${k}]`)!.textContent).join(" | ");
    const accented = () => [...container.querySelectorAll("[data-box]")].filter((e) => e.className.includes("border-accent")).map((e) => e.getAttribute("data-box"));
    expect(read()).toBe("none yet | nothing for 8 March | nothing for 8 March | no record | 8 March: not loaded | not started");
    expect(accented()).toEqual([]);
    const settled = "r4 is in part-0002.json: raw record 5.00. Quarantine view: r6, fare below 0. 7 = 5 + 1 + 1";
    const expected = [
      ["part-0001.json 3 rows, part-0002.json 4 rows, file list marked complete | nothing for 8 March | nothing for 8 March | no record | 8 March: not loaded | not started", ["raw"]],
      ["part-0001.json 3 rows, part-0002.json 4 rows, file list marked complete | 7 rows as they arrived, each with its file path (version 12) | nothing for 8 March | no record | 8 March: not loaded | not started", ["bronze"]],
      ["part-0001.json 3 rows, part-0002.json 4 rows, file list marked complete | 7 rows as they arrived, each with its file path (version 12) | version 8: 5 valid, 1 quarantined (r6, fare below 0), 1 duplicate merged | no record | 8 March: not loaded | not started", ["silver"]],
      ["part-0001.json 3 rows, part-0002.json 4 rows, file list marked complete | 7 rows as they arrived, each with its file path (version 12) | version 8: 5 valid, 1 quarantined (r6, fare below 0), 1 duplicate merged | 8 March, silver version 8: passed, 1 of 7 quarantined (14%), limit 20% for this sample | 8 March: not loaded | not started", ["gate"]],
      ["part-0001.json 3 rows, part-0002.json 4 rows, file list marked complete | 7 rows as they arrived, each with its file path (version 12) | version 8: 5 valid, 1 quarantined (r6, fare below 0), 1 duplicate merged | 8 March, silver version 8: passed, 1 of 7 quarantined (14%), limit 20% for this sample | building from silver version 8: 5 rides, 19.25, counts agree | not started", ["gold"]],
      ["part-0001.json 3 rows, part-0002.json 4 rows, file list marked complete | 7 rows as they arrived, each with its file path (version 12) | version 8: 5 valid, 1 quarantined (r6, fare below 0), 1 duplicate merged | 8 March, silver version 8: passed, 1 of 7 quarantined (14%), limit 20% for this sample | 5 rides, 19.25, final: silver version 8, input version 1, rule version 1 | not started", ["gold"]],
      ["part-0001.json 3 rows, part-0002.json 4 rows, file list marked complete | 7 rows as they arrived, each with its file path (version 12) | version 8: 5 valid, 1 quarantined (r6, fare below 0), 1 duplicate merged | 8 March, silver version 8: passed, 1 of 7 quarantined (14%), limit 20% for this sample | 5 rides, 19.25, final: silver version 8, input version 1, rule version 1 | gold's 8 March row names silver version 8, input version 1, rule version 1", ["trace"]],
      ["part-0001.json 3 rows, part-0002.json 4 rows, file list marked complete | 7 rows as they arrived, each with its file path (version 12) | version 8: 5 valid, 1 quarantined (r6, fare below 0), 1 duplicate merged | 8 March, silver version 8: passed, 1 of 7 quarantined (14%), limit 20% for this sample | 5 rides, 19.25, final: silver version 8, input version 1, rule version 1 | silver at those versions: r1 to r5, each with its file path", ["trace"]],
      ["part-0001.json 3 rows, part-0002.json 4 rows, file list marked complete | 7 rows as they arrived, each with its file path (version 12) | version 8: 5 valid, 1 quarantined (r6, fare below 0), 1 duplicate merged | 8 March, silver version 8: passed, 1 of 7 quarantined (14%), limit 20% for this sample | 5 rides, 19.25, final: silver version 8, input version 1, rule version 1 | " + settled, ["trace"]],
    ] as const;
    for (const [want, changed] of expected) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect(read()).toBe(want);
      // SA-5: only what changed at this step carries the accent border.
      expect(accented(), want).toEqual(changed);
    }
    expect(trace.steps).toHaveLength(9);
    expect(trace.steps.map((s) => s.phase)).toEqual(["load", "load", "check", "check", "publish", "publish", "trace", "trace", "trace"]);
    expect(body()).toMatch(/simulated/);
    // The peak step says what it proves (the gold row keeps its way back); the last step is the settled one.
    expect(trace.steps[5].caption).toMatch(/^The gold row stores the silver version/);
    expect(trace.steps.at(-1)!.caption).toMatch(/part-0002/);
    // MI-3: a caption is at most 90 characters, so it fits 3 lines on a phone.
    for (const step of trace.steps) expect(step.caption.length, step.caption).toBeLessThanOrEqual(90);
    // PA-2: no countdown words in a caption.
    expect(trace.steps.map((s) => s.caption).join(" ")).not.toMatch(/time (left|remaining)|countdown/i);
  });

  it("shows the layers, the actions, the gates, the sizes, six failures and four follow-ups", () => {
    render(<Layers />);
    expect(cells().map((c) => c[0])).toEqual(["Bronze, raw", "Silver, validated", "Gold, curated"]);
    cleanup();
    render(<Actions />);
    expect(cells().map((c) => c[0])).toEqual(["warn (the default)", "drop", "fail"]);
    expect(cells()[2].join(" ")).toContain("rolled back");
    expect(cells()[2].join(" ")).toContain("no metrics");
    cleanup();
    render(<Gates />);
    expect(cells().map((c) => c[0])).toEqual(["Raw files to bronze", "Bronze to silver", "Silver to gold"]);
    expect(cells()[1].join(" ")).toContain("2%");
    expect(cells()[2].join(" ")).toContain("keeps its previous version");
    cleanup();
    render(<Choices />);
    expect(cells()).toHaveLength(4);
    cleanup();
    render(<Sizes />);
    expect(cells().map((c) => c.at(-1))).toEqual(["120 MB", "43.8 GB", "1,500 rows", "6,000 rows", "300,000 rows"]);
    for (const words of ["Estimated, assuming", "300,000 rides", "400 bytes", "Bronze adds its own copy"]) expect(body(), words).toContain(words);
    cleanup();
    render(<Failures />);
    expect(asked()).toHaveLength(6);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/You notice: .+Repair: .+/);
    const [tight, drop, grows, gold, late, gone] = asked().map((f) => f.answer);
    expect(tight).toContain("loose");
    expect(drop).toContain("opposite");
    expect(drop).toContain("same merge of copies");
    expect(grows).toContain("0.5%");
    expect(gold).toContain("before the gold commit");
    expect(late).toContain("new path");
    expect(gone).toContain("If Delta marks rows with deletion vectors, purge the files before vacuuming");
    cleanup();
    render(<FollowUps />);
    expect(asked()).toHaveLength(4);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/Strong: .+Weak: .+/);
    expect(body()).toContain("validation table does not stop downstream tables");
    expect(body()).toContain("provenance columns");
  });

  it("keeps the sheet's conditions and settings on the page", () => {
    render(<><Layers /><Actions /><Gates /><Choices /><Sizes /><Failures /><FollowUps /></>);
    const text = mdx() + body();
    for (const words of [
      "denote the quality of data",
      "raw, validated and curated",
      "recommended practice",
      "reprocessing and auditing",
      "string, VARIANT or binary",
      "is_quarantined",
      "REPLACE WHERE",
      "_metadata",
      "file_path",
      "source_metadata",
      "insert-only",
      "concurrent modification exception",
      "gate record",
      "validation table",
      "FAIL",
      "provisional",
      "not loaded",
      "conflicting copies",
      "input version",
      "rule version",
      "Unity Catalog",
      "vacuum",
      "7 days",
      "30 days",
      "one commit",
      "quarantine",
      "hold",
      "a failing row",
      "never lost",
      "2%",
    ]) expect(text.toLowerCase(), words).toContain(words.toLowerCase());
    // Terms used on the page are defined in its word list.
    for (const words of ["**bronze**", "**silver**", "**gold**", "**gate**", "**quarantine**", "**hold**", "**provenance**", "**trace**"]) expect(mdx().toLowerCase(), words).toContain(words);
    // No command, query or code block on this page (sheet); no filler, path or provenance wording.
    expect(mdx()).not.toMatch(/```|<CodeCard|scripts\/|\.py\b|as you saw|the run above|\breal\b|\bquiet(ly)?\b|the docs|its docs|docs say/i);
    expect(mdx()).not.toMatch(/SELECT .* FROM /);
    expect(mdx().match(/^## /gm)!.length).toBeLessThanOrEqual(7);
    // SP-4: the first paragraph under every h2 is one sentence.
    const openings = [...mdx().matchAll(/^## .+\r?\n\r?\n(.+)$/gm)].map((m) => m[1]);
    expect(openings).toHaveLength(mdx().match(/^## /gm)!.length);
    for (const opening of openings) expect([...new Intl.Segmenter("en", { granularity: "sentence" }).segment(opening)], opening).toHaveLength(1);
    // W1: the first sentence names no tool. PA-2: no countdown words.
    expect(openings[0]).not.toMatch(/Databricks|Delta|Fabric|Unity|Lakeflow|S3/);
    expect(text).not.toMatch(/time (left|remaining)/i);
    // An attribute is not parsed as markdown, so a backtick there would be shown as typed.
    expect(mdx()).not.toMatch(/(question|label)="[^"]*`/);
    // A carriage return or a stray word would show on the page.
    expect(mdx()).not.toMatch(/\r(?!\n)/);
    // Provisional means one thing: the source has not marked the day's file list complete.
    expect(mdx()).toContain("has not marked the day's file list complete");
    // The 7-row sample uses its own limit; the page says why.
    expect(mdx()).toContain("20%");
    // A corrected copy that loses to a higher input version is in no other count: the identity names it everywhere (mdx and gate table).
    expect(text.match(/plus duplicates/g)).toHaveLength(3);
    expect(text.match(/plus duplicates plus replaced copies/g)).toHaveLength(3);
    expect(mdx()).toContain("the losing copy counts as replaced");
    expect(mdx()).toContain("the copy from the first file path in sort order is kept");
  });

  it("gives five self-contained practice questions with the sheet's answers", () => {
    const practice = mdx().split('data-section="practice"')[1];
    expect(practice.match(/<Reveal question=/g)).toHaveLength(5);
    for (const words of ["15 minutes", "r6", "-1.00", "19.25", "9,000", "300,000", "3%", "6,000", "12", "opposite", "r4", "part-0002", "new path", "higher input version", "7 = 5 + 1 + 1", "8 bronze rows = 5 valid + 1 quarantined + 1 duplicate + 1 replaced", "under the 20% limit"]) {
      expect(practice, words).toContain(words);
    }
    expect(practice).not.toMatch(/in the walk|as shown|as above|the run above/i);
  });

  it("links to neighbouring pages instead of repeating them", () => {
    for (const slug of [
      "data-platform-layers",
      "transformation-layers",
      "models-per-layer",
      "pipeline-tests-write-audit-publish",
      "quality-dimension-checks",
      "freshness-volume-anomaly-checks",
      "data-contracts",
      "pipeline-observability-lineage",
      "late-data-into-closed-partitions",
      "governance-access-retention",
      "orchestration-at-platform-scale",
      "star-snowflake-obt-vault",
    ]) {
      expect(mdx(), slug).toContain(`](/concepts/${slug}/)`);
      expect(pages.map((p) => p.slug), slug).toContain(slug);
    }
    expect(mdx()).not.toContain("/questions/");
  });

  it("draws the production board with each writer", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    for (const words of ["Bronze", "Silver", "Gold"]) expect(panel(), words).toContain(words);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    const { nodes, edges } = arch[SLUG];
    expect(nodes).toHaveLength(10);
    for (const node of nodes) expect(screen.getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    for (const node of nodes) expect(node.job.length, node.name).toBeLessThanOrEqual(190);
    // Each table has one writer, and the node text names the same one as the arrow.
    const job = (id: string) => nodes.find((n) => n.id === id)!.job;
    expect(job("ingest")).toContain("only writer of bronze");
    expect(job("silver")).toContain("only writer of rides_checked");
    expect(job("gold")).toContain("only writer of daily_revenue");
    expect(job("gate")).toContain("orchestrator");
    expect(job("gold")).toContain("passed");
    // Each arrow starts at its writer, or at the store a job reads.
    expect(edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual(
      ["api>raw", "raw>ingest", "ingest>bronze", "bronze>silver", "silver>checked", "checked>gate", "gate>gold", "checked>gold", "gold>daily", "daily>dash"].sort(),
    );
    for (const e of edges.filter((x) => ["raw>ingest", "bronze>silver", "checked>gate", "checked>gold", "daily>dash"].includes(`${x.from}>${x.to}`))) expect(e.label, `${e.from}>${e.to}`).toBe("reads");
    expect(arch[SLUG].scale).toContain("file path");
  });

  it.each([false, true])("crosses no wire and merges no two arrowheads, narrow=%s", (narrow) => {
    const placed = placeTiers(arch[SLUG], narrow).edges;
    const lines = placed.map(({ edge, points }) => ({ name: `${edge.from}>${edge.to}`, runs: points.slice(1).map((end, i) => [points[i], end] as const) }));
    expect(lines.length).toBeGreaterThan(0);
    // An upright run and a level run cross when each passes strictly inside the other's span.
    const between = (v: number, a: number, b: number) => v > Math.min(a, b) + 1 && v < Math.max(a, b) - 1;
    const crossed = lines.flatMap((a) =>
      lines.flatMap((b) =>
        a !== b && a.runs.some(([p, q]) => Math.abs(p[0] - q[0]) < 0.01 && b.runs.some(([r, s]) => Math.abs(r[1] - s[1]) < 0.01 && between(p[0], r[0], s[0]) && between(r[1], p[1], q[1])))
          ? [`${a.name} x ${b.name}`]
          : [],
      ),
    );
    expect(crossed).toEqual([]);
    // Two arrows into one node keep their own heads.
    const heads = placed.map(({ points }) => points.at(-1)!);
    const shared = heads.flatMap((a, i) => heads.flatMap((b, j) => (j > i && Math.hypot(a[0] - b[0], a[1] - b[1]) < 8 ? [`${lines[i].name} | ${lines[j].name}`] : [])));
    expect(shared).toEqual([]);
  });
});

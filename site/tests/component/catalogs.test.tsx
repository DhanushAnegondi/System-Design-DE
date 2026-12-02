// E2 page parts against values worked out by hand from content/claims/e2.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import { placeTiers } from "@/components/preview/layout";
import parts from "@/components/stages/catalogs";
import { Catalogs, Failures, FollowUps, Sizes } from "@/components/stages/catalogs/data";
import { overlapChance, swap } from "@/components/stages/catalogs/rules";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "catalogs";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const body = () => document.body.textContent!;
const mdx = () => readFileSync(join(process.cwd(), `src/content/concepts/${SLUG}.mdx`), "utf-8");
const asked = () => [...document.querySelectorAll("[data-reveal] details")].map((d) => ({ question: d.querySelector("summary span")!.textContent!, answer: d.textContent! }));
const cells = () => [...document.querySelectorAll("tbody tr")].map((tr) => [...tr.children].map((c) => c.textContent));

describe("Catalogs", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("swaps a pointer only from the current version and works out the overlap estimate", () => {
    // Claim 9: of two commits based on version 7 only one succeeds; the loser retries from 8.
    expect(swap(7, 7)).toEqual({ ok: true, version: 8 });
    expect(swap(8, 7)).toEqual({ ok: false, version: 8 });
    expect(swap(8, 8)).toEqual({ ok: true, version: 9 });
    // Claim 19: 1 - (56/60)^(W-1). 4/60 at two writers; (14/15)^4 = 0.759; (14/15)^9 = 0.537. One writer overlaps nobody.
    expect(overlapChance(1)).toBe(0);
    expect(overlapChance(2)).toBeCloseTo(4 / 60, 10);
    expect(Math.round(overlapChance(2) * 100)).toBe(7);
    expect(Math.round(overlapChance(5) * 100)).toBe(24);
    expect(Math.round(overlapChance(10) * 100)).toBe(46);
  });

  // The race: the table's version, what each of the two jobs has done, and whether the deletion request is closed.
  it("walks two writers from version 7 to a refused swap, a retry and a closed request", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="e2" trace={trace}>
        <StepControls playerId="e2" />
        {stage}
      </PlayerProvider>,
    );
    const read = () => ["pointer", "load", "delete", "request"].map((k) => container.querySelector(`[data-value=${k}]`)!.textContent).join(" | ");
    const accented = () => [...container.querySelectorAll("[data-box]")].filter((e) => e.className.includes("border-accent")).map((e) => e.getAttribute("data-box"));
    // The load that commits 7 to 8 and a backfill both started before the request; it closes only after both have ended.
    expect(read()).toBe("version 7 | batch started before the request | not started | open");
    expect(accented()).toEqual([]);
    const expected = [
      ["version 7 | read version 7 | read version 7 | open", ["load", "delete"]],
      ["version 7 | files written, not visible | files written, not visible | open", ["load", "delete"]],
      ["version 8 | committed 7 to 8 | files written, not visible | open", ["pointer", "load"]],
      ["version 8 | committed 7 to 8 | swap from 7 refused | open", ["delete"]],
      ["version 8 | committed 7 to 8 | checked against 8 | open", ["delete"]],
      ["version 9 | committed 7 to 8 | committed 8 to 9 | open", ["pointer", "delete"]],
      ["version 9 | older backfill still running | no rider rows in 9 | open", ["load", "delete"]],
      ["version 10 | older backfill committed 9 to 10 | no rider rows in 10 | closed", ["pointer", "load", "delete", "request"]],
    ] as const;
    for (const [want, changed] of expected) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect(read()).toBe(want);
      // SA-5: only what changed at this step carries the accent border.
      expect(accented(), want).toEqual(changed);
    }
    expect(trace.steps).toHaveLength(8);
    expect(trace.steps.map((s) => s.phase)).toEqual(["read", "read", "race", "race", "retry", "retry", "close", "close"]);
    expect(body()).toMatch(/simulated/);
    // The peak step says what it proves; the last step is the settled one.
    expect(trace.steps[3].caption).toBe("The delete tries to swap from 7, but the version ID has changed, so it is refused.");
    expect(trace.steps.at(-1)!.caption).toMatch(/closed/);
    // The wait is for writers that started before the request, never for a load that started after it.
    expect(trace.steps[6].caption).toContain("a backfill started before the request still runs");
    expect(trace.steps.map((s) => s.caption).join(" ")).not.toContain("started after");
    // MI-3: a caption is at most 90 characters, so it fits 3 lines on a phone.
    for (const step of trace.steps) expect(step.caption.length, step.caption).toBeLessThanOrEqual(90);
  });

  it("shows two catalogs, the estimate, five failures and four follow-ups", () => {
    render(<Catalogs />);
    expect(cells().map((c) => c[0])).toEqual(["AWS Glue Data Catalog", "A REST catalog"]);
    cleanup();
    render(<Sizes />);
    expect(cells()).toEqual([
      ["2", "1 - (56/60)^1", "about 7%"],
      ["5", "1 - (56/60)^4", "about 24%"],
      ["10", "1 - (56/60)^9", "about 46%"],
    ]);
    for (const words of ["Estimated, assuming", "once a minute", "2 seconds", "not a measured failure rate", "4 retries", "rerun"]) expect(body(), words).toContain(words);
    cleanup();
    render(<Failures />);
    expect(asked()).toHaveLength(5);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/You notice: .+Repair: .+/);
    // Claim and failure rows 3 and 4: the order of each repair.
    const [dupe, locks] = [asked()[2].answer, asked()[3].answer];
    for (const words of ["batch id", "one new commit", "ride_id", "from the table, never from input", "pause the load and delete jobs", "deletion requests made during the pause", "roll back"]) expect(dupe.toLowerCase(), words).toContain(words.toLowerCase());
    // The upgrade guide's order: grant, then remove IAMAllowedPrincipals, then register the location.
    const move = asked()[0].answer;
    expect(move.indexOf("grant on the table")).toBeLessThan(move.indexOf("remove IAMAllowedPrincipals"));
    expect(move.indexOf("remove IAMAllowedPrincipals")).toBeLessThan(move.indexOf("register the S3 location"));
    // Two writers must not race the dedupe: the pause comes before the dedupe commit, then the jobs restart and the deletions rerun.
    expect(dupe.indexOf("pause the load and delete jobs")).toBeLessThan(dupe.indexOf("one new commit"));
    expect(dupe.indexOf("one new commit")).toBeLessThan(dupe.indexOf("Start the jobs again"));
    expect(dupe.indexOf("Start the jobs again")).toBeLessThan(dupe.indexOf("deletion requests made during the pause"));
    expect(locks.indexOf("one catalog and lock")).toBeLessThan(locks.indexOf("append again"));
    expect(locks.indexOf("append again")).toBeLessThan(locks.indexOf("rerun the deletion requests"));
    for (const words of ["before snapshots expire", "deletion list"]) expect(locks, words).toContain(words);
    cleanup();
    render(<FollowUps />);
    expect(asked()).toHaveLength(4);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/Strong: .+Weak: .+/);
    expect(body()).toContain("2.17.131");
  });

  it("keeps the sheet's conditions and settings on the page", () => {
    render(<><Catalogs /><Sizes /><Failures /><FollowUps /></>);
    const text = mdx() + body();
    for (const words of [
      "the commit boundary is one table",
      "namespaces",
      "current metadata",
      "location and schema",
      "crawler",
      "only if you define it",
      "owner",
      "IAMAllowedPrincipals",
      "Use only IAM access control",
      "not in effect",
      "temporary",
      "both Lake Formation and IAM permissions",
      "reads the bucket directly",
      "version ID is unchanged",
      "2.17.131",
      "in-memory lock",
      "DynamoDB",
      "only Glue optimistic locking",
      "commit.retry.num-retries",
      "commit.status-check.num-retries",
      "write.delete.isolation-level",
      "serializable",
      "snapshot-property.batch_id",
      "CommitMetadata",
      "glue.skip-archive",
      "5 days",
      "may have landed",
      "No transaction across",
      "only writer of",
      "one batch at a time",
      "holds rides of a rider not yet in",
      "deletion list",
      "until every load and backfill that started before the request has committed or failed",
      "looks again",
      "never adds back",
      "Provisional",
      "Reopen",
      "REST",
      "someone must run or buy",
    ]) expect(text.toLowerCase(), words).toContain(words.toLowerCase());
    // The move to Lake Formation follows the upgrade guide's order and grants the jobs too, or enforcement cuts them off.
    const steps = ["Grant in Lake Formation", "each job's role", "IAM permissions too", "Remove `IAMAllowedPrincipals`", "Register both tables"];
    steps.forEach((s, i) => i && expect(mdx().indexOf(s), s).toBeGreaterThan(mdx().indexOf(steps[i - 1])));
    // A closed request is not a finished deletion: older snapshots keep the rows until they expire.
    for (const words of ["Older snapshots still hold the rows", "time travel"]) expect(mdx(), words).toContain(words);
    // The backfill is defined, may run beside the daily load, and the page points to the other copies.
    for (const words of ["A **backfill** is a load that runs again for past dates.", "can run beside the daily load", "](/concepts/governance-access-retention/)"]) expect(mdx(), words).toContain(words);
    // No command, query or code block on this page (sheet); no filler, path or provenance wording.
    expect(mdx()).not.toMatch(/```|<CodeCard|SELECT |scripts\/|\.py\b|as you saw|the run above|\breal\b|\bquiet(ly)?\b|the docs|its docs|docs say/i);
    expect(mdx().match(/^## /gm)!.length).toBeLessThanOrEqual(7);
    // SP-4: the first paragraph under every h2 is one sentence.
    const openings = [...mdx().matchAll(/^## .+\r?\n\r?\n(.+)$/gm)].map((m) => m[1]);
    expect(openings).toHaveLength(mdx().match(/^## /gm)!.length);
    for (const opening of openings) expect([...new Intl.Segmenter("en", { granularity: "sentence" }).segment(opening)], opening).toHaveLength(1);
    // W1: the first sentence names no tool. PA-2: no countdown words.
    expect(openings[0]).not.toMatch(/Glue|Iceberg|Athena|Spark|AWS|Lake Formation/);
    expect(text).not.toMatch(/time (left|remaining)/i);
    // An attribute is not parsed as markdown, so a backtick there would be shown as typed.
    expect(mdx()).not.toMatch(/(question|label)="[^"]*`/);
  });

  it("gives four self-contained practice questions with the sheet's answers", () => {
    const practice = mdx().split('data-section="practice"')[1];
    expect(practice.match(/<Reveal question=/g)).toHaveLength(4);
    for (const words of ["15 minutes", "version 7", "version 8", "serializable", "commits as 9", "unknown", "no snapshot has expired", "Never delete the data files", "no Lake Formation grant", "never been changed", "Yes", "5 writers", "2-second", "(56/60)^4", "24%"]) {
      expect(practice, words).toContain(words);
    }
    expect(practice).not.toMatch(/in the walk|as shown|above/i);
  });

  it("links to neighbouring pages instead of repeating them", () => {
    for (const slug of ["iceberg-one-commit", "table-formats-compared", "delta-log-same-commit", "row-and-column-access", "secrets-and-keyless-connections", "transactional-writes"]) {
      expect(mdx(), slug).toContain(`](/concepts/${slug}/)`);
      expect(pages.map((p) => p.slug), slug).toContain(slug);
    }
    // The two pages built in the same batch.
    for (const slug of ["data-platform-layers", "query-engines-over-the-lake"]) expect(mdx(), slug).toContain(`](/concepts/${slug}/)`);
  });

  it("draws the three questions and a production board with each writer", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    for (const words of ["Find it", "Be allowed", "Commit"]) expect(panel(), words).toContain(words);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    const { nodes, edges } = arch[SLUG];
    expect(nodes).toHaveLength(8);
    for (const node of nodes) expect(screen.getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    for (const node of nodes) expect(node.job.length, node.name).toBeLessThanOrEqual(170);
    expect(edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual(
      // The rides writers and the sync job write files and commit the pointer; the crawler writes entries; Athena asks the catalog and Lake
      // Formation and reads files; the catalog asks Lake Formation; the analyst queries Athena and has no line to storage.
      ["rides>s3", "rides>catalog", "sync>s3", "sync>catalog", "crawler>catalog", "athena>catalog", "catalog>lf", "athena>lf", "s3>athena", "analyst>athena"].sort(),
    );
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

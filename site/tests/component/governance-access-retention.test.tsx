// E5 page parts against values worked out by hand from content/claims/e5.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import { placeTiers } from "@/components/preview/layout";
import parts from "@/components/stages/governance-access-retention";
import { Choices, Clocks, Failures, FollowUps, Grants, Sizes } from "@/components/stages/governance-access-retention/data";
import { deadline, eligibleAt, eventsPerDay, firstExpiryRun, grantRows, roleRows, show, utc } from "@/components/stages/governance-access-retention/rules";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "governance-access-retention";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const body = () => document.body.textContent!;
const mdx = () => readFileSync(join(process.cwd(), `src/content/concepts/${SLUG}.mdx`), "utf-8");
const asked = () => [...document.querySelectorAll("[data-reveal] details")].map((d) => ({ question: d.querySelector("summary span")!.textContent!, answer: d.textContent! }));
const cells = () => [...document.querySelectorAll("tbody tr")].map((tr) => [...tr.children].map((c) => c.textContent));

describe("Governance, access and retention", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  // Claims 18 to 20 and practice 1, derived by hand: a snapshot is expired by the first daily 02:00 run whose cutoff
  // (the run minus 5 days) is later than the commit.
  it("works out the expiry run, the S3 midnight rounding, the deadline and the review sizes", () => {
    // 1 March 08:00 + 5 days = 6 March 08:00: the 6 March 02:00 run has cutoff 1 March 02:00 (too young), 7 March 02:00 has 2 March 02:00.
    expect(show(firstExpiryRun(utc(3, 1, 8), 5, 2))).toBe("7 Mar 02:00");
    expect(show(utc(3, 6, 2) - 5 * 86_400_000)).toBe("1 Mar 02:00");
    // Practice 1: 3 May 08:00 + 5 days = 8 May 08:00, so the 8 May 02:00 run is too early and 9 May 02:00 is first.
    expect(show(firstExpiryRun(utc(5, 3, 8), 5, 2))).toBe("9 May 02:00");
    // A commit exactly at the cutoff is not older than 5 days yet.
    expect(show(firstExpiryRun(utc(3, 1, 2), 5, 2))).toBe("7 Mar 02:00");
    // 7 March 02:00 + 7 days = 14 March 02:00, rounded up to the next midnight UTC.
    expect(show(eligibleAt(utc(3, 7, 2), 7))).toBe("15 Mar 00:00");
    // 1 March 10:00 + 30 days = 31 March 10:00 (March has 31 days).
    expect(show(deadline(utc(3, 1, 10), 30))).toBe("31 Mar 10:00");
    // 40 x 50 direct grants; 4 x 50 table grants plus 40 memberships; 500 x 200 events a day, 30 days.
    expect([grantRows(40, 50), roleRows(4, 50, 40), eventsPerDay(500, 200), eventsPerDay(500, 200) * 30]).toEqual([2000, 240, 100_000, 3_000_000]);
  });

  // The u42 clocks: the request, the current tables, the 08:00 snapshot, the old file versions and the raw files.
  it("walks the u42 delete through the clocks to a removed request", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="e5" trace={trace}>
        <StepControls playerId="e5" />
        {stage}
      </PlayerProvider>,
    );
    const read = () => ["request", "tables", "snapshot", "versions", "raw"].map((k) => container.querySelector(`[data-value=${k}]`)!.textContent).join(" | ");
    const accented = () => [...container.querySelectorAll("[data-box]")].filter((e) => e.className.includes("border-accent")).map((e) => e.getAttribute("data-box"));
    expect(read()).toBe("none yet | u42 rows in rides and riders | 1 Mar 08:00 snapshot, current | files have current versions | hold u42's lines");
    expect(accented()).toEqual([]);
    const expected = [
      ["open, deadline 31 Mar 10:00 | u42 rows in rides and riders | 1 Mar 08:00 snapshot, current | files have current versions | hold u42's lines", ["request"]],
      ["hidden, not removed | no u42 row in rides: hidden | 1 Mar 08:00 snapshot holds u42 rows, kept | files have current versions | hold u42's lines", ["request", "tables", "snapshot"]],
      ["hidden, not removed | no u42 row in rides or riders: hidden | cutoff 1 Mar 02:00: 08:00 and riders' 03:00 are younger, kept | files have current versions | hold u42's lines", ["tables", "snapshot"]],
      ["hidden, not removed | no u42 row in rides or riders: hidden | cutoff 2 Mar 02:00: both expired, files deleted | delete markers, old versions kept as noncurrent | hold u42's lines", ["snapshot", "versions"]],
      ["hidden, not removed | no u42 row in rides or riders: hidden | cutoff 2 Mar 02:00: both expired, files deleted | 7-day rule frees them 15 Mar 00:00, no completion time | hold u42's lines", ["versions"]],
      ["hidden, not removed | no u42 row in rides or riders: hidden | cutoff 2 Mar 02:00: both expired, files deleted | deleted by version id, none left | hold u42's lines", ["versions"]],
      ["hidden, not removed | no u42 row in rides or riders: hidden | cutoff 2 Mar 02:00: both expired, files deleted | deleted by version id, none left | rewritten without u42, old version deleted by id", ["raw"]],
      ["removed: the check found no u42 | no u42 rows | cutoff 2 Mar 02:00: both expired, files deleted | deleted by version id, none left | rewritten without u42, old version deleted by id", ["request", "tables"]],
    ] as const;
    for (const [want, changed] of expected) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect(read()).toBe(want);
      // SA-5: only what changed at this step carries the accent border.
      expect(accented(), want).toEqual(changed);
    }
    expect(trace.steps).toHaveLength(8);
    expect(trace.steps.map((s) => s.phase)).toEqual(["request", "request", "clocks", "clocks", "clocks", "removal", "removal", "removal"]);
    expect(body()).toMatch(/simulated/);
    // The peak step says what it proves (a marker is not a removal); the last step is the settled one.
    expect(trace.steps[4].caption).toMatch(/^The old versions stay/);
    expect(trace.steps.at(-1)!.caption).toMatch(/removed/i);
    // MI-3: a caption is at most 90 characters, so it fits 3 lines on a phone.
    for (const step of trace.steps) expect(step.caption.length, step.caption).toBeLessThanOrEqual(90);
    // PA-2: no countdown words in a caption.
    expect(trace.steps.map((s) => s.caption).join(" ")).not.toMatch(/time (left|remaining)|countdown/i);
  });

  it("shows the grants, the clocks, the choices, the sizes, five failures and four follow-ups", () => {
    render(<Grants />);
    expect(cells().map((c) => c[0])).toEqual(["Load and sync job roles", "Delete job role", "Maintenance job role", "Read role per job family", "Auditor role"]);
    // The load job writes rides; only the sync job writes riders (as in catalogs).
    expect(cells()[0][1]).toContain("Load writes raw files and rides");
    expect(cells()[0][1]).toContain("sync alone writes riders");
    cleanup();
    render(<Clocks />);
    expect(cells().map((c) => c[0])).toEqual(["Iceberg snapshots", "Delta Lake files", "Snowflake tables", "S3 object versions", "Raw files"]);
    for (const words of ["5 days", "7 days", "1 day", "90", "Fail-safe", "transient", "delete marker", "NoncurrentVersionExpiration", "version ID"]) expect(body(), words).toContain(words);
    cleanup();
    render(<Choices />);
    expect(cells()).toHaveLength(3);
    cleanup();
    render(<Sizes />);
    expect(cells().map((c) => c.at(-1))).toEqual(["2,000", "240", "100,000", "3,000,000", "7 Mar 02:00", "15 Mar 00:00", "31 Mar 10:00"]);
    for (const words of ["Estimated, assuming", "40 analysts", "50 tables", "500 queries", "200 objects", "at least", "a floor"]) expect(body(), words).toContain(words);
    cleanup();
    render(<Failures />);
    expect(asked()).toHaveLength(5);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/You notice: .+Repair: .+/);
    const [tag, mor, versions, backfill, events] = asked().map((f) => f.answer);
    expect(tag.toLowerCase()).toContain("drop the tag");
    expect(mor).toContain("delete-file-threshold");
    expect(mor.indexOf("rewrite_data_files")).toBeLessThan(mor.indexOf("expire"));
    expect(versions).toContain("by id");
    expect(backfill).toMatch(/reopen/i);
    expect(events).toContain("the past cannot be answered");
    cleanup();
    render(<FollowUps />);
    expect(asked()).toHaveLength(4);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/Strong: .+Weak: .+/);
    expect(body()).toContain("query history");
    expect(body()).toContain("delete again every rider on the deletion list");
  });

  it("keeps the sheet's conditions and settings on the page", () => {
    render(<><Grants /><Clocks /><Choices /><Sizes /><Failures /><FollowUps /></>);
    const text = mdx() + body();
    for (const words of [
      "a delete hides a row at once",
      "least privilege",
      "last accessed",
      "inherited by the roles above",
      "aligned with business functions",
      "default privileges",
      "only the creating role",
      "temporary credentials",
      "disable the key first",
      "90 days of management events",
      "data events",
      "cost extra",
      "names a role",
      "query history",
      "detects",
      "compliance mode",
      "root included",
      "ids, not emails",
      "365 days",
      "3 hours",
      "write.delete.mode",
      "copy-on-write",
      "history.expire.max-snapshot-age-ms",
      "rewrite_data_files",
      "delete-file-threshold",
      "2147483647",
      "delete-ratio-threshold",
      "write.metadata.metrics.column.email",
      "16 characters",
      "first 100",
      "Athena",
      "position delete files",
      "VACUUM",
      "REORG TABLE ... APPLY (PURGE)",
      "once the retention period has passed since the purge",
      "Time Travel",
      "NoncurrentVersionExpiration",
      "midnight UTC",
      "no completion time",
      "until every load and backfill that started before the request has committed or failed",
      "deletes again",
      "orphan files",
      "closed",
      "legal hold",
      "30 days",
      "backups, replicas and query results",
      "emergency access",
      "each quarter",
      "ALTER DEFAULT PRIVILEGES",
    ]) expect(text.toLowerCase(), words).toContain(words.toLowerCase());
    // A closed request is not a removed one; hidden is not removed.
    for (const words of ["Hidden", "Removed"]) expect(mdx(), words).toContain(`**${words}**`);
    // No command, query or code block on this page (sheet); no filler, path or provenance wording.
    expect(mdx()).not.toMatch(/```|<CodeCard|SELECT |scripts\/|\.py\b|as you saw|the run above|\breal\b|\bquiet(ly)?\b|the docs|its docs|docs say/i);
    expect(mdx().match(/^## /gm)!.length).toBeLessThanOrEqual(7);
    // SP-4: the first paragraph under every h2 is one sentence.
    const openings = [...mdx().matchAll(/^## .+\r?\n\r?\n(.+)$/gm)].map((m) => m[1]);
    expect(openings).toHaveLength(mdx().match(/^## /gm)!.length);
    for (const opening of openings) expect([...new Intl.Segmenter("en", { granularity: "sentence" }).segment(opening)], opening).toHaveLength(1);
    // W1: the first sentence names no tool. PA-2: no countdown words.
    expect(openings[0]).not.toMatch(/Glue|Iceberg|Athena|Spark|AWS|S3|Lake Formation|CloudTrail/);
    expect(text).not.toMatch(/time (left|remaining)/i);
    // An attribute is not parsed as markdown, so a backtick there would be shown as typed.
    expect(mdx()).not.toMatch(/(question|label)="[^"]*`/);
    // The deletion-versus-load rule is stated once, with the catalogs link, and says it is the same rule, not a correction.
    expect(mdx().match(/started before the request/g)!.length).toBeLessThanOrEqual(2);
    expect(mdx()).not.toMatch(/with this correction/);
    // A returning rider gets a new id, so dropping every row of a listed rider cannot delete a new sign-up again each day.
    expect(mdx()).toContain("Rider ids are never reused");
    expect(mdx()).not.toMatch(/dated before the request|signs up again under the same id/);
    // Terms used below the word list are defined in it; the 7-day rule is stated as an assumption of the dates.
    for (const words of ["**closed**", "**backfill**", "**Copy-on-write**", "**merge-on-read**", "**noncurrent**"]) expect(mdx(), words).toContain(words);
    expect(body()).toContain("a lifecycle rule that removes old versions after 7 days");
  });

  it("gives four self-contained practice questions with the sheet's answers", () => {
    const practice = mdx().split('data-section="practice"')[1];
    expect(practice.match(/<Reveal question=/g)).toHaveLength(4);
    for (const words of ["15 minutes", "3 May", "09:00", "08:00", "02:00", "9 May 02:00", "4 May 02:00", "3 May 02:00", "delete marker", "version id", "08:55", "09:10", "second delete", "Snowflake", "manager role", "every role above"]) {
      expect(practice, words).toContain(words);
    }
    expect(practice).not.toMatch(/in the walk|as shown|as above|the run above/i);
  });

  it("links to neighbouring pages instead of repeating them", () => {
    for (const slug of ["row-and-column-access", "encryption-and-envelope-keys", "secrets-and-keyless-connections", "anonymize-or-pseudonymize", "catalogs", "iceberg-one-commit"]) {
      expect(mdx(), slug).toContain(`](/concepts/${slug}/)`);
      expect(pages.map((p) => p.slug), slug).toContain(slug);
    }
    // The pages that own layers and engines are named, not taught; "delete a user everywhere" is not linked.
    expect(mdx()).not.toContain("/questions/");
  });

  it("draws the production board with each writer", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    for (const words of ["Who may", "Who did", "How long"]) expect(panel(), words).toContain(words);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    const { nodes, edges } = arch[SLUG];
    expect(nodes).toHaveLength(10);
    for (const node of nodes) expect(screen.getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    for (const node of nodes) expect(node.job.length, node.name).toBeLessThanOrEqual(190);
    // The text of each node names the same writer of the deletion list as the arrow: the app writes it, the delete job reads it.
    const job = (id: string) => nodes.find((n) => n.id === id)!.job;
    expect(job("privacy")).toContain("The app writes the request");
    expect(job("delete")).toMatch(/^Reads the deletion list/);
    expect(job("delete")).not.toContain("Adds the rider");
    expect(job("load")).toContain("dropping the rows of listed riders");
    expect(job("delete")).not.toContain("riders on");
    expect(job("load")).toContain("alone writes riders");
    // A small team does not wait for an auditor to turn on data events: they cannot answer for the past.
    expect(arch[SLUG].scale).toContain("turn on data events");
    expect(arch[SLUG].scale).not.toContain("when an auditor asks");
    // Each arrow starts at its writer: the request lands in the list, the jobs write the tables, the maintenance job expires and
    // rewrites, the tables' reads become data events, and the events become logs.
    expect(edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual(
      ["privacy>list", "list>load", "list>delete", "raw>load", "load>tables", "upkeep>tables", "delete>tables", "upkeep>raw", "tables>athena", "tables>trail", "trail>audit"].sort(),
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


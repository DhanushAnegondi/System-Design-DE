// D3 page parts against values worked out by hand from content/claims/d3.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import { placeTiers } from "@/components/preview/layout";
import parts from "@/components/stages/data-contracts";
import { Choices, Failures, FollowUps, Sizes, Verdicts } from "@/components/stages/data-contracts/data";
import { extraCopy, fortnights } from "@/components/stages/data-contracts/rules";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "data-contracts";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const body = () => document.body.textContent!;
const mdx = () => readFileSync(join(process.cwd(), `src/content/concepts/${SLUG}.mdx`), "utf-8");
const asked = () => [...document.querySelectorAll("[data-reveal] details")].map((d) => ({ question: d.querySelector("summary span")!.textContent!, answer: d.textContent! }));

describe("Contracts and schema evolution", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  // 2,000,000 x 200 x 90 = 36,000,000,000 bytes; 12 / 3 = 4 fortnights = 8 weeks (sheet claims 22 and 23).
  it("works out the second copy and the migration time of the estimate", () => {
    expect(extraCopy(2_000_000, 200, 90)).toBe(36_000_000_000);
    expect(extraCopy(20_000_000, 200, 90)).toBe(360_000_000_000);
    expect([fortnights(12, 3), fortnights(12, 3) * 2]).toEqual([4, 8]);
    expect(fortnights(10, 3)).toBe(4);
  });

  // The sheet's decision table, one change per step: what each reader gets, and what is decided so far.
  it("steps the five changes, then shows all five decisions", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="d3" trace={trace}>
        <StepControls playerId="d3" />
        {stage}
      </PlayerProvider>,
    );
    const text = (what: string) => container.querySelector(`[data-${what}]`)!.textContent;
    const decided = () => [...container.querySelectorAll("[data-decided]")].map((e) => [...e.children].map((c) => c.textContent).join(" ").trim()).join(" | ");
    const row = () => [text("change"), text("old"), text("new"), text("decision"), decided()];
    const none = "1 promo | 2 station | 3 int to long | 4 refunded | 5 dollars";
    const expected = [
      ["No change chosen", "waiting", "waiting", "none", none],
      ["Add promo_code", "ignores promo_code", "promo_code is empty, its default", "accept", "1 promo accept | 2 station | 3 int to long | 4 refunded | 5 dollars"],
      ["Drop station_id", "error, station_id has no default", "ignores the old station_id", "refuse", "1 promo accept | 2 station refuse | 3 int to long | 4 refunded | 5 dollars"],
      ["Widen fare_cents", "no listed way to read long as int", "reads old int as long", "migrate, readers first", "1 promo accept | 2 station refuse | 3 int to long migrate | 4 refunded | 5 dollars"],
      ["Add status refunded", "its enum default, or an error without one", "reads completed and cancelled as before", "migrate, each consumer decides", "1 promo accept | 2 station refuse | 3 int to long migrate | 4 refunded migrate | 5 dollars"],
      ["fare_cents holds dollars", "reads fine, wrong by 100 times", "cannot tell old and new records apart", "refuse, add a new field", "1 promo accept | 2 station refuse | 3 int to long migrate | 4 refunded migrate | 5 dollars refuse"],
      ["All five decided", "copes with 1; fails or reads wrong on 2 to 5", "copes with 1 to 4; cannot tell 5's records apart", "1 accept, 2 migrate, 2 refuse", "1 promo accept | 2 station refuse | 3 int to long migrate | 4 refunded migrate | 5 dollars refuse"],
    ];
    expect(row()).toEqual(expected[0]);
    for (const want of expected.slice(1)) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect(row()).toEqual(want);
    }
    expect(trace.steps).toHaveLength(6);
    expect(body()).toMatch(/simulated/);
    // MI-3: a caption is at most 90 characters, so it fits 3 lines on a phone.
    for (const step of trace.steps) expect(step.caption.length, step.caption).toBeLessThanOrEqual(90);
    // PE-1: the fifth step is the peak, and says what it proves.
    expect(trace.steps[4].caption).toContain("Nothing fails");
  });

  it("shows the decision table, four choices, the estimates, five failures and five follow-ups", () => {
    render(<Verdicts />);
    expect(document.querySelectorAll("tbody tr")).toHaveLength(5);
    for (const words of ["promo_code", "station_id", "fare_cents", "refunded", "Readers first", "Accept", "Refuse", "Migrate"]) expect(body(), words).toContain(words);
    cleanup();
    render(<Choices />);
    expect(document.querySelectorAll("tbody tr")).toHaveLength(4);
    cleanup();
    render(<Sizes />);
    for (const words of ["Estimat", "36,000,000,000", "36 GB", "12 / 3 = 4", "8 weeks", "360 GB"]) expect(body(), words).toContain(words);
    cleanup();
    render(<Failures />);
    expect(asked()).toHaveLength(5);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/You notice: .+Repair: .+/);
    for (const words of ["empty fares", "higher revision", "100x", "Replay the held batches", "already published with the default"]) expect(body(), words).toContain(words);
    cleanup();
    render(<FollowUps />);
    expect(asked()).toHaveLength(5);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/Strong: .+Weak: .+/);
  });

  it("keeps the sheet's conditions and settings on the page", () => {
    // The words that live in data.tsx are read from the rendered parts, not the source, so a phrase left in a comment cannot pass.
    render(
      <>
        <Verdicts />
        <Choices />
        <Sizes />
        <Failures />
        <FollowUps />
      </>,
    );
    const text = mdx() + body();
    cleanup();
    for (const words of [
      "must not turn into zero",
      "is ignored",
      "takes the reader's default",
      "no default",
      "`int` be read as `long`",
      "enum default",
      "allowed, not required",
      "unique id",
      "`contract: enforced: true`",
      "`on_schema_change: fail`",
      "None of the `on_schema_change` settings",
      "`mergeSchema`",
      "`WITH SCHEMA EVOLUTION`",
      "set to null",
      "does not check quality or meaning",
      "count of empty fares",
      "not available",
      "never as 0 rides or 0 fare",
      "no default of 0",
      "raw copy",
      "revision 0",
      "higher revision",
      "older correction never replaces a newer one",
      "different stored checksum",
      "stores the batch's checksum",
      "readers first",
      "union of `null` and the type",
      "cannot repair the day",
      "constraint that null would break",
    ]) expect(text, words).toContain(words);
    expect(mdx()).not.toMatch(/```|scripts\/|\.py\b|as you saw|the run above|\breal\b|\bquiet(ly)?\b/i);
    expect(mdx().match(/^## /gm)!.length).toBeLessThanOrEqual(7);
    // SP-4: the first paragraph under every h2 is one sentence.
    const openings = [...mdx().matchAll(/^## .+\r?\n\r?\n(.+)$/gm)].map((m) => m[1]);
    expect(openings).toHaveLength(mdx().match(/^## /gm)!.length);
    for (const opening of openings) expect([...new Intl.Segmenter("en", { granularity: "sentence" }).segment(opening)], opening).toHaveLength(1);
  });

  it("gives five self-contained practice questions with the sheet's answers", () => {
    const practice = mdx().split('data-section="practice"')[1];
    expect(practice.match(/<Reveal question=/g)).toHaveLength(5);
    for (const words of ["20 minutes", "bike_type", "version 4", "not 0 rides", "1,000 rides", "400", "3,000", "600", "publication row", "no row changed"]) {
      expect(practice, words).toContain(words);
    }
  });

  it("links to neighbouring pages that exist", () => {
    for (const slug of ["errors-and-replay", "constraint-enforcement", "events-and-semi-structured-data"]) {
      expect(mdx(), slug).toContain(`](/concepts/${slug}/)`);
      expect(pages.map((p) => p.slug), slug).toContain(slug);
    }
  });

  it("draws the idea board and a production board with each writer", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    for (const words of ["Old reader", "New reader", "Contract"]) expect(panel(), words).toContain(words);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    const { nodes, edges } = arch[SLUG];
    for (const node of nodes) expect(screen.getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    for (const node of nodes) expect(node.job.length, node.name).toBeLessThanOrEqual(170);
    expect(nodes.length).toBeLessThanOrEqual(10);
    // Writers: the app writes batches; the check reads batch and contract and writes the raw copy and held list;
    // the transform writes the published table; the release check and the check read the contract file.
    expect(edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual(
      ["app>landing", "contract>ci", "contract>check", "landing>check", "check>raw", "raw>transform", "transform>table", "check>monitor"].sort(),
    );
  });

  it.each([false, true])("crosses no wire with another, narrow=%s", (narrow) => {
    const lines = placeTiers(arch[SLUG], narrow).edges.map(({ edge, points }) => ({ name: `${edge.from}>${edge.to}`, runs: points.slice(1).map((end, i) => [points[i], end] as const) }));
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
  });
});

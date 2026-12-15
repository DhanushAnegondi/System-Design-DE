// I2 page parts against values worked out by hand from content/claims/i2.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import { placeTiers } from "@/components/preview/layout";
import parts from "@/components/stages/reliability-and-recovery";
import { Alerts, Failures, FollowUps, FourWays, Objective, Objectives, Sizes } from "@/components/stages/reliability-and-recovery/data";
import { badNeeded, budgetMinutes, burnRate, copySeconds, hoursToSpend, minutesBetween, periods, shareOfBudget, stall, workersNeeded } from "@/components/stages/reliability-and-recovery/rules";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "reliability-and-recovery";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const body = () => document.body.textContent!;
const mdx = () => readFileSync(join(process.cwd(), `src/content/concepts/${SLUG}.mdx`), "utf-8");
const asked = () => [...document.querySelectorAll("[data-reveal] details")].map((d) => ({ question: d.querySelector("summary span")!.textContent!, answer: d.textContent! }));
const cells = () => [...document.querySelectorAll("tbody tr")].map((tr) => [...tr.children].map((c) => c.textContent));

describe("Reliability and recovery", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("works out the budget, the burn thresholds, the stall timeline, the rebuild and copy times and the practice numbers", () => {
    // Claim 3: 30 days is 43,200 one-minute periods; 99% leaves 432 (43,200 - 42,768) that may be bad, 7.2 hours.
    expect(periods(30)).toBe(43_200);
    expect(budgetMinutes(43_200, 99)).toBe(432);
    expect(432 / 60).toBe(7.2);
    // Claim 4 and 5: burn is the error rate over the window divided by 1%; 9 bad of 60 is 15, 8 is not enough.
    expect(burnRate(9, 60, 99)).toBe(15);
    expect(burnRate(8, 60, 99)).toBeCloseTo(13.33, 2);
    expect(badNeeded(14.4, 60, 99)).toBe(9);
    expect(badNeeded(1, 4320, 99)).toBe(44);
    // Claim 6: 14.4 for one hour is 2% of the budget; a total stall (burn 100) spends it in 7.2 hours.
    expect(shareOfBudget(14.4, 1)).toBe(2);
    expect(hoursToSpend(100)).toBe(7.2);
    expect(hoursToSpend(1)).toBe(720);
    // Claim 7: data turns bad after 2 hours, the page comes at minute 129, the ticket at minute 164.
    expect(stall(0)).toEqual({ minutes: 0, bad: 0, burn1h: 0, burn3d: 0, left: 432, page: false, ticket: false });
    expect(stall(120).bad).toBe(0);
    expect(stall(128).page).toBe(false);
    expect(stall(129)).toMatchObject({ bad: 9, burn1h: 15, page: true, ticket: false, left: 423 });
    expect(stall(163).ticket).toBe(false);
    expect(stall(164)).toMatchObject({ bad: 44, page: true, ticket: true });
    expect(stall(180)).toMatchObject({ bad: 60, burn1h: 100, left: 372 });
    expect(stall(552)).toMatchObject({ bad: 432, left: 0, burn3d: 10 });
    // Claim 17 and 18: 400 x 3 = 1,200 minutes; 240 - 60 = 180 left; ceil(1,200 / 180) = 7. The incident: 02:10 to 09:00.
    expect(workersNeeded(400, 3, 240, 60)).toBe(7);
    expect(workersNeeded(400, 3, 240, 0)).toBe(5);
    expect(minutesBetween("02:10", "09:00")).toBe(410);
    expect(minutesBetween("02:10", "09:00")).toBeGreaterThan(240);
    // Claim 19: 2 TB at 200 MB a second is 10,000 s, about 2 hours 47 minutes.
    expect(copySeconds(2_000_000, 200)).toBe(10_000);
    expect(Math.round(10_000 / 60)).toBe(167);
    // Practice 1 to 3.
    expect(300 + 200).toBeGreaterThan(budgetMinutes(43_200, 99));
    expect(burnRate(6, 60, 99)).toBe(10);
    expect(30).toBeGreaterThan(24);
  });

  // The stall walk: the table's age, the bad minutes, two burn rates and two alerts at each step.
  it("walks a stalled loader to the page, the ticket and a spent budget", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="i2" trace={trace}>
        <StepControls playerId="i2" />
        {stage}
      </PlayerProvider>,
    );
    const read = () => ["minutes", "bad", "burn1h", "burn3d", "alerts"].map((k) => container.querySelector(`[data-${k}]`)!.textContent).join(" | ");
    expect(read()).toBe("not started | not counted | not read | not read | none");
    const expected = [
      "0 min | 0 of 432 | 0.0 | 0.00 | none",
      "120 min | 0 of 432 | 0.0 | 0.00 | none",
      "129 min | 9 of 432 | 15.0 | 0.21 | page",
      "164 min | 44 of 432 | 73.3 | 1.02 | page, ticket",
      "180 min | 60 of 432 | 100.0 | 1.39 | page, ticket",
      "552 min | 432 of 432 | 100.0 | 10.00 | page, ticket",
    ];
    for (const want of expected) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect(read()).toBe(want);
    }
    expect(trace.steps).toHaveLength(6);
    expect(trace.steps.map((s) => s.phase)).toEqual(["stall", "stall", "alerts", "alerts", "budget", "budget"]);
    expect(body()).toMatch(/simulated/);
    // The peak step says what it proves; the last step is the settled one.
    expect(trace.steps[2].caption).toBe("Burn 15 is at least 14.4, so the page fires, about 2 hours 9 minutes in.");
    expect(trace.steps.at(-1)!.caption).toMatch(/budget/);
    // SA-5: only the readings that changed at this step carry the accent border.
    const accented = [...container.querySelectorAll("[data-box]")].filter((e) => e.className.includes("border-accent")).map((e) => e.getAttribute("data-box"));
    expect(accented).toEqual(["bad", "burn3d"]);
    // MI-3: a caption is at most 90 characters, so it fits 3 lines on a phone.
    for (const step of trace.steps) expect(step.caption.length, step.caption).toBeLessThanOrEqual(90);
  });

  it("shows the objective, the two alerts, the recovery objectives, four ways back, the estimates, five failures and five follow-ups", () => {
    render(<Objective />);
    expect(cells().map((c) => c[0])).toEqual(["Indicator", "Objective", "Error budget", "A minute we cannot measure"]);
    cleanup();
    render(<Alerts />);
    expect(cells()).toEqual([
      ["Page", "1-hour burn rate of 14.4 or more", "9 bad minutes of 60"],
      ["Ticket", "3-day burn rate of 1 or more", "44 bad minutes of 4,320"],
    ]);
    cleanup();
    render(<Objectives />);
    expect(cells()).toEqual([
      ["Ride app database", "5 minutes", "1 hour"],
      ["Revenue table", "none beyond the raw copy", "4 hours"],
    ]);
    cleanup();
    render(<FourWays />);
    expect(cells().map((c) => c[0])).toEqual(["Rewind the table", "Restore to a new instance", "Rebuild from the raw copy", "Fail over to a replica"]);
    for (const words of ["replay them", "repoint the application", "re-apply erasures", "a bad delete is copied too"]) expect(body(), words).toContain(words);
    cleanup();
    render(<Sizes />);
    expect(cells()).toEqual([
      ["Rebuild with one worker", "400 x 3 minutes", "1,200 minutes, 20 hours"],
      ["Recovery time still unused after noticing", "240 - 60 minutes", "180 minutes"],
      ["Workers needed", "1,200 / 180, rounded up", "7"],
      ["Copy 2 TB back", "2,000,000 MB / 200 MB a second", "10,000 s, about 2 h 47 min"],
    ]);
    for (const words of ["Estimated, assuming", "before any check"]) expect(body(), words).toContain(words);
    cleanup();
    render(<Failures />);
    expect(asked()).toHaveLength(5);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/You notice: .+Repair: .+/);
    cleanup();
    render(<FollowUps />);
    expect(asked()).toHaveLength(5);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/Strong: .+Weak: .+/);
  });

  it("keeps the sheet's conditions and settings on the page", () => {
    render(<><Objective /><Alerts /><Objectives /><FourWays /><Sizes /><Failures /><FollowUps /></>);
    const text = mdx() + body();
    for (const words of [
      "a backup you have not restored and queried is a hope",
      "the time to notice counts against the recovery time",
      "43,200",
      "432",
      "7.2 hours",
      "100% minus the goal",
      "14.4",
      "2 hours 9 minutes",
      "data is current when published",
      "Fresh is not correct",
      "counts as bad",
      "recovery point",
      "Restore beside the live table",
      "per key and per day",
      "recorded end position",
      "every day touched by raw input from that start position",
      "not at the clock time of the recovery point",
      "a writer was missed",
      "stopping writers is the safety",
      "an insert can run alongside a delete",
      "a cutover run again stops at its own check",
      "Reopen",
      "provisional",
      "five minutes",
      "latest restorable time",
      "whole cluster",
      "archive_timeout",
      "off unless set",
      "1 day",
      "90 days",
      "fail-safe",
      "7 days",
      "30 days",
      "vacuum",
      "duplicates",
      "experimental",
      "watch a run, not the age of the data",
      "bad delete",
      "410 minutes",
    ]) expect(text.toLowerCase(), words).toContain(words.toLowerCase());
    expect(mdx()).not.toMatch(/```|scripts\/|\.py\b|as you saw|the run above|\breal\b|\bquiet(ly)?\b|the docs|its docs|<CodeCard|SELECT /i);
    expect(mdx().match(/^## /gm)!.length).toBeLessThanOrEqual(7);
    // The restore order is a numbered list, because the page says "restarts at the first step"; the glossary is folded.
    expect(mdx().match(/^[1-8]\. \*\*/gm)).toHaveLength(8);
    expect(mdx()).toContain('<Reveal label="Show the words used on this page">');
    // PA-2: no countdown phrase on the page; W2: the short form is spelled out.
    expect(text.replace(/<Cite id="[^"]*" \/>/g, "")).not.toMatch(/time (left|remaining)|\bSLO\b/i);
    // SP-4: the first paragraph under every h2 is one sentence.
    const openings = [...mdx().matchAll(/^## .+\r?\n\r?\n(.+)$/gm)].map((m) => m[1]);
    expect(openings).toHaveLength(mdx().match(/^## /gm)!.length);
    for (const opening of openings) expect([...new Intl.Segmenter("en", { granularity: "sentence" }).segment(opening)], opening).toHaveLength(1);
    // The first sentence names no tool (W1).
    expect(openings[0]).not.toMatch(/Snowflake|Delta|Postgre|Kafka|AWS|Airflow/);
  });

  it("gives five self-contained practice questions with the sheet's answers", () => {
    const practice = mdx().split('data-section="practice"')[1];
    expect(practice.match(/<Reveal question=/g)).toHaveLength(5);
    for (const words of ["20 minutes", "99%", "30 days", "300 bad minutes", "200", "432", "500", "1-hour window", "6 bad minutes", "burn is 10", "9 bad minutes", "15", "14:00 yesterday", "1 day of history", "rebuild", "02:09", "replay", "crashes", "duplicates"]) {
      expect(practice, words).toContain(words);
    }
    expect(practice).not.toMatch(/in the walk|as shown|above/i);
  });

  it("links to neighbouring pages that exist", () => {
    for (const slug of ["pipeline-observability-lineage", "freshness-volume-anomaly-checks", "source-target-reconciliation"]) {
      expect(mdx(), slug).toContain(`](/concepts/${slug}/)`);
      expect(pages.map((p) => p.slug), slug).toContain(slug);
    }
  });

  it("draws the idea board and a production board with each writer", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    for (const words of ["Objective", "Alert", "Restore"]) expect(panel(), words).toContain(words);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    const { nodes, edges } = arch[SLUG];
    for (const node of nodes) expect(screen.getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    for (const node of nodes) expect(node.job.length, node.name).toBeLessThanOrEqual(170);
    expect(nodes.length).toBeLessThanOrEqual(10);
    expect(edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual(
      // The app writes the database and the topic; the database writes backups and logs; the loader writes the raw copy and the
      // live table; the replay job reads the raw copy and writes the restored copy and, at cutover, the live table; the monitor reads it.
      ["app>appdb", "app>topic", "appdb>backups", "topic>loader", "loader>raw", "loader>live", "raw>replay", "replay>restored", "replay>live", "live>monitor"].sort(),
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


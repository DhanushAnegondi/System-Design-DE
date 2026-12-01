// B6 page parts: what the reader sees, against values worked out by hand from content/claims/b6.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/airflow-dag-run";
import { Catchup, Failures, FollowUps, RetryTime, TaskStates } from "@/components/stages/airflow-dag-run/data";
import { catchup, retryMinutes, rideDay, runLabels } from "@/components/stages/airflow-dag-run/rules";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "airflow-dag-run";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const body = () => document.body.textContent!;
const mdx = () => readFileSync(join(process.cwd(), "src/content/concepts/airflow-dag-run.mdx"), "utf-8");
const asked = () => [...document.querySelectorAll("[data-reveal] details")].map((d) => ({ question: d.querySelector("summary span")!.textContent!, answer: d.textContent! }));

describe("airflow dag run", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("labels the run at 9 March 00:00 by timetable, and both rules give ride day 8 March", () => {
    expect(runLabels("trigger", 9)).toEqual({ runAt: 9, start: 9, end: 9, logical: 9 });
    expect(runLabels("interval", 9)).toEqual({ runAt: 9, start: 8, end: 9, logical: 8 });
    expect(rideDay("trigger", runLabels("trigger", 9))).toBe(8);
    expect(rideDay("interval", runLabels("interval", 9))).toBe(8);
    // The trigger rule on a data-interval run reports the wrong day.
    expect(rideDay("trigger", runLabels("interval", 9))).toBe(7);
  });

  it("steps one run and moves its labels when the timetable changes", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="b6" trace={trace}>
        <StepControls playerId="b6" />
        {stage}
      </PlayerProvider>,
    );
    const read = (what: string) => container.querySelector(`[data-${what}]`)!.textContent;
    const now = () => [read("run"), read("interval"), read("logical"), read("ride"), read("tasks")];
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
    const waiting = "extract waitingload waitingtotals waitingreport waiting";
    const none = ["none yet", "none yet", "none yet", "not worked out", waiting];
    expect(now()).toEqual(none);
    next();
    expect(now()).toEqual(none);
    next();
    expect(now()).toEqual(["9 March 00:00", "none yet", "none yet", "not worked out", waiting]);
    next();
    expect(now().slice(1, 3)).toEqual(["9 March 00:00 to 9 March 00:00", "9 March"]);
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Data-interval timetable" })));
    expect(now().slice(0, 3)).toEqual(["9 March 00:00", "8 March 00:00 to 9 March 00:00", "8 March"]);
    next();
    expect(read("ride")).toBe("8 March");
    expect(read("rule")).toBe("the date of data_interval_start");
    next();
    expect(read("tasks")).toBe("extract successload successtotals successreport success");
    expect(body()).toMatch(/simulated/);
  });

  it("computes retry time and catchup rounds from the stated assumptions", () => {
    expect(retryMinutes(3, 10, 5)).toBe(55);
    expect(retryMinutes(2, 5, 5)).toBe(25);
    expect(catchup(72, 16, 10)).toEqual({ runs: 72, rounds: 5, minutes: 50 });
    render(<><RetryTime /><Catchup /></>);
    for (const words of ["Estimated, assuming", "4 x 10 + 3 x 5 = 55 minutes", "72 missed runs", "at least 5 rounds", "about 50 minutes", "`max_active_runs`".replaceAll("`", "")]) {
      expect(body(), words).toContain(words);
    }
  });

  it("shows at most five task states, four failures with notice and repair, and five follow-ups", () => {
    render(<TaskStates />);
    expect([...document.querySelectorAll("tbody tr td:first-child")].map((c) => c.textContent)).toEqual(["scheduled", "queued", "running", "up_for_retry", "upstream_failed"]);
    cleanup();
    render(<Failures />);
    expect(asked().map((f) => f.question)).toEqual(["The report shows the wrong day", "A pause leaves days with no run", "A green run hides a failure", "A task looks stuck as running"]);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/You notice: .+Repair: .+/);
    cleanup();
    render(<FollowUps />);
    expect(asked()).toHaveLength(5);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/Strong: .+Weak: .+/);
  });

  it("states the settings, the limits of the version design, and prints no code", () => {
    const text = mdx();
    for (const words of [
      "Airflow 3",
      "`catchup_by_default`",
      "`create_cron_data_intervals`",
      "`default_task_retries`",
      "`default_task_retry_delay`",
      "`execution_timeout`",
      "`upstream_failed`",
      "`all_done`",
      "dry run",
      "never rewritten",
      "input version",
      "can carry different versions",
      "can still load its older version",
      "we expect one run",
      "manual run",
    ]) expect(text, words).toContain(words);
    expect(text).not.toMatch(/```|scripts\/|\.py\b|as you saw|the run above|\breal\b|\bquiet(ly)?\b/i);
    expect(text.match(/^## /gm)!.length).toBeGreaterThan(0);
    expect(text.match(/^## /gm)!.length).toBeLessThanOrEqual(7);
  });

  it("expands Dag, cites each named setting and keeps the retry and repair promises narrow", () => {
    const text = mdx();
    for (const words of [
      "directed acyclic graph",
      "airflow--create-cron-data-intervals",
      "airflow--max-active-runs-per-dag",
      "since the last run",
      "a retried `load` with the first version puts the older rows back",
      "sends only if that stamp is its own version",
      "ride days 5 and 6 March, which are logical dates 6 and 7 March",
      "logical dates 2 and 3 June",
    ]) expect(text, words).toContain(words);
    render(<Failures />);
    expect(body()).toContain("All Runs (completed)");
  });

  it("gives six self-contained practice questions, each with its worked answer", () => {
    const practice = mdx().split('data-section="practice"')[1];
    expect(practice.match(/<Reveal question=/g)).toHaveLength(6);
    for (const words of ["20 minutes", "after 15 May 00:00", "13 May", "`c` is `upstream_failed`", "The run is success", "1 and 2 June", "3 x 5 + 2 x 5 = 25"]) {
      expect(practice, words).toContain(words);
    }
  });

  it("draws one report day and the production board with each real writer", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    for (const words of ["8 March", "9 March 00:00"]) expect(panel(), words).toContain(words);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    const { nodes, edges } = arch[SLUG];
    expect(nodes).toHaveLength(12);
    for (const node of nodes) expect(screen.getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    expect(edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual(
      ["airflow>alert", "airflow>extract", "airflow>report", "airflow>write", "api>db", "db>extract", "extract>raw", "raw>write", "repapi>finweb", "report>email", "wh>repapi", "wh>report", "write>wh"],
    );
    for (const node of nodes) expect(node.job.length, node.name).toBeLessThanOrEqual(170);
  });
});

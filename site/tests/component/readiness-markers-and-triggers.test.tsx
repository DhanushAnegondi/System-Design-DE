// P03 page parts: what the reader sees, against values worked out by hand from content/claims/p03.md.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { place } from "@/components/preview/layout";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/readiness-markers-and-triggers";
import {
  Checks, Deadline, EmptyNight, Estimate, HalfNight, MarkerFile, PracticeAnswer, PracticeRows, Stopped, Triggers,
} from "@/components/stages/readiness-markers-and-triggers/data";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "readiness-markers-and-triggers";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

/** Each body row of the named table as its cells' text. */
function rows(caption: string) {
  const table = screen.getByRole("table", { name: caption });
  return [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));
}
const body = () => document.body.textContent!;

/** Pick a way to start, then read its sentence at the start and after each of the six writer steps. */
function walk(choice: string) {
  const { trace, stage } = parts();
  const { container } = render(
    <PlayerProvider id="p03" trace={trace}>
      <StepControls playerId="p03" />
      {stage}
    </PlayerProvider>,
  );
  fireEvent.click(screen.getByRole("radio", { name: choice }));
  const said = () => container.querySelector("[data-said]")!.textContent!;
  const out = [said()];
  const files: number[] = [];
  expect(trace.steps).toHaveLength(6);
  for (let i = 0; i < 6; i++) {
    fireEvent.click(screen.getByRole("button", { name: "next" }));
    out.push(said());
    files.push(container.querySelectorAll("[data-file]").length);
  }
  expect(files).toEqual([1, 2, 2, 3, 4, 4]);
  return out;
}

describe("readiness markers and triggers", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("offers three ways to start", () => {
    render(
      <PlayerProvider id="p03" trace={parts().trace}>
        {parts().stage}
      </PlayerProvider>,
    );
    expect(screen.getAllByRole("radio").map((r) => r.textContent)).toEqual(["Fixed time", "Any file", "Marker"]);
  });

  it("shows what a clock start would read at each writer step", () => {
    expect(walk("Fixed time").map((s) => s.match(/(\d+) of 300/)![1])).toEqual(["0", "100", "150", "200", "300", "300", "300"]);
  });

  it("shows the any-file rule starting at the first file with 100 rows", () => {
    const said = walk("Any file");
    expect(said[0]).toContain("keeps waiting");
    expect(said.slice(1).every((s) => s.includes("100 of 300"))).toBe(true);
  });

  it("starts on the marker only at the last step, with all 300 rows", () => {
    const said = walk("Marker");
    expect(said.slice(0, 6).every((s) => s.includes("waits"))).toBe(true);
    expect(said[6]).toContain("300 rows");
    expect(said[6]).not.toContain("waits");
  });

  it("says the clock job read half the night without an error", () => {
    render(<HalfNight />);
    expect(body()).toContain("150 of 300 rows");
  });

  it("shows the marker listing each file with its count", () => {
    render(<MarkerFile />);
    for (const name of ["part-1.csv", "part-2.csv", "part-3.csv"]) expect(body()).toContain(name);
    expect(body()).toContain('"rows": 100');
    expect(body()).toContain("ad316967…");
    expect(body()).toContain("2026-11-20");
  });

  it("names the file and reason for each held batch", () => {
    render(<Checks />);
    expect(rows("Three damaged copies of a finished batch")).toEqual([
      ["part-3.csv removed", "held", "part-3.csv", "missing"],
      ["part-2.csv cut to 99 rows", "held", "part-2.csv", "row count"],
      ["one digit changed in part-1.csv", "held", "part-1.csv", "SHA-256"],
    ]);
  });

  it("shows an empty night as ready and the deadline as timed out", () => {
    render(<><EmptyNight /><Deadline /></>);
    expect(body()).toContain("ready with 0 rows");
    expect(body()).toContain("37 times from 02:00 to 05:00");
    expect(body()).toContain("timed_out");
  });

  it("treats a repeat as a duplicate and other content as a conflict", () => {
    render(<Triggers />);
    expect(rows("Triggers for one batch")).toEqual([
      ["first message", "done, 300 rows", "yes"],
      ["the same message again", "duplicate", "no"],
      ["marker with other content", "held, conflict", "no"],
    ]);
  });

  it("shows the rerun writing the same bytes and one done record", () => {
    render(<Stopped />);
    expect(rows("Stopped between the output and the done record")).toEqual([
      ["after the stop", "300", "7ecb725d…", "0"],
      ["after the next trigger", "300", "7ecb725d…", "1"],
    ]);
  });

  it("states its assumptions beside the estimated numbers", () => {
    render(<Estimate />);
    // 40 x 3 h = 120; 3 h / 5 min = 36 checks; 40 x 36 x 2 s / 3600 = 0.8.
    expect(body()).toMatch(/Estimated, assuming 40 waits of 3 hours/);
    expect(body()).toContain("120 slot-hours");
    expect(body()).toContain("about 0.8");
    expect(body()).toContain("36 checks");
  });

  it("supplies every practice value and the worked answer", () => {
    render(<PracticeRows />);
    expect(rows("Files in the order they are written")).toEqual([
      ["first", "120"],
      ["second", "80"],
      ["third", "100"],
    ]);
    cleanup();
    // 120 + 40 = 160 read; 300 - 160 = 140 missing; 20 x 2 = 40.
    render(<PracticeAnswer only="clock" />);
    expect(body()).toContain("160 rows");
    expect(body()).toContain("140 are missing");
    cleanup();
    render(<PracticeAnswer only="slots" />);
    expect(body()).toContain("40 slot-hours");
  });

  it("draws the three starts and the application parts", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    const open = (name: string) => act(() => void fireEvent.click(screen.getByRole("tab", { name })));
    expect(panel()).toContain("150 of 300");
    open("Any file");
    expect(panel()).toContain("100 of 300");
    open("Marker last");
    expect(panel()).toContain("300 rows");
    open("In production");
    expect(panel()).not.toContain("Not captured");
    for (const part of ["Partner export job", "Object storage", "Trigger function", "Workflow API", "Billing job", "Billing database", "Billing API", "Totals cache", "Operations web app", "Deadline check", "Alerting"]) {
      expect(screen.getAllByRole("button", { name: new RegExp(`^${part}`) }).length, part).toBeGreaterThan(0);
    }
  });

  it("connects every part, keeps a job between stores and no thread behind a box", () => {
    const topic = arch[SLUG];
    // One drawing, not islands.
    const reached = new Set([topic.nodes[0].id]);
    for (let grew = true; grew; ) {
      grew = false;
      for (const e of topic.edges) {
        if (reached.has(e.from) !== reached.has(e.to)) {
          reached.add(e.from).add(e.to);
          grew = true;
        }
      }
    }
    expect(reached.size).toBe(topic.nodes.length);
    const has = (from: string, to: string) => topic.edges.some((e) => e.from === from && e.to === to);
    expect([has("workflow", "job"), has("s3", "job"), has("db", "deadline")]).toEqual([true, true, true]);
    const stores = ["s3", "db", "cache"];
    expect(stores.every((id) => topic.nodes.some((n) => n.id === id))).toBe(true);
    expect(topic.edges.filter((e) => stores.includes(e.from) && stores.includes(e.to))).toEqual([]);
    for (const narrow of [false, true]) {
      const { boxes, edges } = place(topic, narrow);
      const behind: string[] = [];
      for (const { edge, curve } of edges) {
        for (let t = 0; t <= 1; t += 0.02) {
          const at = (i: 0 | 1) => (1 - t) ** 3 * curve[0][i] + 3 * (1 - t) ** 2 * t * curve[1][i] + 3 * (1 - t) * t ** 2 * curve[2][i] + t ** 3 * curve[3][i];
          const [x, y] = [at(0), at(1)];
          for (const [id, b] of Object.entries(boxes)) {
            if (id !== edge.from && id !== edge.to && x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) behind.push(`${edge.from}-${edge.to} behind ${id}`);
          }
        }
      }
      expect([...new Set(behind)], narrow ? "phone" : "wide").toEqual([]);
    }
  });
});

// B4 page parts: what the reader sees, against values worked out by hand from content/claims/b4.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/transformation-layers";
import * as data from "@/components/stages/transformation-layers/data";
import { RAW } from "@/components/stages/transformation-layers/scenes";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { stripSqlComments } from "@/lib/sql";
import { PlayerProvider } from "@/player/provider";

const SLUG = "transformation-layers";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const file = (...path: string[]) => readFileSync(join(process.cwd(), ...path), "utf-8").replace(/\r\n/g, "\n");
const mdx = () => file("src/content/concepts/transformation-layers.mdx");
const squash = (s: string) => s.replace(/\s+/g, "");
const lines = (el: Element) => [...el.querySelectorAll("li")].map((li) => li.textContent);
const tableRows = () => [...document.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("th,td")].map((c) => c.textContent).join(" | "));

/** The committed file's step, as the capture ran it. */
function committed(name: string, step: string) {
  const text = file("..", "sql", "patterns", "b4", name).split(`-- step: ${step}\n`)[1].split("-- step:")[0];
  return stripSqlComments(text).trim();
}

describe("transformation steps", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("reads the eight raw rows from the run's own schema", () => {
    expect(RAW.map((r) => `${r.row} ${r.ride} [${r.station}] [${r.fare}]`)).toEqual([
      "1 r1 [s1] [4.00]",
      "2 r2 [s1] [3,00]",
      "3 r3 [s2] [6.00]",
      "4 r4 [S2 ] [5.00]",
      "5 r1 [s1] [4.00]",
      "6 r5 [s9] [2.00]",
      "7 r6 [s2] [-3.00]",
      "8 r7 [s1] []",
    ]);
  });

  it("moves the rows through four steps and shows what each step keeps and sets aside", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="b4" trace={trace}>
        <StepControls playerId="b4" />
        {stage}
      </PlayerProvider>,
    );
    const counts = () => [...container.querySelectorAll("[data-count]")].map((e) => e.textContent).join(" ");
    const box = (n: number) => lines(container.querySelectorAll("[data-box]")[n]);
    expect(counts()).toBe("8 – – – –");
    expect([box(0).length, box(1).length]).toEqual([4, 4]);
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));

    next();
    expect(counts()).toBe("8 5 – – –");
    expect(box(1)).toEqual(["row 2: not a number", "row 7: below zero", "row 8: no fare"]);
    expect(box(0).length).toBe(5);
    next();
    expect(counts()).toBe("8 5 4 – –");
    expect(box(0)).toEqual(["r1 s1 4.00", "r3 s2 6.00", "r4 s2 5.00", "r5 s9 2.00"]);
    expect(box(1)).toEqual(["row 5: r1 again"]);
    next();
    expect(counts()).toBe("8 5 4 4 –");
    expect(box(0)).toEqual(["r1 Harbour 4.00", "r3 Market 6.00", "r4 Market 5.00", "r5 unknown 2.00"]);
    expect(box(1)).toEqual(["rows: 4 in, 4 out", "money: 17.00 in, 17.00 out"]);
    next();
    expect(counts()).toBe("8 5 4 4 3");
    expect(box(0)).toEqual(["Harbour: 1 ride, 4.00", "Market: 2 rides, 11.00", "unknown: 1 ride, 2.00"]);
    expect(box(1)).toEqual(["rides: 4 of 4 accepted", "money: 17.00 of 17.00"]);
  });

  it.each([
    ["ValidateSql", [["validate.sql", "create"]]],
    ["CleanSql", [["clean.sql", "create"]]],
    ["JoinSql", [["join.sql", "create"]]],
    ["AggregateSql", [["aggregate.sql", "create"]]],
    ["ChecksSql", [["checks.sql", "check"]]],
    ["PublishSql", [["publish.sql", "lock"], ["publish.sql", "copy"], ["publish.sql", "write"]]],
    ["NaiveSql", [["cases.sql", "naive_cast"]]],
  ] as const)("%s prints the statements the run used", (name, steps) => {
    const Card = data[name];
    const { container } = render(<Card />);
    const shown = [...container.querySelectorAll("[data-code-card] code")].map((c) => c.textContent).join("");
    expect(squash(shown)).toBe(squash(steps.map(([f, s]) => committed(f, s)).join("")));
  });

  it("shows the captured error, rejects, join outcomes and totals", () => {
    render(<data.NaiveError />);
    expect(document.body.textContent).toContain('invalid input syntax for type numeric: "3,00"');
    cleanup();
    render(<data.Rejected />);
    expect(tableRows()).toEqual(["2 | r2 | not a number", "7 | r6 | below zero", "8 | r7 | no fare"]);
    cleanup();
    render(<data.JoinOutcomes />);
    expect(tableRows()).toEqual(["Left join | 4 | 17.00", "Inner join | 3 | 15.00", "s2 listed twice | 6 | 28.00"]);
    cleanup();
    render(<data.Totals />);
    expect(tableRows()).toEqual(["Harbour | 1 | 4.00", "Market | 2 | 11.00", "unknown | 1 | 2.00"]);
    cleanup();
    render(<data.Held />);
    expect(document.body.textContent).toContain("9 = 3 rejected + 1 repeat + 2 held + 3 accepted");
    expect(document.body.textContent).toContain("13.00");
  });

  it("sizes the raw day by arithmetic from the stated assumptions", () => {
    render(<data.Sizing />);
    expect(document.body.textContent).toContain("2,000,000 raw rows a day of 200 bytes");
    expect(document.body.textContent).toContain("400 MB a day");
    expect(document.body.textContent).toContain("292 GB");
  });

  it("draws every writer on the production board, and the scheduler starts the extract and the job", () => {
    const board = arch[SLUG];
    const edge = board.edges.map((e) => `${e.from}>${e.to}`);
    expect(edge).toEqual(["app>api", "api>db", "db>extract", "extract>raw", "sched>extract", "sched>job", "raw>job", "job>report", "report>rapi", "rapi>fin", "job>alert"]);
    expect(board.edges.filter((e) => e.kind === "schedule").map((e) => `${e.from}>${e.to}`)).toEqual(["sched>extract", "sched>job"]);
    expect(Math.max(...board.nodes.map((n) => n.job.length))).toBeLessThanOrEqual(120);
  });

  it("keeps the section order and at most seven headings", () => {
    const ids = [...mdx().matchAll(/data-section="(\w+)"/g)].map((m) => m[1]);
    expect(ids).toEqual(["need", "flow", "size", "checks", "prod", "practice"]);
    expect(mdx().match(/^## /gm)!.length).toBeLessThanOrEqual(7);
    expect(mdx()).not.toMatch(/\b(quiet|quietly|real)\b/i);
  });
});

// G12 page parts: what the reader sees, against values worked out by hand from content/claims/g12.md and the DuckDB run
// in data/revenue-table-quality-gate. The printed SQL is compared with the committed files.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import parts from "@/components/stages/revenue-table-quality-gate";
import {
  DeadlineSql, DifferenceRows, DifferenceSql, FailedChecks, Faults, FirstLoad, GateSql, PublishSql, Response, Scale, SchemaSql, Size,
} from "@/components/stages/revenue-table-quality-gate/data";
import { CAPTIONS, FRAMES, trace } from "@/components/stages/revenue-table-quality-gate/scenes";
import { DEEP_DIVE } from "@/components/page/sources-deep-dive";
import { placeTiers } from "@/components/preview/layout";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "revenue-table-quality-gate";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

// Through a variable: Vite rewrites a `new URL` written in place into an asset address.
const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/questions/${SLUG}.mdx`);
const plain = () => page().replace(/<Cite [^>]*\/>/g, "").replace(/[`*]/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
const sqlFile = (name: string) => read(`../../../sql/${SLUG}/${name}.sql`);
const squash = (text: string) => text.replace(/\s+/g, "");
const noComments = (sql: string) => sql.replace(/^--.*\n/gm, "");

const cells = (name: RegExp) =>
  [...screen.getByRole("table", { name }).querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));

describe("revenue table quality gate", () => {
  it("is registered as a 25 minute docs question that cites only listed cards, in the body and in deep dive", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect([entry.kind, entry.evidence]).toEqual(["question", "docs"]);
    expect(entry.kind === "question" && entry.minutes).toBe(25);
    const used = [...page().matchAll(/<Cite id="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
    expect(used.length).toBeGreaterThanOrEqual(9);
    for (const id of used) expect(entry.cards, id).toContain(id);
    expect(DEEP_DIVE[SLUG]).toHaveLength(5);
    for (const [id] of DEEP_DIVE[SLUG]) expect(entry.cards, id).toContain(id);
  });

  it("prints each statement exactly as the committed file, without its comment lines", () => {
    for (const [name, Block] of [["schema", SchemaSql], ["gate", GateSql], ["publish", PublishSql], ["deadline", DeadlineSql], ["difference", DifferenceSql]] as const) {
      const { container } = render(<Block />);
      expect(squash(container.textContent!), name).toContain(squash(noComments(sqlFile(name))));
      cleanup();
    }
  });

  it("sets the ledger beside the first load that dropped the refunds", () => {
    render(<FirstLoad />);
    // 305 lines less 5 refunds; 300 x 420 = 126,000 against 123,900, which is 5 x 420 = 2,100 too high.
    expect(cells(/ledger and in the first load/)).toEqual([
      ["Lines", "305", "300"],
      ["Refunds", "5", "0"],
      ["Net, pence", "123,900", "126,000"],
      ["Off by, pence", "0", "2,100"],
    ]);
  });

  it("works out the window and the growth from the assumed inputs", () => {
    render(
      <>
        <Size />
        <Scale />
      </>,
    );
    // 01:00 to 06:00 is 300 minutes; floor(300 / 40) = 7; 2,000,000 x 420 = 840,000,000.
    expect(cells(/Estimated, assuming 2,000,000/).map((r) => r[1])).toEqual(["2,000,000", "40", "300", "7", "840,000,000"]);
    // Ten times: 20,000,000 lines, 400 minutes, no whole run, 8,400,000,000 stored in a bigint column by the run.
    expect(cells(/10 times the lines/)).toEqual([
      ["Lines a day", "2,000,000", "20,000,000"],
      ["Minutes for one run", "40", "400"],
      ["Whole runs by 06:00", "7", "0"],
      ["Pence in a day's total", "840,000,000", "8,400,000,000"],
    ]);
  });

  it("lists, for five faults, the checks the run found failing", () => {
    render(<FailedChecks />);
    expect(cells(/Which checks fail/)).toEqual([
      ["First load drops the 5 refunds", "missing_lines 5, control_totals 1"],
      ["Two amounts wrong, and they cancel", "changed_lines 2, sign_rule 1"],
      ["Manifest and load both one line short", "control_totals 1"],
      ["One line staged in the wrong currency", "changed_lines 1, control_totals 2"],
      ["One amount unknown", "changed_lines 1, sign_rule 1, control_totals 1"],
    ]);
  });

  it("shows what the approver sees, read with the published revision", () => {
    render(<DifferenceRows />);
    expect(cells(/approver sees/)).toEqual([["1", "GBP", "123,900", "123,480"]]);
  });

  it("gives each of six failures a way to notice and repair it, and five responses", () => {
    const { container } = render(
      <>
        <Faults />
        <Response />
      </>,
    );
    const rows = [...container.querySelectorAll("details")].map((d) => [d.querySelector("summary")!.textContent, ...[...d.querySelectorAll("p")].map((p) => p.textContent!)]);
    expect(rows).toHaveLength(6);
    for (const [what, notice, repair] of rows) {
      expect(what).toBeTruthy();
      expect(notice).toMatch(/^You notice: \S/);
      expect(repair).toMatch(/^Repair: \S/);
    }
    expect(rows[4][1]).toContain("control totals the gate matched");
    expect(rows[4][2]).toContain("only the build role inserts into staging");
    expect(cells(/What to do when/).map((r) => r[0])).toEqual([
      "The gate fails", "A fault is found", "06:00 passes unpublished", "Finance needs a number anyway", "A difference is found after publish",
    ]);
  });

  it("steps one day: refused, published, then restated only with an approval", () => {
    const rows = (box: string, at: number) => Object.fromEntries(FRAMES[at].rows[box as "billing"]);
    // Gate of attempt 1: the five refunds are missing, so missing_lines 5 and control_totals 1.
    expect(rows("attempt", 3).failing).toBe("missing_lines 5, control_totals 1");
    expect(rows("attempt", 3).results).toBe("6 of 6, 2 failing");
    // Refused: finance still sees no number and the revision stays at 0.
    expect(rows("finance", 4)["day state"]).toBe("not published");
    expect(rows("finance", 4).GBP).toBe("-");
    expect(rows("publish", 4)["six zero results"]).toBe("no");
    // Fix: attempt 2 has passed its gate and no publish has run for it yet, so the publish box is blank again.
    expect(rows("attempt", 5).results).toBe("6 of 6, 0 failing");
    expect(rows("publish", 5)).toEqual({ "six zero results": "-", "newer revision": "-", approval: "-" });
    expect(rows("finance", 6)).toEqual({ "day state": "revision 1", GBP: "305 lines, 123,900 pence" });
    // A correction waits for an approval and finance keeps revision 1.
    expect(rows("publish", 7).approval).toBe("none yet");
    expect(rows("finance", 7).GBP).toBe("305 lines, 123,900 pence");
    expect(rows("finance", 8)).toEqual({ "day state": "revision 2", GBP: "306 lines, 123,480 pence" });
    expect(rows("publish", 8).approval).toBe("names revision 1");
    expect(FRAMES).toHaveLength(trace.steps.length + 1);
    expect(trace.phases.map((p) => p.label)).toEqual(["Block", "Publish", "Restate"]);
    // MI-3: a caption is one sentence of at most 90 characters.
    for (const said of CAPTIONS) expect(said.length, said).toBeLessThanOrEqual(90);
  });

  it("steps the stage: the changed box takes the accent border, and a day opens as not published", () => {
    const { container } = render(<>{parts().top}</>);
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Interactive" })));
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
    const value = (box: string, term: string) =>
      [...container.querySelectorAll(`[data-box="${box}"] dt`)].find((dt) => dt.textContent === term)!.nextElementSibling!.textContent;
    const changed = () => [...container.querySelectorAll("[data-changed]")].map((n) => n.getAttribute("data-box"));
    expect(value("finance", "day state")).toBe("not published");
    expect(changed()).toEqual([]);
    for (let i = 0; i < 3; i++) next();
    expect(value("attempt", "failing")).toBe("missing_lines 5, control_totals 1");
    expect(changed()).toEqual(["attempt"]);
    expect(container.querySelector("[data-box=attempt]")!.className).toContain("border-accent");
    next();
    expect(value("finance", "day state")).toBe("not published");
    for (let i = 0; i < 4; i++) next();
    expect(value("finance", "GBP")).toBe("306 lines, 123,480 pence");
    expect(changed()).toEqual(["publish", "finance"]);
  });

  it("states each promise with its condition and names the settings", () => {
    const text = plain();
    for (const said of [
      "manifest", "control total", "revision", "attempt", "gate", "publish", "restate", "provisional", "126,000 pence", "123,900 pence", "5 refunds", "completed", "earlier days",
      "IS NOT TRUE", "ON CONFLICT DO NOTHING", "bigint", "integer", "2,147,483,647", "8,400,000,000", "numeric", "floating point", "Read Committed", "rechecks the whole condition",
      "names the revision it replaces", "replaces_revision", "same statement", "snapshot", "sent_at", "publish_id", "standard Snowflake table", "primary key is not enforced",
      "no override", "deadline check", "settlement file", "reviews", "under review", "no person has to confirm a zero", "ledger's control totals", "it is not there to make the total",
      "DuckDB", "parameters by name", "30 restatements", "8 regions", "about 50 minutes", "152", "write-audit-publish", "one-transaction form",
    ]) expect(text.toLowerCase(), said).toContain(said.toLowerCase());
    // A reused publish id would write a second notice, so the page says every call has its own.
    expect(text).toContain("Every publish call uses a new publish_id");
    expect(text).not.toMatch(/single writer|exactly.once guarantees|100% complete/i);
    expect(page()).not.toContain("```");
    expect(page()).not.toContain("<CodeCard");
    expect(page()).not.toMatch(/\bquiet|\breal\b|—|time left|the docs say|its docs/i);
  });

  it("gives self-contained practice with the sheet's answers and six follow-ups", () => {
    const text = plain();
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
    expect(page().match(/<Reveal question="Follow-up:/g)).toHaveLength(6);
    for (const said of ["changed_lines fails for 2 lines", "sign_rule for 1", "840 + 0 equals 420 + 420", "not published", "approval names revision 1", "Nothing is updated, deleted or inserted", "No, it could not see that file"]) {
      expect(text.toLowerCase(), said).toContain(said.toLowerCase());
    }
  });

  it("opens on the idea board and offers the production board last", () => {
    window.history.replaceState(null, "", "/?view=static");
    const { container } = render(<>{parts().top}</>);
    expect(container.textContent).toContain("Try it: press Next");
    const tabs = screen.getAllByRole("tab").map((t) => t.textContent);
    expect(tabs.at(-1)).toBe("In production");
    expect(tabs).toEqual(["One idea", "In production"]);
  });

  it("draws each writer of the sheet's board, with no DuckDB name", () => {
    const topic = arch[SLUG];
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    expect(topic.nodes).toHaveLength(9);
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(into("build")).toEqual(["ledger"]);
    expect(into("staging")).toEqual(["build"]);
    expect(into("gate")).toEqual(["ledger", "staging"]);
    expect(into("revenue")).toEqual(["approver", "gate", "publisher"]);
    expect(into("finance")).toEqual(["revenue"]);
    expect(into("watch")).toEqual(["revenue"]);
    expect(JSON.stringify(topic)).not.toMatch(/duckdb/i);
  });

  it.each([false, true])("crosses no wire with another, narrow=%s", (narrow) => {
    const topic = arch[SLUG];
    const lines = placeTiers(topic, narrow).edges.map(({ edge, points }) => ({ name: `${edge.from}>${edge.to}`, runs: points.slice(1).map((end, i) => [points[i], end] as const) }));
    expect(lines.length).toBe(topic.edges.length);
    // An upright run and a level run cross when each passes strictly inside the other's span.
    const between = (v: number, a: number, b: number) => v > Math.min(a, b) + 1 && v < Math.max(a, b) - 1;
    const crossed = lines.flatMap((a) =>
      lines.flatMap((b) =>
        a !== b && a.runs.some(([p, q]) => Math.abs(p[0] - q[0]) < 0.01 && b.runs.some(([r, s]) => Math.abs(r[1] - s[1]) < 0.01 && between(p[0], r[0], s[0]) && between(r[1], p[1], q[1])))
          ? [`${a.name} x ${b.name}`]
          : [],
      ),
    );
    expect(crossed, topic.slug).toEqual([]);
  });
});

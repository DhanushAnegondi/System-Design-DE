// P06 page parts: what the reader sees, against rows typed by hand from the claim sheet's batches (content/claims/p06.md).
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/late-data-into-closed-partitions";
import { Batches, Crash, Estimate, PracticeAnswer, PracticeRevisions } from "@/components/stages/late-data-into-closed-partitions/data";
import { RulePicker } from "@/components/stages/late-data-into-closed-partitions/rules";
import { arch } from "@/content/arch";
import { restated } from "@/content/arch/late-data-into-closed-partitions";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const slug = "late-data-into-closed-partitions";

function rows(caption: string | RegExp) {
  const table = screen.getByRole("table", { name: caption });
  return [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));
}

const pick = (name: string) => act(() => void fireEvent.click(screen.getByRole("radio", { name })));
const said = () => screen.getByRole("status").textContent!;

describe("P06 late data into closed partitions", () => {
  it("is registered as a pattern concept page", () => {
    const entry = pages.find((p) => p.slug === slug) as { kind: string; track?: string } | undefined;
    expect([entry?.kind, entry?.track]).toEqual(["concept", "patterns"]);
  });

  it("shows each day after each batch under the rule the reader picks", () => {
    render(<RulePicker />);
    const published = /Published rows per day/;
    // HI-1: no group of more than three choices, and one row per batch (MI-1).
    expect(screen.getAllByRole("radiogroup").map((g) => g.querySelectorAll("[role=radio]").length)).toEqual([2, 3]);
    cleanup();
    render(<Batches />);
    expect(rows("Three batches, one run each").map((r) => r.slice(0, 2))).toEqual([["B1", "07-01"], ["B2", "07-02"], ["B3", "07-03"]]);
    expect(rows("Three batches, one run each")[2][2]).toBe("r5 S1 07-03 3.0; r6 S3 07-01 9.0; r2 S2 07-01 4.0; r7 S3 07-02 5.0");
    cleanup();
    render(<RulePicker />);
    // Opens on reopen. Cells are "readings, highest temperature".
    expect(rows(published)).toEqual([["07-01", "2, 4.0", "2, 4.0", "3, 9.0"], ["07-02", "none", "2, 4.5", "3, 5.0"], ["07-03", "none", "none", "1, 3.0"]]);
    pick("Drop");
    expect(rows(published)).toEqual([["07-01", "2, 4.0", "2, 4.0", "2, 4.0"], ["07-02", "none", "2, 4.5", "2, 4.5"], ["07-03", "none", "none", "1, 3.0"]]);
    expect(said()).toContain("r6 and r7");
    pick("Look back 1 day");
    expect(rows(published)).toEqual([["07-01", "2, 4.0", "2, 4.0", "2, 4.0"], ["07-02", "none", "2, 4.5", "3, 5.0"], ["07-03", "none", "none", "1, 3.0"]]);
    expect(said()).toContain("3 readings in raw");
    pick("Keep revisions");
    expect(screen.queryByRole("radio", { name: "Drop" })).toBeNull();
    expect(rows(published)).toEqual([
      ["07-01", "rev 1: 2, 4.0", "rev 1: 2, 4.0", "rev 1: 2, 4.0; rev 2: 3, 9.0"],
      ["07-02", "none", "rev 1: 2, 4.5", "rev 1: 2, 4.5; rev 2: 3, 5.0"],
      ["07-03", "none", "none", "rev 1: 1, 3.0"],
    ]);
  });

  it("walks batch three: new raw rows show before the new totals, and a resend changes nothing", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="p06" trace={trace}>
        <StepControls playerId="p06" />
        {stage}
      </PlayerProvider>,
    );
    const days = () => [...container.querySelectorAll("[data-day]")].map((g) => g.textContent);
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
    const row = (day: string, raw: number, shown: string) => `${day}raw ${raw}published ${shown}`;
    const old = [row("07-01", 2, "2, 4.0"), row("07-02", 2, "2, 4.5"), row("07-03", 0, "none")];
    const appended = [row("07-01", 3, "2, 4.0"), row("07-02", 3, "2, 4.5"), row("07-03", 1, "none")];
    const replaced = [row("07-01", 3, "3, 9.0"), row("07-02", 3, "3, 5.0"), row("07-03", 1, "1, 3.0")];
    expect(days()).toEqual(old);
    next(); // the batch arrives
    expect(days()).toEqual(old);
    next();
    expect(days()).toEqual(appended);
    next();
    expect(days()).toEqual(replaced);
    next();
    expect(days()).toEqual(replaced);
    expect(container.querySelector("[data-said]")!.textContent).toContain("nothing appended");
  });

  it("shows that taking days from the appended rows leaves the totals old and 07-03 missing", () => {
    render(<Crash />);
    expect(rows(/After a crash/)).toEqual([
      ["after the crash", "2, 4.0", "2, 4.5", "none"],
      ["retry: days from the whole batch", "3, 9.0", "3, 5.0", "1, 3.0"],
      ["retry: days from new rows only", "2, 4.0", "2, 4.5", "none"],
    ]);
  });

  it("states the estimate from assumed inputs, computed by hand here", () => {
    const { container } = render(<Estimate />);
    const day = 10_000 * 24 * 60;
    const text = container.textContent!;
    expect(text).toContain("Estimated");
    for (const n of [day, 30 * day, 3 * day * 24, 3.5 * day * 24]) expect(text).toContain(n.toLocaleString("en-US"));
  });

  it("answers the practice batches and the follow-on batch", () => {
    render(<PracticeAnswer />);
    expect(rows(/after B3/)).toEqual([
      ["drop", "2, 4.0", "2, 4.5", "1, 3.0"],
      ["look back 1 day", "2, 4.0", "3, 5.0", "1, 3.0"],
      ["reopen", "3, 9.0", "3, 5.0", "1, 3.0"],
    ]);
    cleanup();
    render(<PracticeRevisions />);
    expect(rows(/Revision table/)).toEqual([
      ["07-01", "1", "2", "4.0"],
      ["07-01", "2", "3", "9.0"],
      ["07-02", "1", "2", "4.5"],
      ["07-02", "2", "3", "5.0"],
      ["07-03", "1", "1", "3.0"],
    ]);
  });

  it("draws the boards, and every load on the production board has a job at one end", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    const open = (name: string) => act(() => void fireEvent.click(screen.getByRole("tab", { name })));
    open("After a restatement");
    for (const writer of ["Summary job", "Rollup job", "Cache refresh job", "Monitoring job", "Reporting API"]) expect(panel()).toContain(writer);
    open("In production");
    expect(panel()).not.toContain("Not captured");
    for (const part of ["Fridge sensors", "Ingest API", "Queue", "Reporting API", "Day cache", "Manager web app"]) expect(panel()).toContain(part);
    // Writers: the sensor devices, the function, the jobs and the reporting API.
    const jobs = new Set(["sensors", "ingest", "landing", "rawload", "summary", "api"]);
    const data = arch[slug].edges.filter((e) => e.kind === "data");
    expect(data.length).toBeGreaterThan(0);
    for (const e of data) expect(jobs.has(e.from) || jobs.has(e.to), `${e.from}>${e.to}`).toBe(true);
  });

  it("keeps the page to seven second-level headings with the two the template adds", () => {
    const text = readFileSync(join(process.cwd(), "src/content/concepts", `${slug}.mdx`), "utf8");
    expect(text.match(/^## /gm)!.length).toBeLessThanOrEqual(5);
    expect(text).not.toContain("not captured");
  });
});

describe("P06 batch 5 review fixes", () => {
  const edges = (topic: typeof restated) => topic.edges.map((e) => `${e.from}>${e.to}`);

  it("F11: every restated-day handoff has its writer, store and reader, and no scheduler is claimed", () => {
    expect(edges(restated)).toEqual(expect.arrayContaining(["summary>restated", "restated>rollup", "daily>rollup", "rollup>monthly", "restated>refresh", "refresh>cache", "restated>monitor", "monitor>person", "restated>api", "daily>api", "api>cache", "api>web"]));
    expect(edges(arch[slug])).toEqual(expect.arrayContaining(["summary>restated", "restated>api"]));
    expect(arch[slug].scale).not.toMatch(/scheduler/i);
    expect(restated.scale).toContain("pending row before it publishes");
    render(<>{parts().boards}</>);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "After a restatement" })));
    const panel = document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!;
    for (const name of ["restated_days", "Monthly table", "Day cache", "Store manager"]) expect(panel.textContent).toContain(name);
  });

  it("F12: words the Spark, Flink and Airflow behaviour no wider than their docs", () => {
    const page = readFileSync(join(process.cwd(), "src/content/concepts", `${slug}.mdx`), "utf8");
    for (const piece of ["greatest event time Spark has processed", "Data less than the delay behind it is guaranteed", "may or may not be aggregated", "passed the end of that window", "`EventTimeTrigger`", "runs that instance again", "if its code reads the day from the Dag run's data interval"]) {
      expect(page).toContain(piece);
    }
  });
});

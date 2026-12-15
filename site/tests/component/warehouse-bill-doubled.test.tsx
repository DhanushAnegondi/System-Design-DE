// G8 page parts against values worked out by hand from content/claims/g8.md.
// Arithmetic: warehouses 1 + 12 + 14 = 27 and 1 + 40 + 14 = 55, serverless 0.5 + 0.5 = 1, totals 28 and 56. TRANSFORM_WH is Large
// (8 an hour): 12 / 8 = 1.5 hours and 40 / 8 = 5.0. Tags 4.0 + 2.5 + 1.5 + 3.1 = 11.1 and 18.0 + 10.5 + 7.5 + 3.1 = 39.1, so idle
// is 0.9 both days. The rise 14 + 8 + 6 = 28. The whole days 12 to 29 November are 18: 18 x 28 = 504 credits, x $3 = $1,512. November
// counts the partial 30th too: 11 x 28 + 19 x 56 = 1,372 against 30 x 28 = 840, 63% more, and 1,372 - 840 = 532 = 504 + 28.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import parts from "@/components/stages/warehouse-bill-doubled";
import { Bands, Blast, Causes, Faults, FirstLook, Tags, Ways } from "@/components/stages/warehouse-bill-doubled/data";
import { BOXES, FRAMES, TOTAL, HOURS, IDLE, ATTRIBUTED, TAG_RISE, EXTRA, EXTRA_COST, NOVEMBER, NOVEMBER_BASELINE, NOVEMBER_MORE, band, trace } from "@/components/stages/warehouse-bill-doubled/scenes";
import { DEEP_DIVE } from "@/components/page/sources-deep-dive";
import { placeTiers } from "@/components/preview/layout";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "warehouse-bill-doubled";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

// Through a variable: Vite rewrites a `new URL` written in place into an asset address.
const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/questions/${SLUG}.mdx`);
const plain = () => page().replace(/<Cite [^>]*\/>/g, "").replace(/[`*]/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");

const cells = (name: RegExp) =>
  [...screen.getByRole("table", { name }).querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim().replace(/,/g, "")));

describe("warehouse bill doubled", () => {
  it("is registered as a 20 minute troubleshooting page that cites only listed cards, in the body and in deep dive", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect([entry.kind, entry.evidence]).toEqual(["troubleshooting", "docs"]);
    expect(entry.kind === "troubleshooting" && entry.minutes).toBe(20);
    const used = [...page().matchAll(/<Cite id="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
    expect(used.length).toBeGreaterThan(50);
    for (const id of used) expect(entry.cards, id).toContain(id);
    // Every listed card backs a sentence of the page.
    for (const id of entry.cards) expect(used, id).toContain(id);
    expect(DEEP_DIVE[SLUG].length).toBeGreaterThan(3);
    expect(DEEP_DIVE[SLUG].length).toBeLessThanOrEqual(10);
    for (const [id] of DEEP_DIVE[SLUG]) expect(entry.cards, id).toContain(id);
  });

  it("computes every figure from the typed readings", () => {
    expect(TOTAL).toEqual([28, 56]);
    expect(HOURS).toEqual([1.5, 5]);
    expect(ATTRIBUTED).toEqual([11.1, 39.1]);
    expect(IDLE).toEqual([0.9, 0.9]);
    expect(TAG_RISE).toEqual([["fct_rides", 14], ["fct_payments", 8], ["fct_station_hours", 6]]);
    expect(TAG_RISE.reduce((n, [, r]) => n + r, 0)).toBe(TOTAL[1] - TOTAL[0]);
    expect([EXTRA, EXTRA_COST, NOVEMBER, NOVEMBER_BASELINE, NOVEMBER_MORE]).toEqual([504, 1512, 1372, 840, 63]);
    // The sums of the page's own text: November is the whole days plus the partial 30th.
    expect(NOVEMBER - NOVEMBER_BASELINE).toBe(EXTRA + TOTAL[1] - TOTAL[0]);
    expect([band(1.5), band(4), band(2.5), band(28)]).toEqual(["1.35 to 1.65", "3.6 to 4.4", "2.25 to 2.75", "25.2 to 30.8"]);
  });

  it("computes the extra spend from the assumed price", () => {
    render(<Blast />);
    expect(cells(/Size estimate, assuming \$3.00 a credit/)).toEqual([
      ["Extra credits a day", "28.0 (56.0 - 28.0)"],
      ["Whole days 12 to 29 November", "18"],
      ["Extra credits so far", "504 (18 x 28.0)"],
      ["Extra cost so far", "$1512 (504 x $3.00)"],
    ]);
    // The 30th is a partial day, so the page names it once and counts it only in November's total.
    expect(page()).toContain("The night of 30 November has already run and adds another 28.0 extra credits, provisional until the views catch up.");
  });

  it("shows the five readings in order, labelled as simulated, with idle and hours worked out", () => {
    const { container } = render(<FirstLook />);
    expect(container.querySelector("[data-simulated]")).toBeTruthy();
    const rows = cells(/Readings for 11 and 29 November/);
    expect(rows).toHaveLength(5);
    // cells() drops commas.
    expect(rows).toEqual([
      ["By service", "warehouses 27.0 to 55.0 serverless 1.0 to 1.0"],
      ["By warehouse", "LOAD_WH 1.0 to 1.0 TRANSFORM_WH 12.0 to 40.0 BI_WH 14.0 to 14.0"],
      ["Rate: size and generation", "Large Gen1 one cluster on both days"],
      ["Idle: compute credits minus attributed", "12.0 - 11.1 = 0.9 then 40.0 - 39.1 = 0.9"],
      ["Hours: credits / 8 an hour", "12.0 / 8 = 1.5 then 40.0 / 8 = 5.0"],
    ]);
  });
  it("names the three models from the tags, whose rises add up to the whole rise", () => {
    const { container } = render(<Tags />);
    // SC-7: the hand-typed readings carry the label, as the readings table above does.
    expect(container.querySelector("[data-simulated]")).toBeTruthy();
    expect(cells(/Attributed credits per query tag/)).toEqual([
      ["fct_rides", "4.0 to 18.0 (+14.0)"],
      ["fct_payments", "2.5 to 10.5 (+8.0)"],
      ["fct_station_hours", "1.5 to 7.5 (+6.0)"],
      ["17 other models and the default tag", "3.1 to 3.1 (0.0)"],
    ]);
  });

  it("ranks six causes, four ways out, five pass bands and six failures, none of them too wide", () => {
    const { container } = render(
      <>
        <Causes />
        <Ways />
        <Bands />
        <Faults />
      </>,
    );
    const four = cells(/Four causes/);
    const two = cells(/Two causes/);
    expect(four.map((r) => r[0].split(":")[0])).toEqual(["Hours", "Rate", "Clusters", "Idle"]);
    expect(two.map((r) => r[0].split(":")[0])).toEqual(["Serverless spend", "A price or plan change"]);
    // A view costs nothing: only a materialized view is serverless spend.
    expect(two[0][1]).toBe("credits per service type: clustering a materialized view Snowpipe a task"); // cells() drops commas
    expect(four.map((r) => r[2])).toEqual(["yes: three tags hours 1.5 to 5.0", "no: Large Gen1 on both days", "no: one cluster", "no: 0.9 and 0.9"]);
    expect(two.map((r) => r[2])).toEqual(["no: 1.0 and 1.0", "no: credits doubled"]);
    expect(cells(/Four ways out/).map((r) => r[0])).toEqual(["Remove the cause (the flag)", "Shrink the warehouse", "Suspend or cap with a monitor", "Shorten auto-suspend"]);
    expect(cells(/Four ways out/)[3][2]).toContain("remove or slow the poll first");
    expect(cells(/Pass bands/)).toEqual([
      ["TRANSFORM_WH hours", "1.5", "1.35 to 1.65"],
      ["fct_rides credits", "4.0", "3.6 to 4.4"],
      ["fct_payments credits", "2.5", "2.25 to 2.75"],
      ["fct_station_hours credits", "1.5", "1.35 to 1.65"],
      ["Daily credits all services", "28.0", "25.2 to 30.8"],
    ]);
    // MI-1 and the phone: at most five rows and four columns in a table.
    const tables = [...container.querySelectorAll("table")];
    expect(tables).toHaveLength(4);
    for (const table of tables) {
      expect(table.querySelectorAll("tbody tr").length).toBeLessThanOrEqual(5);
      expect(table.querySelectorAll("thead th").length).toBeLessThanOrEqual(4);
    }
    const rows = [...container.querySelectorAll("details")].map((d) => [d.querySelector("summary")!.textContent, ...[...d.querySelectorAll("p")].map((p) => p.textContent!)]);
    expect(rows).toHaveLength(6);
    for (const [what, notice, repair] of rows) {
      expect(what).toBeTruthy();
      expect(notice).toMatch(/^You notice: \S/);
      expect(repair).toMatch(/^Repair: \S/);
    }
    // The Reveal repeats its label for assistive tools, so the summary text holds it twice.
    expect(rows[3][0]).toContain("A monitor set to suspend stops the build");
    expect(rows[2][2]).toContain("the model setting overrides the flag");
    expect(rows[4][2]).toContain("Warehouse layout and pruning");
    expect(container.querySelector("a[href*='warehouse-storage-pruning']")).toBeTruthy();
  });

  it("walks the incident in order: symptom, hold, look, cause, repair, proof", () => {
    expect(trace.steps.map((s) => s.title)).toEqual(["Symptom", "Hold", "Look", "Cause", "Repair", "Proof"]);
    expect(trace.phases.map((p) => p.label)).toEqual(["Hold", "Find", "Repair"]);
    expect(BOXES.map((b) => b.id)).toEqual(["bill", "hold", "look", "cause", "repair", "proof"]);
    const at = (n: number, box: (typeof BOXES)[number]["id"]) => FRAMES[n].rows[box].map(([, v]) => v);
    expect(at(1, "bill")).toEqual(["28.0", "56.0", "-"]);
    // The hold marks monitors on Notify and suspends nothing.
    expect(at(2, "hold")).toEqual(["Notify, Daily", "nothing", "a budget", "frozen"]);
    expect(at(2, "bill")).toEqual(at(1, "bill"));
    expect(at(3, "look")).toEqual(["warehouses, not serverless", "TRANSFORM_WH 12.0 to 40.0", "Large, Gen1; 0.9 and 0.9", "1.5 to 5.0, 3.5 more", "three models, +28.0"]);
    expect(at(4, "cause")).toEqual(["found, full rebuilds", "ruled out", "ruled out", "ruled out", "ruled out", "ruled out"]);
    expect(at(5, "repair")).toEqual(["a variable, false", "flag removed", "one named job"]);
    expect(at(5, "bill")).toEqual(at(4, "bill"));
    expect(at(6, "bill")).toEqual(["28.0", "56.0", "28.0 and 28.0"]);
    expect(at(6, "proof")).toEqual(["1.5, band 1.35 to 1.65", "4.0, band 3.6 to 4.4", "match the source at each grain", "no longer provisional"]);
    // The box rows keep their count in every frame, so a step changes values and never the height.
    for (const box of BOXES) {
      const counts = new Set(FRAMES.map((f) => f.rows[box.id].length));
      expect(counts.size, box.id).toBe(1);
      expect(FRAMES[0].rows[box.id].every(([, v]) => v === "-"), box.id).toBe(true);
    }
    // A box that changes at a step carries the accent border, and only that one.
    expect(FRAMES.map((f) => f.focus)).toEqual([[], ["bill"], ["hold"], ["look"], ["cause"], ["repair"], ["bill", "proof"]]);
    expect(trace.steps.length).toBeGreaterThan(0);
    for (const step of trace.steps) expect(step.caption.length, step.caption).toBeLessThanOrEqual(90);
    expect(trace.steps[2].caption).toBe("Only TRANSFORM_WH moved, at the same rate: 1.5 hours became 5.0.");
  });

  it("steps the stage, marks what changed, keeps a least box height and labels the rows as simulated", () => {
    const { container } = render(<>{parts().top}</>);
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Interactive" })));
    expect(container.querySelector("[data-simulated]")).toBeTruthy();
    const boxes = [...container.querySelectorAll("[data-box]")];
    expect(boxes.map((b) => b.getAttribute("data-box"))).toEqual(["bill", "hold", "look", "cause", "repair", "proof"]);
    for (const box of boxes) expect(box.className, box.getAttribute("data-box")!).toMatch(/min-h-\[5\.5rem\].*sm:min-h-\[4\.5rem\]/);
    // globals.css:37 is unlayered, so only the important form lowers the scroll margin to the 128 px bar (design OPEN 17).
    // And lg:scroll-mt-0 keeps the first step from scrolling the page up under the header's own scroll padding.
    for (const box of boxes) expect(box.className, box.getAttribute("data-box")!).toContain("sm:scroll-mb-34!");
    for (const box of boxes) expect(box.className, box.getAttribute("data-box")!).toContain("lg:scroll-mt-0");
    const value = (box: string) => [...container.querySelectorAll(`[data-box=${box}] dd`)].map((dd) => dd.textContent);
    const changed = () => [...container.querySelectorAll("[data-changed]")].map((b) => b.getAttribute("data-box"));
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
    // jsdom has no scrollIntoView: a step that changes a box brings the last changed box into view, and step 0 does not.
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    expect(value("bill")).toEqual(["-", "-", "-"]);
    expect(changed()).toEqual([]);
    expect(scroll).not.toHaveBeenCalled();
    next();
    expect(scroll).toHaveBeenCalledTimes(1);
    expect(scroll.mock.instances[0]).toBe(container.querySelector("[data-box=bill]"));
    expect(scroll).toHaveBeenCalledWith({ block: "nearest" });
    expect(value("bill")).toEqual(["28.0", "56.0", "-"]);
    next();
    expect(value("hold")).toEqual(["Notify, Daily", "nothing", "a budget", "frozen"]);
    expect(changed()).toEqual(["hold"]);
    for (let i = 0; i < 4; i++) next();
    expect(value("proof")).toEqual(["1.5, band 1.35 to 1.65", "4.0, band 3.6 to 4.4", "match the source at each grain", "no longer provisional"]);
    expect(changed()).toEqual(["bill", "proof"]);
    expect(scroll.mock.instances.at(-1)).toBe(container.querySelector("[data-box=proof]"));
    // @ts-expect-error jsdom defines none, so the stub is removed again.
    delete Element.prototype.scrollIntoView;
  });

  it("states each promise with its condition and gives the numbers", () => {
    const text = plain();
    for (const said of [
      "Notify sends a notification and does nothing to the warehouse", "Notifications are off by default", "Do not set a monitor to suspend", "Suspend Immediately cancels the statements running at that moment",
      "cannot resume until the next interval starts, the quota or the threshold is raised, or the monitor is removed", "Only the ACCOUNTADMIN role creates a monitor", "one monitor below the account level",
      "budget", "told at the hold", "two whole nights are back within 10% of the baseline", "provisional", "the usage views keep one year", "ignore the daily 10% cloud services adjustment",
      "The warehouses in this incident are first-generation (Gen1)", "X-Small 1, Small 2, Medium 4, Large 8 and X-Large 16", "default to Gen2 where the region and size support it", "60-second minimum", "bills its size times the clusters running", "the rate, running hours, clusters and starts",
      "a UTC day", "9 hours or more after it ends", "A partial day is never compared with a full one", "up to 180 minutes", "Queries of about 100 milliseconds or less", "split by resource use",
      "14.0 + 8.0 + 6.0 = 28.0", "30 minutes on 11 November and 135 minutes on 29 November", "24 times the bytes", "11 November at 17:40", "nobody removed it", "the first day of the rise",
      "the rebuild the column change needed ran on 12 November, so none is due now", "incremental with a 3-day window", "The other 17 are not, so their credits did not move", "A fixed false would also block a wanted rebuild",
      "by name, as its own job that sets the variable", "A crash between the two deploys leaves a safe state", "stay as billed", "never by the account total", "one per station and hour with rides", "never reaches a threshold",
      "above 125% of the baseline", "reopens the incident", "trailing 7-day median", "a median of 40", "only the proof closes it", "36.0 / 8 = 4.5 hours", "45.5 hours", "360 credits a night", "$1,080",
      "1,372 credits against 840", "63% more", "$2,520", "not currency", "USAGE_IN_CURRENCY_DAILY",
    ]) expect(text, said).toContain(said);
    // The hold comes before any diagnosis, and who is told and when data is back are said once in the first section.
    expect(text.indexOf("Hold first")).toBeLessThan(text.indexOf("What the on-call person reads"));
    expect(text).not.toMatch(/simulat|captured|time left|F5|batch-elt/i);
    expect(page()).not.toContain("```");
    expect(page()).not.toContain("<CodeCard");
    expect(page()).not.toMatch(/\bquiet|\breal\b|—|its docs|the docs say|\r/i);
  });

  it("opens each section with one sentence and never repeats a sentence", () => {
    const lines = page().split("\n");
    const openings = lines.flatMap((line, i) => {
      if (!/^<h2 /.test(line)) return [];
      const next = lines.slice(i + 1).find((l) => l.trim());
      return next && !next.startsWith("<") ? [next] : [];
    });
    expect(openings.length).toBeGreaterThan(4);
    const sentences = (s: string) => [...new Intl.Segmenter("en", { granularity: "sentence" }).segment(s.trim())].map((x) => x.segment.trim());
    for (const opening of openings) expect(sentences(opening.replace(/<Cite [^>]*\/>/g, "")), opening).toHaveLength(1);
    const all = sentences(plain().replace(/<[^>]+>/g, " ")).filter((s) => s.length >= 40);
    expect(all.length).toBeGreaterThan(50);
    const seen = new Set<string>();
    const repeated = all.filter((s) => (seen.has(s) ? true : (seen.add(s), false)));
    expect(repeated).toEqual([]);
  });

  it("has the six headings of an incident before Practice", () => {
    const h2 = [...page().matchAll(/<h2 id="[^"]+">([^<]+)<\/h2>/g)].map((m) => m[1]);
    expect(h2).toEqual(["Symptom", "Where it breaks", "First look", "Find the cause", "Repair and prove", "Stop it recurring", "Practice"]);
    const ids = [...page().matchAll(/data-section="(\w+)"/g)].map((m) => m[1]);
    expect(ids).toEqual(["req", "size", "arch", "model", "transform", "quality", "observe", "resilience", "scale", "practice"]);
  });

  it("gives self-contained practice with the sheet's answers and four follow-ups", () => {
    const text = plain();
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
    expect(page().match(/<Reveal question="Follow-up:/g)).toHaveLength(4);
    for (const said of [
      "24 x 2 = 48 credits", "204 x 60 = 12,240 seconds", "at least 20.8 credits", "Removing the poll leaves 14", "from 14 to 28 credits", "2 x 3 x 7 = 42 credits", "against 14 with one cluster",
      "We cannot tell yet", "up to 180 minutes", "09:00 UTC the next morning", "the invoice is the authority", "at these Gen1 rates, going up one size pays off only if the time more than halves", "Suspend Immediately cancels statements",
    ]) expect(text.toLowerCase(), said).toContain(said.toLowerCase());
    // Each question states its own sizes: no "same assumptions" and no "as above".
    expect(text).not.toMatch(/in the run above|as you saw|same assumptions|\.py|\.sql/);
    // The first three give the rate of the size they use.
    for (const stated of ["BI_WH is Small, which is 2 credits an hour", "Small is 2 credits an hour and Medium is 4", "BI_WH is Small (2 credits an hour) on Enterprise Edition"]) expect(page(), stated).toContain(stated);
  });

  it("opens on the idea board and offers the production board with the failing part marked", () => {
    window.history.replaceState(null, "", "/?view=static");
    const { container } = render(<>{parts().top}</>);
    expect(container.textContent).toContain("Try it: press Next");
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["One idea", "In production"]);
    const tab = screen.getByRole("tab", { name: "In production" });
    act(() => void fireEvent.click(tab));
    const panel = document.getElementById(tab.getAttribute("aria-controls")!)!;
    expect(within(panel).getByTestId("board-wide").querySelectorAll("path[data-wire]").length).toBe(arch[SLUG].edges.length);
    // The caption under the board says something the lead line above it does not (design OPEN 15).
    const lead = "rebuilds three models in full, so the Large warehouse runs 3.5 hours longer";
    expect(arch[SLUG].scale).toContain(lead);
    expect(panel.textContent!.split(lead).length - 1).toBeLessThanOrEqual(1);
    // The fail tone marks the nightly build job and nothing else, in both drawings.
    for (const id of ["board-wide", "board-narrow"]) expect([...within(panel).getByTestId(id).querySelectorAll("[data-failing]")].map((n) => n.getAttribute("aria-label"))).toEqual(["Nightly build job, its command rebuilds in full"]);
  });

  it("draws each writer of the sheet's board", () => {
    const topic = arch[SLUG];
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    expect(topic.nodes).toHaveLength(8);
    // The monitors' name fits two lines inside the Watch tier.
    expect(topic.nodes.find((n) => n.id === "monitors")!.name).toBe("Monitors and budget");
    expect(topic.nodes.find((n) => n.id === "views")!.job).toContain("from 45 minutes to 8 hours");
    expect(topic.nodes.filter((n) => n.failing).map((n) => n.id)).toEqual(["job"]);
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => `${e.from}:${e.kind}`).sort();
    // The job repository is the only writer of the command, and the nightly job the only one that runs dbt on the warehouse.
    expect(into("job")).toEqual(["jobrepo:control"]);
    expect(into("tw")).toEqual(["infra:control", "job:data"]);
    // Snowflake's usage reaches the views from the warehouse; the infrastructure job writes the monitors.
    expect(into("views")).toEqual(["tw:data"]);
    expect(into("monitors")).toEqual(["infra:control", "tw:data"]);
    expect(into("oncall")).toEqual(["monitors:control", "views:data"]);
    expect(into("finance")).toEqual(["monitors:control"]);
    // The infrastructure job reads nothing from the run or the watch tiers, and no monitor suspends anything.
    expect(into("infra")).toEqual([]);
    expect(JSON.stringify(topic.nodes)).not.toMatch(/suspends the|duckdb/i);
  });

  it.each([false, true])("crosses no wire and merges no two arrowheads, narrow=%s", (narrow) => {
    const topic = arch[SLUG];
    const placed = placeTiers(topic, narrow).edges;
    const lines = placed.map(({ edge, points }) => ({ name: `${edge.from}>${edge.to}`, runs: points.slice(1).map((end, i) => [points[i], end] as const) }));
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
    expect(crossed).toEqual([]);
    // Two arrows into one node end at points apart.
    const ends = placed.map(({ edge, points }) => ({ to: edge.to, end: points.at(-1)! }));
    const shared = ends.flatMap((a, i) => ends.slice(i + 1).filter((b) => b.to === a.to && Math.hypot(a.end[0] - b.end[0], a.end[1] - b.end[1]) < 6).map(() => a.to));
    expect(shared).toEqual([]);
  });
});

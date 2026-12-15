// G15 page parts against values worked out by hand from content/claims/g15.md. Nothing is run: every credit, dollar and clock is
// arithmetic from assumed inputs, the stage is a simulation of the sheet's night, and the tables are the sheet's choices.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import parts from "@/components/stages/data-platform-for-new-company";
import * as data from "@/components/stages/data-platform-for-new-company/data";
import { billedTb, clock, dollars, feedCredits, monthlyCredits, nightHours, storageDollars, wholeMonth } from "@/components/stages/data-platform-for-new-company/rules";
import { CAPTIONS, FRAMES, trace } from "@/components/stages/data-platform-for-new-company/scenes";
import { DEEP_DIVE } from "@/components/page/sources-deep-dive";
import { placeTiers } from "@/components/preview/layout";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "data-platform-for-new-company";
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
  [...screen.getByRole("table", { name }).querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));

describe("a data platform for a new company", () => {
  it("is registered as a 25 minute docs question that cites only listed cards, in the body and in deep dive", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect([entry.kind, entry.evidence]).toEqual(["question", "docs"]);
    expect(entry.kind === "question" && entry.minutes).toBe(25);
    const used = [...page().matchAll(/<Cite id="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
    for (const id of used) expect(entry.cards, id).toContain(id);
    // Every listed card backs a sentence in the body, a board node or the deep dive.
    const onBoard = arch[SLUG].nodes.flatMap((n) => n.cards ?? []);
    for (const id of entry.cards) expect([...used, ...onBoard, ...DEEP_DIVE[SLUG].map(([card]) => card)], id).toContain(id);
    expect(DEEP_DIVE[SLUG].length).toBeGreaterThan(3);
    expect(DEEP_DIVE[SLUG].length).toBeLessThanOrEqual(10);
    for (const [id] of DEEP_DIVE[SLUG]) expect(entry.cards, id).toContain(id);
  });

  // Change feed on X-Small: 288 wakes a day of 90 to 120 s: 288 x 90 / 3600 x 30 = 216 and 288 x 120 / 3600 x 30 = 288 credits.
  // Transform Small 4 h x 2 x 30 = 240; dashboards 10 x 22 = 220; ad hoc 3 x 22 = 66; dev 2 x 22 = 44. 216 + 570 = 786, 288 + 570 = 858.
  it("works out the credits, the storage and the monthly total from the stated inputs", () => {
    expect(feedCredits(288, 90)).toBe(216);
    expect(feedCredits(288, 120)).toBe(288);
    expect(monthlyCredits(216)).toBe(786);
    expect(monthlyCredits(288)).toBe(858);
    expect(dollars(786)).toBe(2358);
    expect(dollars(858)).toBe(2574);
    // 2.0 + 1.2 x 0.01 x 14 + 1.2 x 0.01 x 7 = 2.252 TB; 2.252 x 23 = 51.796, 51.80.
    expect(billedTb(2.0, 1.2)).toBe(2.252);
    expect(storageDollars(2.252)).toBe(51.8);
    // 2,358 + 51.80 + 138 + 400 = 2,947.80; 2,574 + 51.80 + 138 + 400 = 3,163.80; a year is 35,373.60 and 37,965.60.
    expect(wholeMonth(786)).toBe(2947.8);
    expect(wholeMonth(858)).toBe(3163.8);
    expect(Math.round(wholeMonth(786) * 12 * 100) / 100).toBe(35373.6);
    expect(Math.round(wholeMonth(858) * 12 * 100) / 100).toBe(37965.6);
    render(
      <>
        <data.Size />
        <data.Cost />
      </>,
    );
    const cost = cells(/Estimated monthly credits, with every warehouse set to Gen1/);
    expect(cost.map((r) => r[0])).toEqual(["Change feed, X-Small", "Transform, Small", "Dashboards, X-Small", "Ad hoc and dev, X-Small", "Credits a month"]);
    expect(cost[0].slice(1)).toEqual(["288 wakes a day of 90 to 120 s", "216 to 288"]);
    expect(cost[4].at(-1)).toBe("786 to 858");
    const sizes = cells(/Estimated, assuming three sources/);
    expect(sizes.length).toBeLessThanOrEqual(5);
    expect(sizes.map((r) => r[0])).toContain("Warehouse tables, billed");
  });

  // 720 wakes a day for a 2-minute feed: 720 x 90 / 3600 = 18 h, x 120 = 24 h; x 30 = 540 and 720; against 216 and 288 that is 324 and 432 more.
  // A 1-minute feed never suspends: 24 x 30 = 720, 432 and 504 more. At 10 times: 4 x 10 = 40 h, 40 x 2 = 80 credits, 30 x 40 = 1,200 h.
  it("prices a faster feed and the data at 10 times", () => {
    expect(feedCredits(720, 90)).toBe(540);
    expect(feedCredits(720, 120)).toBe(720);
    expect(feedCredits(720, 120) - 288).toBe(432);
    expect(feedCredits(720, 90) - 216).toBe(324);
    expect(dollars(432)).toBe(1296);
    expect(dollars(324)).toBe(972);
    expect(nightHours(4, 10)).toBe(40);
    expect(nightHours(4, 10) * 2).toBe(80);
    expect(dollars(80)).toBe(240);
    expect(30 * nightHours(4, 10)).toBe(1200);
    // 12 x 0.01 x 21 = 2.52, 22.52 TB billed; 22.52 x 23 = 517.96; 60 x 23 = 1,380.
    expect(billedTb(20, 12)).toBe(22.52);
    expect(storageDollars(22.52)).toBe(517.96);
    expect(storageDollars(60)).toBe(1380);
    render(
      <>
        <data.Feed />
        <data.Scale />
      </>,
    );
    const feeds = cells(/a change feed every/);
    expect(feeds.map((r) => r[0])).toEqual(["Every 5 minutes", "Every 2 minutes", "Every minute"]);
    expect(feeds.map((r) => r[2])).toEqual(["216 to 288", "540 to 720", "720"]);
    expect(feeds.map((r) => r[3])).toEqual(["none", "324 to 432 (972 to 1,296 dollars)", "432 to 504 (1,296 to 1,512 dollars)"]);
    const scale = cells(/at 10 times the data/);
    expect(scale.map((r) => r[0])).toEqual(["Nightly transform", "Cost of one night", "Hours for 30 nights", "Warehouse tables billed", "Raw files, two regions"]);
    expect(scale[0].slice(1)).toEqual(["4 h", "40 h"]);
    expect(scale[2].slice(1)).toEqual(["120 h", "1,200 h of a 720 h month"]);
  });

  // 09:00 - 02:10 = 6 h 50 min; 12:00 - 02:10 = 9 h 50 min; 8 h of RTO less 6 h 50 min is 1 h 10 min.
  it("works out the clock of the bad release against the 8 hour objective", () => {
    expect(clock(2, 10, 9, 0)).toBe("6 h 50 min");
    expect(clock(2, 10, 12, 0)).toBe("9 h 50 min");
    expect(clock(2, 10, 12, 0)).not.toBe("8 h");
  });

  // Six steps, two variants: the changed boxes carry the accent border, the clock box differs between the variants.
  it("walks the night in six steps and switches between the two variants", () => {
    const { container } = render(<>{parts().top}</>);
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Interactive" })));
    const value = (id: string) => container.querySelector(`[data-value="${id}"]`)!.textContent;
    const lit = () => ["build", "gold", "readers", "clock"].filter((id) => container.querySelector(`[data-box="${id}"]`)!.className.includes("border-accent"));
    expect(trace.steps).toHaveLength(6);
    expect(FRAMES.passes).toHaveLength(7);
    expect(FRAMES.stops).toHaveLength(7);
    for (const variant of ["passes", "stops"] as const) {
      act(() => void fireEvent.click(screen.getByRole("radio", { name: variant === "passes" ? "Tests pass" : "Range test stops it" })));
      for (let step = 0; step < 7; step += 1) {
        if (step > 0) fireEvent.click(screen.getByRole("button", { name: "next" }));
        const { frame, focus } = FRAMES[variant][step];
        expect(["build", "gold", "readers", "clock"].map(value), `${variant} ${step}`).toEqual([frame.build, frame.gold, frame.readers, frame.clock]);
        expect(lit(), `${variant} ${step}`).toEqual(focus);
      }
      // Back to the ready frame before the other variant.
      fireEvent.click(screen.getByRole("button", { name: "reset" }));
    }
    // A box keeps a fixed minimum height so Next does not move while stepping, and a changed box clears the sticky bar.
    const box = container.querySelector('[data-box="build"]')!;
    expect(box.className).toContain("min-h-[5.5rem]");
    expect(box.className).toContain("sm:min-h-[4.5rem]");
    expect(box.className).toContain("scroll-mb-44");
    expect(box.className).toContain("sm:scroll-mb-34!");
    expect(box.className).toContain("lg:scroll-mt-0");
  });

  it("words each caption in one short line and keeps the clock numbers equal in both variants up to the swap", () => {
    expect(CAPTIONS).toHaveLength(6);
    for (const said of CAPTIONS) expect(said.length, said).toBeLessThanOrEqual(90);
    for (const variant of ["passes", "stops"] as const) for (const { frame } of FRAMES[variant]) for (const said of Object.values(frame)) expect(said.length, said).toBeLessThanOrEqual(100);
    expect(trace.phases.map((p) => p.label)).toEqual(["Release", "Night", "Repair"]);
    // The first two steps happen before any defect shows, so they read the same in both variants.
    expect(FRAMES.passes[1]).toEqual(FRAMES.stops[1]);
    expect(FRAMES.passes[6].frame.clock).toContain("9 h 50 min");
    expect(FRAMES.passes[6].frame.clock).toContain("not met");
    expect(FRAMES.stops[6].frame.clock).not.toContain("9 h 50 min");
  });

  // 2,358 + 51.80 + 138 + 400 = 2,947.80 and 2,574 + 51.80 + 138 + 400 = 3,163.80; the page and the table state the same totals.
  it("states the monthly total in the table and in the page, as an estimate with no price on a card", () => {
    render(<data.Month />);
    const rows = cells(/dollars a month/);
    expect(rows.map((r) => r[0])).toEqual(["Credits", "Warehouse tables", "Raw files, two regions", "Managed Airflow", "Total a month"]);
    expect(rows.map((r) => r[2])).toEqual(["2,358 to 2,574", "51.80", "138.00", "400.00", "2,947.80 to 3,163.80"]);
    expect(screen.getByRole("table", { name: /^Estimated, assuming .* dollars a month$/ })).toBeTruthy();
    const text = plain();
    for (const said of [
      "cost 2,947.80 to 3,163.80 dollars a month, about 35,400 to 38,000 a year", "216 to 288 credits in a 30-day month", "so 2.0 + 0.252 = 2.252 TB are billed", "5 + 0.5 + 5 = 10.5 minutes",
      "6 h 50 min of an 8-hour objective are gone before the repair starts", "9 h 50 min after the write", "the high end of ours", "never replication alone", "take one when the RTO the business needs is shorter than the rebuild time measured in a drill",
      "At 10 times the data the first limit is the night window", "1,200 hours in a 720-hour month", "22.52 TB billed", "517.96 dollars", "1,380 dollars", "Only the account administrator role can create a monitor",
      "a deleted key makes its data unrecoverable", "never the newest of a branch", "never a folder listing", "a new first copy and not a merge by position", "the old copy is kept read only for the list",
    ]) expect(text, said).toContain(said);
    // Every price is worded as an estimate, and the page never presents one as a fact from a card.
    expect(text).toContain("With Gen1 warehouses and the prices below, the platform is estimated to cost");
    expect(text).toContain("Replace the placeholder prices with your own quotes");
    expect(text).toContain("GENERATION = '1'");
    expect(text).toContain("default to Gen2 where it is available");
    expect(page()).not.toContain("```");
    expect(plain()).not.toMatch(/\bquiet|\breal\b|\u00e2\u20ac|\u2014|time left|remaining|countdown/i);
    // At most 7 h2 including Practice (HI-4), Practice last, and no command or query on the page.
    const h2 = page().match(/<h2 id="[^"]+">[^<]+<\/h2>/g)!;
    expect(h2).toHaveLength(7);
    expect(h2[6]).toContain("Practice");
    expect(page()).not.toMatch(/<CodeCard|<[A-Za-z]*Sql /);
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
    expect(page().match(/<Reveal question="Follow-up:/g)).toHaveLength(5);
    for (const answer of page().match(/Strong: [^\n]+/g)!) expect(answer).toMatch(/Strong: .+Weak: .+/);
    for (const link of ["/concepts/data-platform-layers/", "/concepts/cdc-to-lakehouse/", "/concepts/batch-elt-warehouse/", "/concepts/reliability-and-recovery/", "/questions/replicate-oltp-to-lake/", "/questions/warehouse-bill-doubled/", "/concepts/catalogs/", "/concepts/query-engines-over-the-lake/"]) expect(page(), link).toContain(`(${link})`);
    // The day-one design prices a second-region copy of the files, so what it leaves out is a second warehouse account; no internal word reaches a reader.
    expect(text).toContain("a second warehouse account in another region are not on day one");
    expect(text).toContain("Three writers fill the warehouse through two service roles");
    expect(text).not.toMatch(/\bcards?\b/i);
  });

  it("states the choices, roles, objectives and failures as small tables", () => {
    render(
      <>
        <data.EnvChoices />
        <data.ServiceChoices />
        <data.RegionChoices />
        <data.Roles />
        <data.Objectives />
      </>,
    );
    const groups = [cells(/split environments/), cells(/Service choices/), cells(/lose a region/), cells(/Roles/), cells(/Recovery objectives/)];
    expect(groups.map((g) => g.length)).toEqual([3, 5, 3, 5, 5]);
    // Four columns at most, each cell short enough for a stacked row at 390 px.
    for (const row of groups.flat()) {
      expect(row.length).toBeLessThanOrEqual(4);
      for (const cell of row) expect(cell.length, cell).toBeLessThanOrEqual(150);
    }
    expect(groups[0].map((r) => r[0])).toEqual(["Schemas in one database", "A database for each environment (ours)", "An account for each environment"]);
    expect(groups[2].map((r) => r[0])).toEqual(["Accept it, replicate raw files, drill a rebuild (ours)", "Database replication to a second account", "A failover group (Business Critical)"]);
    expect(groups[4].map((r) => r[0])).toEqual(["App database", "Raw files", "Bronze tables", "Silver and gold tables", "Code, Airflow state, keys"]);
    expect(groups[4].every((r) => /not yet drilled/.test(r.at(-1)!))).toBe(true);
  });

  it("gives each of the six failures a way to notice and repair it", () => {
    const { container } = render(<data.Faults />);
    const rows = [...container.querySelectorAll("details")].map((d) => [d.querySelector("summary")!.textContent, ...[...d.querySelectorAll("p")].map((p) => p.textContent!)]);
    expect(rows).toHaveLength(6);
    for (const [what, notice, repair] of rows) {
      expect(what).toBeTruthy();
      expect(notice).toMatch(/^You notice: \S/);
      expect(repair).toMatch(/^Repair: \S/);
    }
    const names = ["A setting in prod was changed by hand", "The deploy stops between infrastructure and code", "The monitors tell nobody", "The only copy of raw files is replicated corruption", "A backup was never restored", "A key was deleted"];
    rows.forEach((r, i) => expect(r[0], names[i]).toContain(names[i]));
    expect(rows[5][2]).toContain("none for that key's data");
  });

  it("opens on the idea board, offers the accounts board with two toggles, and the production board", () => {
    window.history.replaceState(null, "", "/?view=static");
    const { container } = render(<>{parts().top}</>);
    expect(container.textContent).toContain("Try it: press Next");
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["One idea", "Accounts", "In production"]);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "Accounts" })));
    const panel = () => document.getElementById(screen.getByRole("tab", { name: "Accounts" }).getAttribute("aria-controls")!)!;
    // Environment toggle: the chosen environment's boxes stay at full strength, the other one is dimmed.
    expect(panel().querySelector('[data-env="prod"]')!.getAttribute("class")).not.toContain("opacity-30");
    expect(panel().querySelector('[data-env="nonprod"]')!.getAttribute("class")).toContain("opacity-30");
    act(() => void fireEvent.click(within(panel()).getByRole("radio", { name: "Nonprod" })));
    expect(panel().querySelector('[data-env="nonprod"]')!.getAttribute("class")).not.toContain("opacity-30");
    expect(panel().querySelector('[data-env="prod"]')!.getAttribute("class")).toContain("opacity-30");
    // Recovery toggle: the region loss line changes with the choice.
    const before = panel().querySelector("[data-region]")!.textContent;
    expect(within(panel()).getByRole("img", { name: /one Snowflake account/ })).toBeTruthy();
    act(() => void fireEvent.click(within(panel()).getByRole("radio", { name: "With a second account" })));
    expect(panel().querySelector("[data-region]")!.textContent).not.toBe(before);
    // The board's title follows the state: its middle box holds a second account.
    expect(panel().textContent).toContain("One AWS organization, two Snowflake accounts");
    const tab = screen.getByRole("tab", { name: "In production" });
    act(() => void fireEvent.click(tab));
    const prod = document.getElementById(tab.getAttribute("aria-controls")!)!;
    expect(within(prod).getByTestId("board-wide").querySelectorAll("path[data-wire]").length).toBe(arch[SLUG].edges.length);
  });

  it("draws each writer of the sheet's board", () => {
    const topic = arch[SLUG];
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    // 10 parts of the sheet, and its warehouse is two nodes so the connector's wire and the loader's never share an arrowhead.
    expect(topic.nodes).toHaveLength(11);
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    // The API writes PostgreSQL; the connector, the loader task and dbt write the warehouse; Airflow starts the loader and dbt and writes no table.
    expect(into("pg")).toEqual(["appapi"]);
    expect(into("tables")).toEqual(["dbt", "loader"]);
    expect(into("changes")).toEqual(["capture"]);
    expect(into("loader")).toEqual(["airflow", "bucket"]);
    expect(into("dbt")).toEqual(["airflow"]);
    expect(into("airflow")).toEqual([]);
    expect(topic.edges.filter((e) => e.from === "airflow").every((e) => e.kind === "control")).toBe(true);
    expect(into("dash")).toEqual(["changes"]);
    expect(into("analysts")).toEqual(["tables"]);
    expect(topic.nodes.find((n) => n.id === "pg")!.icon).toBe("postgres");
    expect(topic.nodes.find((n) => n.id === "tables")!.icon).toBe("snowflake");
    expect(topic.nodes.find((n) => n.id === "airflow")!.icon).toBe("airflow");
    expect(topic.nodes.find((n) => n.id === "bucket")!.icon).toBe("s3");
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

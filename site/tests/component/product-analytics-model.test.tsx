// G19 page parts: what the reader sees, against the DuckDB run in data/product-analytics-model and values worked out
// by hand in content/claims/g19.md. The printed SQL is compared with the committed file.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import parts from "@/components/stages/product-analytics-model";
import {
  BuildSql, ByPlan, Clarify, EVENTS_PER_PLAY, Faults, History, Hostile, Late, Method, Metrics, OnePlay, People, RetentionSql, Scale, Size, Traps, Zones,
} from "@/components/stages/product-analytics-model/data";
import { CAPTIONS, FRAMES, localDay, trace } from "@/components/stages/product-analytics-model/scenes";
import { DEEP_DIVE } from "@/components/page/sources-deep-dive";
import { placeTiers } from "@/components/preview/layout";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import capture from "@/generated/modeling/product-analytics.json";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "product-analytics-model";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

// Through a variable: Vite rewrites a `new URL` written in place into an asset address.
const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/questions/${SLUG}.mdx`);
const plain = () => page().replace(/<Cite [^>]*\/>/g, "").replace(/[`*]/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
const sqlSteps = () => {
  const parts = read(`../../../sql/${SLUG}/model.sql`).split(/^-- step: (\w+)\n/m).slice(1);
  return Object.fromEntries(parts.flatMap((_, i) => (i % 2 ? [] : [[parts[i], parts[i + 1]]])));
};
const squash = (text: string) => text.replace(/\s+/g, "");
const noComments = (sql: string) => sql.replace(/^--.*\n/gm, "");
const cells = (name: RegExp) =>
  [...screen.getByRole("table", { name }).querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));

describe("music streaming analytics model", () => {
  it("is registered as a 45 minute docs question in the modeling track that cites only listed cards, in order", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect([entry.kind, entry.evidence]).toEqual(["question", "docs"]);
    expect(entry.kind === "question" && entry.minutes).toBe(45);
    const used = [...new Set([...page().matchAll(/<Cite id="([^"]+)"/g)].flatMap((m) => m[1].split(" ")))];
    expect(used).toEqual(entry.cards);
    expect(DEEP_DIVE[SLUG].length).toBeLessThanOrEqual(10);
    for (const [id] of DEEP_DIVE[SLUG]) expect(entry.cards, id).toContain(id);
    for (const node of arch[SLUG].nodes) for (const id of node.cards) expect(entry.cards, id).toContain(id);
  });

  it("links the modeling method, its history and grain pages, sessionization and HyperLogLog", () => {
    for (const slug of ["modeling-method", "grain-and-fact-types", "keys-and-conformed-dimensions", "dimension-history", "metrics-on-a-model", "sessionization", "hyperloglog-distinct-counts", "clarifying-questions-and-pushback"]) {
      expect(page(), slug).toContain(`(/concepts/${slug}/)`);
    }
  });

  it("prints each build statement exactly as the committed file, without its comment lines", () => {
    const steps = sqlSteps();
    const { container } = render(<BuildSql />);
    for (const name of ["batch", "dim_user", "touched", "events_clean", "play", "fact_play", "sessions", "user_day", "done"]) expect(squash(container.textContent!), name).toContain(squash(noComments(steps[name])));
    cleanup();
    const retention = render(<RetentionSql />);
    expect(squash(retention.container.textContent!)).toContain(squash(noComments(steps.retention)));
  });

  it("defines each metric with November's value from the run", () => {
    render(<Metrics />);
    const values = [...cells(/Counts: their definitions/), ...cells(/Rates and paths: their definitions/)];
    expect(values.map((r) => [r[0], r[2]])).toEqual([
      ["Streams", "24,780"],
      ["DAU", "200.2"],
      ["MAU", "870"],
      ["Streams per active day", "4.1"],
      ["Skip rate", "24.6%"],
      ["D7 retention", "15.3%"],
      ["Discovery funnel", "687, 629, 562, 246"],
    ]);
    // 6,007 listener-days over 30 days; 24,780 streams over 6,007 listener-days; 8,150 skips over 33,084 plays.
    expect(capture.month.summed_dau / 30).toBeCloseTo(200.2, 1);
    expect(Math.round((capture.plays.streams / capture.month.active_user_days) * 10) / 10).toBe(4.1);
    expect(Math.round((capture.plays.skips / capture.plays.plays) * 1000) / 10).toBe(24.6);
  });

  it("works out the sizes from the assumed inputs and the example's events per play", () => {
    render(
      <>
        <Size />
        <Scale />
      </>,
    );
    // 90,950 events over 33,084 plays is 2.749, shown as 2.7; 500,000,000 x 2.7 = 1,350,000,000; / 86,400 x 3 = 46,875.
    // A batch of one day's arrivals, up to 7 days late, spans event instants from D-8 12:00 to D 12:00 UTC: local
    // dates D-8 to D in every zone, 9 days.
    expect(EVENTS_PER_PLAY).toBe(2.7);
    expect(cells(/Estimated, assuming 20,000,000/).map((r) => r[1])).toEqual(["500,000,000", "1,350,000,000", "46,875", "20,000,000", "up to 9"]);
    expect(cells(/Estimated, assuming 2,000,000 artists/).map((r) => r[1])).toEqual(["14,000,000,000", "28", "870", "887, 2.0% high", "typical miss 2.4%, worst 7.9%"]);
    // DuckDB's precision 10 is 1,024 registers: 1.04 / 32 = 3.25%, said as about 3%.
    expect(plain()).toContain("precision 10, so 1,024 registers.");
    expect(plain()).toContain("typical error on large counts is 1.04 ÷ √1,024, about 3%");
    expect(plain()).toContain("2.0% high: one result, not the error");
  });

  it("shows one offline Los Angeles play, its repeated end event and its local day", () => {
    render(<OnePlay />);
    expect(cells(/The events of play p005172/)).toEqual([
      ["e0014631", "play_start", "2026-11-06 20:29", "-", "2026-11-12 20:59"],
      ["e0014632", "play_progress", "2026-11-06 20:30", "30,000", "2026-11-12 20:59"],
      ["e0014633", "play_end", "2026-11-06 20:32", "164,000", "2026-11-12 20:59"],
      ["e0014633", "play_end", "2026-11-06 20:32", "164,000", "2026-11-12 21:01"],
    ]);
    expect(capture.example_play.fact).toMatchObject({ local_date: "2026-11-06", ms_played: 164000, is_stream: true });
    expect(plain()).toContain("local day 2026-11-06, 164,000 milliseconds heard, a stream. By UTC the same play started on 7 November");
  });

  it("sets each trap's wrong answer beside the model's, from the run", () => {
    render(
      <>
        <Traps />
        <Zones />
        <ByPlan />
      </>,
    );
    expect(cells(/Four traps in November/).map((r) => r.slice(1, 3))).toEqual([
      ["29,741", "24,780"],
      ["214", "199"],
      ["33,084", "24,780"],
      ["8,158", "8,236"],
    ]);
    // The weights of each track add to 1, so the weighted sum is the fact's own count.
    expect(capture.bridge.weighted).toBe(capture.bridge.streams);
    expect(cells(/19 November, by zone/)).toEqual([
      ["Los Angeles", "68", "83"],
      ["Kolkata", "56", "56"],
      ["London", "75", "75"],
      ["All", "199", "214"],
    ]);
    expect(cells(/three ways to key the plan/)).toEqual([
      ["current plan only", "9,295", "19.5%", "27.4%"],
      ["versions by arrival time", "8,158", "18.0%", "27.5%"],
      ["versions by effective time", "8,236", "18.0%", "27.6%"],
    ]);
  });

  it("states the late plan change of listener u0032 in local time", () => {
    const change = capture.example_change;
    expect([change.user_id, change.home_tz, change.plays]).toEqual(["u0032", "America/Los_Angeles", 6]);
    const at = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: change.home_tz, day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hour12: false });
    expect(at(change.effective_at)).toBe("2 November at 10:37");
    expect(at(change.received_at)).toBe("5 November at 23:21");
    expect(plain()).toContain("upgraded on 2 November at 10:37 local time; the change arrived on 5 November at 23:21, and the 6 plays in between were keyed as free");
    expect(plain()).toContain(`put ${capture.repointed} November plays on the plan`);
    expect(plain()).toContain(`as known on 1 December at 12:00 UTC, is ${capture.month_end.premium_known}. With every change in, it is ${capture.month_end.premium}`);
  });

  it("counts late and repeated events, and people, the right way", () => {
    render(
      <>
        <Late />
        <Hostile />
        <People />
        <History />
      </>,
    );
    // 92,480 rows less 91,086 events; 24,780 less 23,548 still missing after two more days.
    expect(cells(/late and repeated events/).map((r) => r.slice(1))).toEqual([
      ["1,390", "removed by event_id"],
      ["22,765", "91.9% of 24,780"],
      ["23,548", "1,232 still missing"],
      ["24,780", "none missing"],
      ["186", "199 in the end"],
      ["8 at most", "up to 9 when plays are 7 days late"],
      ["2 days marked, 0 plays off", "marking by events alone: 0 days, 11 plays on the old plan"],
      ["0 of 933, key map", "renumbered each build: 774 name another listener, and 34,165 of 42,017 play rows join one"],
      ["24,584 on 1 December", "24,780 on 8 December"],
    ]);
    // The delayed, late and resent loads: each row's model answer, and the answer with that rule taken out.
    expect(cells(/Rows that arrive wrong in October and November/)).toEqual([
      ["resent upgrade", "u0032's upgrade sent twice, its time corrected, then the old file sent again; every plan change resent a day later", "premium from 5 November; 55 plays in the snapshot, 55 in the play fact", "versions not deduplicated: 109 against 55"],
      ["late loads", "Every event and plan change loaded 60 minutes after its stamp", "0 plays lost", "batch by stamp, not load_id: 2 plays lost for good, flagged by the completeness check in the build that loses them"],
      ["load order, rerun", "A load committed after one with a higher id on 14 October; the 24 October build dies and is rerun", "0 plays lost", "highest id built as the mark, recorded first: 8 plays lost for good, flagged by the completeness check"],
      ["late account", "u0561's account loaded on 15 November", "0 plays left on key -1", "days marked by events only: 164"],
      ["late label sale", "The 16 November label sale loaded on 30 November", "1,179 streams to the buyer, 0 on the old label", "days marked by events only: 621, and 558 on the old label"],
      ["files sent twice", "The account and credit files each sent twice", "D7 cohort 150, 24,780 weighted November streams", "every row kept: 300 and 49,560"],
      ["all of them", "All the cases above, 67 daily builds against one full build", "0 rows differ", "days marked by events only: 901 plays and 23 listener-days differ"],
      ["expired events", "Raw events before 1 November deleted, then a late October track version and plan change", "31,348 October plays stay", "events deleted without telling the build: 8,645 left"],
    ]);
    // A changed row counts once: 901 plays and 23 listener-days, not each from both sides. The stamp's loss is
    // flagged by one build; the corrected upgrade holds against the old file sent again.
    expect(capture.hostile.by_stamp.builds_flagged).toBe(1);
    expect(capture.hostile.model.u0032.premium_from).toBe(capture.hostile.input.corrected_effective);
    expect(capture.hostile.by_high_water.builds_flagged).toBeGreaterThan(0);
    // 621 + 558 = 1,179: the streams the rule leaves with the old label are the buyer's.
    const { model, by_events: late } = capture.hostile;
    expect(late.buyer_streams + late.streams_old_label).toBe(model.buyer_streams);
    expect(cells(/late and repeated events/)[6][0]).toBe("6 Nov: billing's file in, events held up");
    expect(cells(/Counting people in November/)).toEqual([
      ["MAU", "6,007, the daily counts added", "870, distinct"],
      ["Active listeners, 16 to 22 November", "1,417, the daily counts added", "591, distinct"],
      ["D7 retention", "25.4%, 199 of 784 by first November day", "15.3%, 23 of 150 by signup day"],
    ]);
    expect(cells(/How each column keeps history/).map((r) => r[0])).toEqual(["plan", "home zone", "label", "album", "genre"]);
    expect(cells(/How each column keeps history/)[2][2]).toBe("6 tracks sold to another label on 16 November: 1,092 November streams stay with the first label, 1,179 go to the buyer");
    const text = plain();
    for (const said of [
      "Of November's 33,084 plays, 24,780 reached 30 seconds. 1,191 streams have no end event",
      "has 91.9% of November's streams at first. Rebuilding two more days still misses 1,232",
      "Adding November's 30 daily counts gives 6,007, while 870 different listeners streamed",
      "The mean DAU of 200.2 over an MAU of 870 gives 23.0%",
      "there are 18,275 sessions. Numbering sessions inside each local day instead gives 18,294: the 19 sessions",
      "5,161 of 9,876 November streams fall on another UTC date",
      "No November stream there starts before 05:30, so none of its 6,346 streams moves",
      "gives 887 for 870 listeners, 2.0% high",
      "774 of 933 listener keys name another listener a day later",
      "on 1 December it would miss 196 streams",
      "252 tracks have one artist, 37 have two and 11 have three",
    ]) expect(text, said).toContain(said);
    expect(capture.sessions.split_by_day - capture.sessions.sessions).toBe(capture.sessions.across_midnight);
    expect(capture.late.longest_wait_days).toBeLessThanOrEqual(7);
    expect(capture.zone_month.find((z) => z.tz === "Asia/Kolkata")!.other_utc_date).toBe(0);
    expect(capture.month_close.streams - capture.month_close.on_1_december).toBe(196);
    expect(capture.keys.renumbered.other_listener).toBe(774);
    expect(capture.daily.rows_differ + capture.daily.user_days_differ).toBe(0);
  });

  it("gives each of twelve failures a way to notice and repair it", () => {
    const { container } = render(<Faults />);
    const rows = [...container.querySelectorAll("details")].map((d) => [d.querySelector("summary")!.textContent, ...[...d.querySelectorAll("p")].map((p) => p.textContent!)]);
    expect(rows).toHaveLength(12);
    const erase = rows.find(([what]) => what?.includes("A listener asks to be erased"))!;
    for (const said of ["the sessions table play_session", "blank their user_id in the key map key_user", "Raw events are kept 13 months"]) expect(erase[2]).toContain(said);
    const batch = rows.find(([what]) => what?.includes("A batch chosen by time or by the highest id"))!;
    expect(batch[2]).toContain("the loads not yet built, and record them when the build succeeds");
    const expired = rows.find(([what]) => what?.includes("Raw rows deleted under the build"))!;
    expect(expired[2]).toContain("never rebuild a day older than the raw events");
    for (const [what, notice, repair] of rows) {
      expect(what).toBeTruthy();
      expect(notice).toMatch(/^You notice: \S/);
      expect(repair).toMatch(/^Repair: \S/);
    }
  });

  it("works the eight steps of the method and asks the questions that change the model", () => {
    render(
      <>
        <Method />
        <Clarify />
      </>,
    );
    const steps = [...cells(/Steps 1 to 4/), ...cells(/Steps 5 to 8/)];
    expect(steps.map((r) => r[0])).toEqual(["Consumers", "Questions", "Processes", "Grain", "Keys", "History", "Physical", "Validate"]);
    expect(cells(/Questions to ask/)).toHaveLength(5);
  });

  it("steps November: each trap's wrong answer beside the model's", () => {
    const rows = (box: string, at: number) => Object.fromEntries(FRAMES[at].rows[box as "input"]);
    expect(rows("input", 1).count).toBe("92,340, 1,390 resent");
    expect(rows("right", 2).result).toBe("33,084 plays");
    expect(rows("right", 3).result).toBe("24,780 streams");
    expect([rows("wrong", 4).result, rows("right", 4).result]).toEqual(["214 listeners", "199 listeners"]);
    expect([rows("wrong", 5).result, rows("right", 5).result]).toEqual(["29,741", "24,780"]);
    expect(rows("input", 6).count).toBe("2 Nov, arrives 5 Nov");
    expect([rows("wrong", 8).result, rows("right", 8).result]).toEqual(["23,548 streams", "24,780 streams"]);
    expect([rows("wrong", 9).result, rows("right", 9).result]).toEqual(["6,007", "870 listeners"]);
    expect([rows("wrong", 10).result, rows("right", 10).result]).toEqual(["25.4% of 784", "15.3% of 150"]);
    expect(localDay("2026-11-07T04:29:45+00:00", "America/Los_Angeles")).toBe("6 Nov");
    expect(FRAMES).toHaveLength(trace.steps.length + 1);
    expect(trace.phases.map((p) => p.label)).toEqual(["Events", "Model", "Late", "People"]);
    // MI-3: a caption is one sentence of at most 90 characters.
    for (const said of CAPTIONS) expect(said.length, said).toBeLessThanOrEqual(90);
  });

  it("steps the stage: the changed boxes take the accent border, and the month opens empty", () => {
    const { container } = render(<>{parts().top}</>);
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Interactive" })));
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
    const value = (box: string, term: string) =>
      [...container.querySelectorAll(`[data-box="${box}"] dt`)].find((dt) => dt.textContent === term)!.nextElementSibling!.textContent;
    const changed = () => [...container.querySelectorAll("[data-changed]")].map((n) => n.getAttribute("data-box"));
    expect(value("right", "result")).toBe("-");
    expect(changed()).toEqual([]);
    for (let i = 0; i < 5; i++) next();
    expect(value("wrong", "result")).toBe("29,741");
    expect(container.querySelector("[data-box=wrong]")!.className).toContain("border-accent");
    for (let i = 0; i < 5; i++) next();
    expect(value("right", "result")).toBe("15.3% of 150");
  });

  it("states each definition and condition, and claims no more", () => {
    const text = plain();
    for (const said of [
      "heard for at least 30 seconds", "own local day", "calendar month", "SCD2", "bridge table", "event_id", "play_progress", "play_end", "QUALIFY", "timezone(tz, start_at)",
      "session's time zone", "effective", "re-point", "weights", "label's rule", "not rates", "replaces the local days it marked", "cannot undo a correction", "updated_at", "change_id", "record them only after the build succeeds", "never rebuild a day older than the raw events", "load_id", "renumbered", "distinct count",
      "returning listeners as new", "never added", "full credit", "approx_count_distinct", "12:00 UTC", "partner's file",
      "key map", "never renumbered", "unknown key -1", "late plan change, track version or account covers", "re-keys plays left on the unknown key", "adjustment", "provisional", "at most 30 minutes apart", "conformed", "surrogate key",
    ]) expect(text.toLowerCase(), said).toContain(said.toLowerCase());
    expect(text).not.toMatch(/exactly.once|guarantee|always correct|100% complete/i);
    expect(page()).not.toContain("```");
    expect(page()).not.toContain("<sup");
    expect(page()).not.toMatch(/\bquiet|\breal\b|—|the docs say|its docs/i);
    expect(page().match(/<h2 /g)!.length).toBeLessThanOrEqual(7);
  });

  it("gives self-contained practice with hidden answers and four follow-ups", () => {
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
    expect(page().match(/<Reveal question="Follow-up:/g)).toHaveLength(4);
    for (const said of ["Three rows, one per credit", "7 November, because 20:29 in Los Angeles is 04:29 UTC", "counts with 30,000 milliseconds. That is a floor", "up to 9 local days", "591 in the example", "an exact distinct count over the month"]) expect(plain(), said).toContain(said);
  });

  it("opens on the idea board and offers the production board last", () => {
    window.history.replaceState(null, "", "/?view=static");
    const { container } = render(<>{parts().top}</>);
    expect(container.textContent).toContain("Try it: press Next");
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["One idea", "In production"]);
  });

  it("draws each writer of the production board, with no DuckDB name on screen", () => {
    const topic = arch[SLUG];
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(into("raw")).toEqual(["billing", "catalogue", "collector"]);
    expect(into("warehouse")).toEqual(["build"]);
    expect(into("royalty")).toEqual(["warehouse"]);
    expect(JSON.stringify({ ...topic, nodes: topic.nodes.map((n) => ({ ...n, cards: [] })) })).not.toMatch(/duckdb/i);
  });

  it.each([false, true])("crosses no wire with another, narrow=%s", (narrow) => {
    const topic = arch[SLUG];
    const lines = placeTiers(topic, narrow).edges.map(({ edge, points }) => ({ name: `${edge.from}>${edge.to}`, runs: points.slice(1).map((end, i) => [points[i], end] as const) }));
    expect(lines.length).toBe(topic.edges.length);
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

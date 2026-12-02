// G5 page parts: what the reader sees, against values worked out by hand from content/claims/g5.md.
// Docs only: nothing is run, so the numbers are arithmetic from assumed inputs and the stage an illustration of our rules.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import parts from "@/components/stages/late-clickstream-events";
import { Delays, Faults, Load, Policies, Scale, Tables } from "@/components/stages/late-clickstream-events/data";
import { state } from "@/components/stages/late-clickstream-events/rules";
import { trace } from "@/components/stages/late-clickstream-events/scenes";
import { DEEP_DIVE } from "@/components/page/sources-deep-dive";
import { placeTiers } from "@/components/preview/layout";
import { arch } from "@/content/arch";
import { small } from "@/content/arch/late-clickstream-events";
import { pages } from "@/content/registry";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "late-clickstream-events";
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

describe("late clickstream events", () => {
  it("is registered as a 35 minute docs question that cites only listed cards, in the body and in deep dive", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect([entry.kind, entry.evidence]).toEqual(["question", "docs"]);
    expect(entry.kind === "question" && entry.minutes).toBe(35);
    const used = [...page().matchAll(/<Cite id="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
    expect(used.length).toBeGreaterThan(15);
    for (const id of used) expect(entry.cards, id).toContain(id);
    expect(DEEP_DIVE[SLUG].length).toBeGreaterThan(3);
    expect(DEEP_DIVE[SLUG].length).toBeLessThanOrEqual(10);
    for (const [id] of DEEP_DIVE[SLUG]) expect(entry.cards, id).toContain(id);
  });

  it("computes the delay shares and the load from the assumed shop", () => {
    render(
      <>
        <Delays />
        <Load />
        <Scale />
      </>,
    );
    // 10,000,000 x 95%, 99%, 99.9%; the rest, 0.1%, is over a day.
    expect(cells(/delay shares/).map((r) => r.slice(1))).toEqual([
      ["95%", "9.5 million"],
      ["99%", "9.9 million"],
      ["99.9%", "9.99 million"],
      ["0.1%", "10,000"],
    ]);
    // 10,000,000 x 500 B = 5 GB; x 7 = 35 GB; 5,000 x 3 = 15,000; 10,000,000 / 86,400 = 115.7; 3 days x 10,000,000.
    expect(cells(/10 million views/).map((r) => r[1])).toEqual(["5 GB", "35 GB", "15,000", "116", "30 million"]);
    // 100 million / 86,400 = 1,157; 1 billion / 86,400 = 11,574. Open windows follow pages, not views.
    expect(cells(/10 and 100 times/)).toEqual([
      ["today", "5 GB", "116", "30 million"],
      ["10 times", "50 GB", "1,160", "300 million"],
      ["100 times", "500 GB", "11,600", "3 billion"],
    ]);
  });

  // Hour 10:00, minutes after 10:00. Live bound 1 minute. v1 10:10, v2 10:59, v3 11:03, v4 10:58 at 11:04,
  // v5 11:09, close 13:00, v6 10:30 at 15:00, next close.
  it("replays the six views under the three policies", () => {
    const readers = (policy: "drop" | "lateness" | "repair") => Array.from({ length: 9 }, (_, n) => state(policy, n).readers);
    expect(readers("drop")).toEqual(["nothing yet", "nothing yet", "nothing yet", "2", "2", "2", "2", "2", "2"]);
    expect(readers("lateness")).toEqual(["nothing yet", "nothing yet", "nothing yet", "2", "3", "3", "3", "3", "3"]);
    expect(readers("repair")).toEqual(["nothing yet", "nothing yet", "nothing yet", "2, provisional", "3, provisional", "3, provisional", "3, final", "3, provisional", "4, final"]);
    // The hour's window first answers when v3 moves the watermark past 11:00, so nothing is readable before that.
    // Largest event time seen minus 1 minute; a late view never moves it back.
    expect(Array.from({ length: 9 }, (_, n) => state("repair", n).watermark)).toEqual([null, 9, 58, 62, 62, 68, 68, 68, 68]);
    // Kept until the watermark passes 11:00 plus the lateness.
    expect([state("drop", 3).window, state("lateness", 3).window, state("lateness", 4).window, state("lateness", 5).window]).toEqual([
      "answered 2, removed",
      "answered 2, still kept",
      "answered 3, still kept",
      "removed",
    ]);
    expect(state("drop", 4).fates.v4).toBe("dropped live");
    expect(state("lateness", 4).fates.v4).toBe("counted");
    expect(state("repair", 7).fates.v6).toBe("dropped live, stored");
    expect(state("repair", 6).final).toBe("3, final");
    expect(state("repair", 7).final).toBe("3, provisional");
    expect(state("drop", 6).final).toBe("no repair");
  });

  it("steps the stage, and the switch changes what readers see", () => {
    const { container } = render(<>{parts().top}</>);
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Interactive" })));
    const readers = () => container.querySelector("[data-readers]")!.textContent;
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
    // The rows under the watermark, in order: watermark, live window, final table.
    const lines = () => [...container.querySelectorAll("[data-state] dd")].map((dd) => dd.textContent);
    expect(readers()).toBe("nothing yet");
    expect(lines()).toEqual(["none yet", "no views yet", "none yet"]);
    expect(screen.getByRole("radio", { name: "Repair", checked: true })).toBeTruthy();
    for (let i = 0; i < 4; i++) next();
    expect(readers()).toBe("3, provisional");
    // After v4: watermark 11:03 - 1 minute = 11:02; the window answered 3 and is kept until 11:05.
    expect(lines()).toEqual(["11:02", "answered 3, still kept", "none yet"]);
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Drop" })));
    expect(readers()).toBe("2");
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "5 min late" })));
    expect(readers()).toBe("3");
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Repair" })));
    for (let i = 0; i < 4; i++) next();
    expect(readers()).toBe("4, final");
    // The end: v5 moved the watermark to 11:08, the window is removed, the second close counted v6.
    expect(lines()).toEqual(["11:08", "removed", "4, final"]);
    // Four views of hour 10:00 and two of the next hour, each in a list of at most 5.
    expect([...container.querySelectorAll("[data-views]")].map((l) => l.querySelectorAll("li").length)).toEqual([4, 2]);
  });

  it("words each caption so it holds under all three policies", () => {
    const text = trace.steps.map((s) => s.caption);
    expect(text[5]).toBe("13:00: under Repair, a close recounts hour 10:00 from stored views.");
    expect(text[7]).toBe("Only a recount of stored views can add v6, so only Repair reaches 4.");
    expect(trace.phases.map((p) => p.label)).toEqual(["Live window", "Late view", "Close"]);
    for (const said of text) expect(said.length, said).toBeLessThanOrEqual(90);
  });

  it("sets the three policies beside the share of the stored views each one publishes", () => {
    const { container } = render(<Policies />);
    // The rows are our worked example, not a run (SC-7).
    expect(container.querySelector("[data-simulated]")).toBeTruthy();
    // The first-answer column is named by v3's arrival, not typed.
    expect(screen.getByRole("columnheader", { name: "at 11:03" })).toBeTruthy();
    // 2 of 4, 3 of 4, 4 of 4; the first answer is the same 2 for all three.
    expect(cells(/hour 10:00/)).toEqual([
      ["Drop", "2", "2 at 11:03", "50%"],
      ["5 min late", "2", "3 at 11:04", "75%"],
      ["Repair", "2", "4 after 15:00", "100%"],
    ]);
  });

  it("shows each table with what one row is and what keys it", () => {
    render(<Tables />);
    expect(cells(/tables/).map((x) => [x[0], x[1].split("Key: ")[1]])).toEqual([
      ["raw_views", "event_id"],
      ["manifest", "collector_id, receive_slot"],
      ["conflicts, set_aside", "event_id"],
      ["hour_status", "hour"],
      ["hourly_views", "page, hour"],
    ]);
  });

  it("gives each of the five failures a way to notice and repair it", () => {
    const { container } = render(<Faults />);
    const rows = [...container.querySelectorAll("details")].map((d) => [d.querySelector("summary")!.textContent, ...[...d.querySelectorAll("p")].map((p) => p.textContent!)]);
    expect(rows).toHaveLength(5);
    for (const [what, notice, repair] of rows) {
      expect(what).toBeTruthy();
      expect(notice).toMatch(/^You notice: \S/);
      expect(repair).toMatch(/^Repair: \S/);
    }
    expect(rows[1][2]).toContain("known gap");
    expect(rows[2][2]).toContain("before the log's retention passes");
    // A rejected view was never on a list: it must go back through the collector, or raw and the lists disagree.
    expect(rows[4][2]).toContain("through the collector");
  });

  it("states each promise with its condition and names the settings", () => {
    const text = plain();
    for (const said of [
      "event time", "arrival", "delay", "watermark", "forBoundedOutOfOrderness", "allowedLateness", "sideOutputLateData", "withIdleness", "withWatermark",
      "numLateRecordsDropped", "default", "dropped", "not guaranteed", "may or may not", "5 minutes ahead", "rejects table", "event_id", "stored as a conflict",
      "Repeatable Read", "one snapshot", "rolled back", "whole close is retried", "input_version", "published_version", "provisional", "final",
      "recorded cutoff", "still on a phone", "one query", "empty list", "Missing is never zero", "makes sure the hour's status row exists",
      "creating the hour's status row if it is absent", "A unique key on the hour makes a change and the close meet on that row", "an hour with no views has a row to close", "moves its offset",
      "30 days", "table snapshot", "set aside", "not the completeness of a window", "both hours",
    ]) expect(text.toLowerCase(), said).toContain(said.toLowerCase());
    // Only an update or delete committed by the other side rolls the close back.
    expect(text).toContain("committed an update");
    expect(text).not.toMatch(/exactly.once guarantees|100% complete/i);
    expect(page()).not.toContain("```");
    expect(page()).not.toContain("<CodeCard");
    expect(page()).not.toMatch(/\bquiet|\breal\b|—/i);
  });

  it("gives self-contained practice with the sheet's answers and five follow-ups", () => {
    const text = plain();
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
    expect(page().match(/<Reveal question="Follow-up:/g)).toHaveLength(5);
    // 2 million x 10%, 2%, 0.5%.
    for (const said of ["200,000; 40,000; 10,000", "no rows", "retry sees 8", "version is not raised", "No."]) expect(text, said).toContain(said);
  });

  it("opens on the idea board and offers the production and small setups", () => {
    window.history.replaceState(null, "", "/?view=static");
    const { container } = render(<>{parts().top}</>);
    expect(container.textContent).toContain("Try it: press Next");
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["One hour", "Small setup", "In production"]);
    const drawn = (name: string) => {
      const tab = screen.getByRole("tab", { name });
      act(() => void fireEvent.click(tab));
      const panel = document.getElementById(tab.getAttribute("aria-controls")!)!;
      return within(panel).getByTestId("board-wide").querySelectorAll("path[data-wire]").length;
    };
    expect([drawn("In production"), drawn("Small setup")]).toEqual([arch[SLUG].edges.length, small.edges.length]);
    expect(small.nodes.map((n) => n.icon)).not.toContain("flink");
  });

  it("draws each writer of the sheet's board", () => {
    for (const topic of [arch[SLUG], small]) {
      expect(archFaults(topic)).toEqual([]);
      expect(iconFaults(topic)).toEqual([]);
      const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
      expect(into("collector")).toEqual(["apps"]);
      expect(into("topic")).toEqual(["collector"]);
      expect(into("writer")).toEqual(["topic"]);
      expect(into("close")).toEqual(["db"]);
      expect(into("dash")).toEqual(["db"]);
      expect(into("readers")).toEqual(["dash"]);
    }
    expect(arch[SLUG].nodes).toHaveLength(10);
    const into = (id: string) => arch[SLUG].edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(into("flink")).toEqual(["topic"]);
    expect(into("db")).toEqual(["close", "flink", "writer"]);
    // Consumer lag comes from the log, late drops from the live job, hour status from the database.
    expect(into("monitor")).toEqual(["db", "flink", "topic"]);
  });

  it("describes the small setup without the live job it does not have", () => {
    expect(small.nodes.filter((n) => /live|two jobs/i.test(`${n.job} ${n.role}`)).map((n) => n.id)).toEqual([]);
    expect(small.nodes.find((n) => n.id === "monitor")!.cards).toEqual(["kafka--lag-metric-published-by-consumer"]);
    for (const topic of [arch[SLUG], small]) {
      const icon = (id: string) => topic.nodes.find((n) => n.id === id)!.icon;
      expect([icon("writer"), icon("close")]).toEqual(["job", "job"]);
    }
  });

  it.each([false, true])("crosses no wire with another, narrow=%s", (narrow) => {
    for (const topic of [arch[SLUG], small]) {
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
    }
  });
});

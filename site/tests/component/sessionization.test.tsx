// P15 page parts: what the reader sees, against values worked out by hand from content/claims/p15.md.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/sessionization";
import { Boundary, Estimate, Heartbeat, Inputs, PracticeAnswer, Reruns, SessionSql, StepsTable } from "@/components/stages/sessionization/data";
import { LateEvent } from "@/components/stages/sessionization/picker";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "sessionization";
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

describe("sessionization", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("walks the late event until the two visits become one", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="p15" trace={trace}>
        <StepControls playerId="p15" />
        {stage}
      </PlayerProvider>,
    );
    const text = (selector: string) => [...container.querySelectorAll(selector)].map((n) => n.textContent);
    const seen = () => ({ events: text("[data-event]").sort(), visits: text("[data-visit]") });
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
    expect(seen()).toEqual({ events: ["e109:00", "e209:04", "e309:22", "e409:28"], visits: [] });
    next();
    expect(seen().visits).toEqual(["2 events", "2 events"]);
    expect(text("[data-gap]")).toEqual(["18 quiet min"]);
    next();
    expect(seen().events).toContain("e509:13");
    // The late event is in, the old answer is not yet rewritten.
    expect(seen().visits).toEqual(["2 events", "2 events"]);
    expect(text("[data-gap]")).toEqual(["9 min", "9 min"]);
    next();
    expect(seen().visits).toEqual(["1 visit: 5 events, 28 min"]);
  });

  it("lists rider u1's events in the order they arrive, with the late one last", () => {
    render(<Inputs />);
    expect(rows("Rider u1's events, in the order they reach us")).toEqual([
      ["e1", "09:00", "first batch"],
      ["e2", "09:04", "first batch"],
      ["e3", "09:22", "first batch"],
      ["e4", "09:28", "first batch"],
      ["e5", "09:13", "later (late)"],
    ]);
  });

  it("shows the visits before, after, and after an upsert", () => {
    render(<LateEvent />);
    expect(screen.getAllByRole("radio").map((r) => r.textContent)).toEqual(["Before the late event", "Late event, rewritten", "Late event, upsert only"]);
    const choose = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));
    expect(rows("Before e5 arrives")).toEqual([
      ["09:00 to 09:04", "2"],
      ["09:22 to 09:28", "2"],
    ]);
    expect(body()).toContain("4 events counted in visits, 4 events sent.");
    choose("Late event, rewritten");
    expect(rows("e5 arrives and the visits are rebuilt")).toEqual([["09:00 to 09:28", "5"]]);
    expect(body()).toContain("5 events counted in visits, 5 events sent.");
    choose("Late event, upsert only");
    expect(rows("e5 arrives and rows are only added or updated")).toEqual([
      ["09:00 to 09:28", "5"],
      ["09:22 to 09:28", "2"],
    ]);
    expect(body()).toContain("7 events counted in visits, 5 events sent.");
  });

  it("shows what exactly ten minutes means under each rule", () => {
    render(<Boundary />);
    expect(rows("Rider u2: events at 10:00 and 10:10")).toEqual([
      ["10 minutes or more starts a new visit (ours)", "2 visits"],
      ["only more than 10 minutes does", "1 visit"],
    ]);
  });

  it("works the three SQL steps for rider u1", () => {
    render(<StepsTable />);
    expect(rows("The three steps for rider u1")).toEqual([
      ["e1", "09:00", "none", "1", "1"],
      ["e2", "09:04", "09:00", "0", "1"],
      ["e5", "09:13", "09:04", "0", "1"],
      ["e3", "09:22", "09:13", "0", "1"],
      ["e4", "09:28", "09:22", "0", "1"],
    ]);
  });

  it("shows the query that was run, without comments", () => {
    render(<SessionSql />);
    expect(body()).toContain("lag(event_at) OVER (PARTITION BY rider_id ORDER BY event_at, event_id)");
    expect(body()).toContain("interval '10 minutes'");
    expect(body()).not.toContain("--");
  });

  it("shows that repeats, a conflict, a crash and an erasure keep the visits right", () => {
    render(<Reruns />);
    const one = "1 visit: 5 events";
    const two = "2 visits: 2 and 2 events";
    expect(rows("What happens to rider u1's visits").map((r) => r[1])).toEqual([
      one,
      one,
      `${one}. The 09:17 copy is held`,
      `${two}, unchanged. Rerun: ${one}`,
      two,
    ]);
  });

  it("counts the client that never goes quiet", () => {
    render(<Heartbeat />);
    expect(body()).toContain("288 events in 1 visit");
  });

  it("states its assumptions beside the state estimate", () => {
    render(<Estimate />);
    // 1,000 x 1,200 s x 200 B = 240 MB; 50,000 x 200 B = 10 MB; ten times each.
    expect(body()).toContain("Estimated, assuming 1,000 events a second, 200 bytes each, kept for 20 minutes");
    for (const size of ["240 MB", "10 MB", "2.4 GB", "100 MB"]) expect(body()).toContain(size);
  });

  it("works the practice answers", () => {
    const answer = (only: 1 | 2 | 3 | 4) => {
      cleanup();
      render(<PracticeAnswer only={only} />);
      return body();
    };
    expect(answer(1)).toContain("12:00 to 12:08 (2 events) and 12:30 to 12:35 (2 events)");
    expect(answer(2)).toContain("12:00 to 12:08 (2 events), 12:19 to 12:19 (1 event) and 12:30 to 12:35 (2 events)");
    expect(answer(3)).toContain("12:00 to 12:19 (4 events) and 12:30 to 12:35 (2 events)");
    expect(answer(3)).toContain("deletes the visits that started at 12:00 and 12:19");
    expect(answer(4)).toContain("12:00 to 12:08 (2 events), 12:19 to 12:19 (1 event) and 12:30 to 12:35 (2 events)");
  });

  it("draws the three ways and the application parts", () => {
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["As events arrive", "Incremental batch", "Full recompute", "In production"]);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    expect(panel()).toContain("open visits");
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "Incremental batch" })));
    expect(panel()).toContain("delete, then insert");
    expect(panel()).not.toContain("open visits");
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "Full recompute" })));
    expect(panel()).toContain("every stored event");
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    for (const part of ["Rider mobile app", "Events API", "Event topic", "Event loader job", "Events table", "Session task", "Sessions table", "Review table", "Privacy service", "Live job", "Live database", "Reporting API", "Cache", "Product web app", "Alerting"]) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${part},`) }).length, part).toBeGreaterThan(0);
    }
  });

  it("drops a repeated event in the live job before counting, for a stated time", () => {
    const { job } = arch[SLUG].nodes.find((n) => n.id === "livejob")!;
    expect(job).toMatch(/drops a repeated event ID before counting/);
    expect(job).toMatch(/assumed 24 hours/);
  });

  it("puts the real writer on every production arrow into a store", () => {
    const { edges } = arch[SLUG];
    const into = (id: string) => edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(edges.length).toBeGreaterThan(0);
    expect(into("topic")).toEqual(["eventsapi"]);
    expect(into("events")).toEqual(["loader", "privacy"]);
    expect(into("task")).toEqual(["events", "privacy"]);
    expect(into("sessions")).toEqual(["task"]);
    expect(into("review")).toEqual(["task"]);
    expect(into("livedb")).toEqual(["livejob", "privacy"]);
    expect(into("cache")).toEqual(["report"]);
    expect(into("report")).toEqual(["livedb", "sessions"]);
  });
});

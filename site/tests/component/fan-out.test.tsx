// P19 page parts: what the reader sees, against values worked out by hand from content/claims/p19.md.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/fan-out";
import { AirflowLimits, AtOnce, Breaks, CloudLimits, PracticeAnswer, Race, Shapes, TenTimes } from "@/components/stages/fan-out/data";
import { Cases } from "@/components/stages/fan-out/picker";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "fan-out";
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
const choose = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));

function stage() {
  const { trace, stage: drawing } = parts();
  const { container } = render(
    <PlayerProvider id="p19" trace={trace}>
      <StepControls playerId="p19" />
      {drawing}
    </PlayerProvider>,
  );
  const text = (selector: string) => [...container.querySelectorAll(selector)].map((n) => n.textContent);
  return {
    outcome: () => [text("[data-loaded]")[0], text("[data-quarantined]")[0]],
    manifest: () => text("[data-manifest]"),
    connections: () => text("[data-connections]")[0],
    next: () => fireEvent.click(screen.getByRole("button", { name: "next" })),
  };
}

describe("fan-out", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("walks 200 files at 16: split, one takes the other path, then all are accounted for", () => {
    const s = stage();
    expect(s.outcome()).toEqual(["waiting", "waiting"]);
    expect(s.manifest()).toEqual(["200 zones expected", "no outcomes yet"]);
    expect(s.connections()).toBe("16 of 20 connections");
    s.next();
    expect(s.outcome()).toEqual(["working", "waiting"]);
    s.next();
    expect(s.outcome()).toEqual(["199 files", "1 file"]);
    s.next();
    expect(s.manifest()).toEqual(["199 loaded + 1 quarantined = 200", "published about 01:39"]);
  });

  it("is too slow one at a time and publishes nothing at 128", () => {
    const s = stage();
    s.next();
    s.next();
    s.next();
    choose("1");
    expect(s.manifest()).toEqual(["199 loaded + 1 quarantined = 200", "published 11:00, after 06:00"]);
    choose("128");
    expect(s.connections()).toBe("needs 128, the database allows 20");
    expect(s.outcome()).toEqual(["incomplete", "incomplete"]);
    expect(s.manifest()).toEqual(["some zones have no outcome", "nothing is published"]);
  });

  it("gives the condition for each shape of fan-out", () => {
    render(<Shapes />);
    expect(rows("Which shape fits").map((r) => r[0])).toEqual(["A few fixed tasks", "One task per item", "One engine job", "A queue per consumer"]);
  });

  it("answers each rerun case as the publish rule does", () => {
    render(<Cases />);
    const seen = () => rows(screen.getByRole("table").querySelector("caption")!.textContent!).map((r) => [r[1], r[2]]);
    expect(seen()).toEqual([
      ["applied", "8"],
      ["duplicate", "8"],
      ["applied", "9"],
      ["stale, refused", "9"],
      ["conflict, held", "9"],
    ]);
    choose("Odd arrivals");
    expect(seen()).toEqual([
      ["refused", "9"],
      ["stale, refused", "9"],
      ["duplicate", "9"],
    ]);
    choose("The bad file, fixed");
    expect(seen()).toEqual([
      ["conflict, held", "9"],
      ["applied", "11"],
      ["stale, refused", "11"],
    ]);
  });

  it("says what a crash and a slot changing under the join do", () => {
    render(<Race />);
    expect(body()).toContain("the join publishes nothing");
    expect(body()).toContain("reads again, and publishes 9 rides");
    expect(body()).toContain("refused as stale");
  });

  it("states time and connections at each width, labelled as an estimate", () => {
    render(<AtOnce />);
    expect(body()).toContain("Estimated, assuming");
    expect(rows("200 files, by how many run at once")).toEqual([
      ["1", "600 min, ends 11:00", "1 of 20"],
      ["16", "39 min, ends 01:39", "16 of 20, 4 spare"],
      // Over the limit nothing finishes; the 6 minutes holds only with unlimited connections.
      ["128", "not all finish (6 min, ends 01:06, only with no connection limit)", "128, over the 20"],
    ]);
  });

  it("finds the first limit at ten times the zones", () => {
    render(<TenTimes />);
    // 2,000 x 3 = 6,000 minutes of work; 01:00 to 06:00 is 300 minutes; 6,000 / 300 = 20.
    // 1,024 tasks is passed first; the window is the next wall.
    expect(body()).toContain("first limit you meet is the list");
    expect(body()).toContain("1,600 zones");
    expect(body()).toContain("6,000");
    expect(body()).toContain("07:30");
    expect(body()).toContain("07:15");
    expect(body()).toContain("all 20 connections");
  });

  it("names the real limits, five rows at most in each table", () => {
    render(<><AirflowLimits /><CloudLimits /></>);
    expect(rows("Airflow settings").map((r) => r[0])).toEqual(["max_map_length", "default_pool", "max_active_tis_per_dag", "max_active_tasks_per_dag", "parallelism"]);
    const cloud = rows("Step Functions and Snowflake");
    expect(cloud.length).toBe(5);
    expect(cloud.find((r) => r[0] === "Distributed Map")![1]).toContain("up to 10,000");
  });

  it("repairs a quarantined file with a new version, not a replay of the old one", () => {
    render(<Breaks />);
    const found = rows("Five ways a fan-out breaks");
    expect(found.map((r) => r[0])).toEqual(["Join skipped", "Empty zone list", "New file type", "Database full", "Corrupt file"]);
    expect(found[2][2]).toContain("as a new version");
    expect(found[0][2]).toContain("none_failed_min_one_success");
  });

  it("works the practice answers", () => {
    const answer = (only: 1 | 2 | 3 | 4 | 5) => {
      cleanup();
      render(<PracticeAnswer only={only} />);
      return body();
    };
    // (89 x 4 + 40) / 10 = 39.6, longest 40. Big file last: 80 files by minute 32, then 32 + 40 = 72.
    expect(answer(1)).toContain("40 minutes");
    expect(answer(2)).toContain("minute 72");
    expect(answer(3)).toContain("1.1%");
    expect(answer(3)).toContain("2.2%");
    expect(answer(4)).toContain("Default");
    expect(answer(5)).toContain("skipped");
  });

  it("draws the three shapes and the application parts", () => {
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Split all", "Choose one", "Copy each", "In production"]);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    for (const part of ["Export jobs", "Zone files", "Registry table", "List task", "Slot table", "Worker task", "Quarantine files", "Join task", "Facts table", "Report API", "Cache", "Operations web app", "Monitor job", "Alerting"]) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${part},`) }).length, part).toBeGreaterThan(0);
    }
  });

  it("gives every store its real writer and the monitor both things it watches", () => {
    const { edges } = arch[SLUG];
    const into = (id: string) => edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(edges.length).toBeGreaterThan(0);
    expect(into("files")).toEqual(["export"]);
    expect(into("slots")).toEqual(["list", "workers"]);
    // The join cannot know who is expected without reading that table.
    expect(into("join")).toEqual(["slots"]);
    expect(into("quarantine")).toEqual(["workers"]);
    expect(into("facts")).toEqual(["join"]);
    expect(into("cache")).toEqual(["api"]);
    // A skipped join leaves the manifest full, so only the published day shows it.
    expect(into("monitor")).toEqual(["facts", "registry", "slots"]);
  });

  const job = (id: string) => arch[SLUG].nodes.find((n) => n.id === id)!.job;

  it("compares the published zone versions with the slots, so a skipped correction is seen", () => {
    expect(job("facts")).toContain("each zone's file version and outcome");
    expect(job("monitor")).toContain("compares each published zone version and outcome with the latest ready version in the slot table");
    expect(job("monitor")).toContain("older than an assumed 10 minutes");
    expect(job("monitor")).toContain("registry");
    render(<Breaks />);
    expect(rows("Five ways a fan-out breaks")[0][1]).toContain("differ from the slots 10 minutes on");
  });

  it("stores and caches the quarantine list the report shows", () => {
    expect(job("facts")).toContain("quarantine list");
    expect(job("cache")).toContain("quarantine list");
  });

  it("says where an empty zone list comes from and checks it against the registry", () => {
    render(<Breaks />);
    const row = rows("Five ways a fan-out breaks")[1];
    expect(row[1]).toContain("a file listing or a broken query");
    expect(row[2]).toContain("zone registry");
  });
});

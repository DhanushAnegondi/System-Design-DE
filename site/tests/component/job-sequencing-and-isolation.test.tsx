// P17 page parts: what the reader sees, against values worked out by hand from content/claims/p17.md.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/job-sequencing-and-isolation";
import { Failures, FixRerun, Mails, PracticeAnswer, Published, Refused, Sizes, Steps } from "@/components/stages/job-sequencing-and-isolation/data";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "job-sequencing-and-isolation";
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

function stage() {
  const { trace, stage: drawing } = parts();
  const { container } = render(
    <PlayerProvider id="p17" trace={trace}>
      <StepControls playerId="p17" />
      {drawing}
    </PlayerProvider>,
  );
  return {
    states: () => [...container.querySelectorAll("[data-step-row]")].map((n) => n.getAttribute("data-state")),
    cost: () => [...container.querySelectorAll("[data-cost]")].map((n) => n.textContent),
    next: () => fireEvent.click(screen.getByRole("button", { name: "next" })),
    choose: (name: string) => fireEvent.click(screen.getByRole("radio", { name })),
  };
}

describe("job sequencing and isolation", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("walks a failure at totals: one task starts over, five tasks rerun one step", () => {
    const s = stage();
    expect(s.states()).toEqual(["waiting", "waiting", "waiting", "waiting", "waiting"]);
    s.next();
    expect(s.states()).toEqual(["done", "done", "done", "failed", "waiting"]);
    expect(s.cost()).toEqual([]);
    s.next();
    expect(s.states()).toEqual(["again", "again", "again", "again", "waiting"]);
    s.next();
    expect(s.cost()).toEqual(["65 minutes repeated", "1 report email"]);
    s.choose("Five tasks");
    expect(s.states()).toEqual(["kept", "kept", "kept", "again", "done"]);
    expect(s.cost()).toEqual(["5 minutes repeated", "1 report email"]);
  });

  it("shows the second email when one script fails after sending", () => {
    const s = stage();
    s.choose("At report");
    s.next();
    s.next();
    s.next();
    expect(s.cost()).toEqual(["66 minutes repeated", "2 report emails"]);
    s.choose("Five tasks");
    expect(s.cost()).toEqual(["1 minute repeated", "1 report email", "mail service refuses the repeated key"]);
  });

  it("lists what each step reads and stores", () => {
    render(<Steps />);
    expect(rows("The five steps of one ride day").map((r) => [r[0], r[2]])).toEqual([
      ["pull, 20 min", "raw file"],
      ["load, 10 min", "staging rows"],
      ["facts, 30 min", "ride facts"],
      ["totals, 5 min", "station totals"],
      ["report, 1 min", "sent log line"],
    ]);
  });

  it("counts repeated minutes and emails for each failing step", () => {
    render(<Failures />);
    expect(rows("Rerun cost by failing step")).toEqual([
      ["load", "30 min, 1 email", "10 min, 1 email"],
      ["facts", "60 min, 1 email", "30 min, 1 email"],
      ["totals", "65 min, 1 email", "5 min, 1 email"],
      ["report, after the send", "66 min, 2 emails", "1 min, 1 email"],
    ]);
  });

  it("shows which attempts publish and which are refused or held", () => {
    render(<><Published /><Refused /></>);
    expect(rows("Retries and a newer input").map((r) => [r[1], r[2]])).toEqual([
      ["applied", "A 2, B 1"],
      ["duplicate", "A 2, B 1"],
      ["crashed", "A 2, B 1"],
      ["applied", "A 2, B 2"],
      ["duplicate", "A 2, B 2"],
    ]);
    expect(rows("Late and mismatched writes").map((r) => r[1])).toEqual(["stale, refused", "conflict, held", "stale, refused"]);
    expect(body()).toContain("version 3 stays: A 3, B 2");
  });

  it("publishes a fixed step only under a higher fix number, and passes on only changed results", () => {
    render(<FixRerun />);
    expect(rows("A rerun after a code fix").map((r) => [r[1], r[2], r[3]])).toEqual([
      ["conflict, held", "0", "A 3, B 1"],
      ["crashed", "0", "A 3, B 1"],
      ["stale, refused", "0", "A 3, B 1"],
      ["applied", "1", "A 2, B 2"],
    ]);
    expect(rows("What arrives after the fix").map((r) => [r[1], r[2], r[3]])).toEqual([
      ["stale, refused", "1", "A 2, B 2"],
      ["stale, refused", "1", "A 2, B 2"],
      ["applied", "2", "A 2, B 2"],
    ]);
    expect(rows("What totals and the report receive").map((r) => r.slice(1))).toEqual([
      ["1", "applied", "1", "1"],
      ["2", "applied", "2", "2"],
      ["2", "duplicate", "2", "2"],
    ]);
  });
  it("shows how many emails each crash case sends", () => {
    render(<Mails />);
    expect(rows("Report emails by case").map((r) => r[1])).toEqual(["1", "1", "2", "2"]);
  });

  it("states the sizing with its assumptions", () => {
    render(<Sizes />);
    expect(body()).toContain("Estimated, assuming");
    expect(rows("The nightly run as data grows")).toEqual([
      ["today", "66 min", "294 min to spare", "36 min"],
      ["5 times", "330 min", "30 min to spare", "180 min"],
      ["10 times", "660 min", "300 min late", "360 min"],
    ]);
    expect(body()).toContain("100 minutes");
  });

  it("works the practice answers", () => {
    const answer = (only: 1 | 2 | 3 | 4 | 5) => {
      cleanup();
      render(<PracticeAnswer only={only} />);
      return body();
    };
    // 02:00 + 12 = 02:12, + 8 = 02:20, C fails 02:45, retry 02:50 to 03:15, D 03:20, E 03:22.
    expect(answer(1)).toContain("03:22");
    expect(answer(1)).toContain("8 minutes to spare");
    expect(answer(2)).toContain("03:42");
    expect(answer(2)).toContain("12 minutes late");
    expect(answer(3)).toContain("B, C, D and E");
    expect(answer(3)).toContain("Raise B's fix number");
    expect(answer(4)).toContain("Number 40 is sent again unless");
    expect(answer(5)).toContain("attempt number");
  });

  it("draws the choices and the application parts", () => {
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["One task", "Five tasks", "Two Dags", "In production"]);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    for (const part of ["App database", "Pull task", "Raw files", "Load task", "Staging table", "Facts task", "Facts table", "Totals task", "Totals table", "Report task", "Sent log table", "Mail service", "Report API", "Cache", "Finance web app", "Airflow", "Alerting"]) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${part},`) }).length, part).toBeGreaterThan(0);
    }
  });

  it("puts a task between every two stores on the production board", () => {
    const { edges } = arch[SLUG];
    const into = (id: string) => edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(edges.length).toBeGreaterThan(0);
    expect(into("raw")).toEqual(["pull"]);
    expect(into("staging")).toEqual(["load"]);
    expect(into("facts")).toEqual(["factsjob"]);
    expect(into("totals")).toEqual(["totalsjob"]);
    expect(into("sentlog")).toEqual(["report"]);
    expect(into("mail")).toEqual(["report"]);
    expect(into("cache")).toEqual(["api"]);
  });

  it("draws a control edge from Airflow to every task it starts", () => {
    const runs = arch[SLUG].edges.filter((e) => e.from === "airflow" && e.kind === "schedule");
    expect(runs.map((e) => e.to).sort()).toEqual(["factsjob", "load", "pull", "report", "totalsjob"]);
    expect(new Set(runs.map((e) => e.label))).toEqual(new Set(["run"]));
  });
});

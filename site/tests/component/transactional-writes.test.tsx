// P10 page parts: what the reader sees, against values worked out by hand from content/claims/p10.md.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/transactional-writes";
import {
  Estimate, KeyedStep, PracticeAnswer, ReadPosition, SecondRun, TwoReads, WhatKafkaRuns,
} from "@/components/stages/transactional-writes/data";
import { Consumers, Writes } from "@/components/stages/transactional-writes/picker";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "transactional-writes";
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

describe("transactional writes", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("walks the night bill: nothing is readable before the commit, then everything", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="p10" trace={trace}>
        <StepControls playerId="p10" />
        {stage}
      </PlayerProvider>,
    );
    const ids = (side: string) => [...container.querySelectorAll(`[data-side="${side}"] [data-row]`)].map((el) => el.getAttribute("data-row")).join(" ");
    const seen: string[] = [];
    expect(trace.steps).toHaveLength(8);
    for (let i = 0; i < 8; i++) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      seen.push(`${ids("job")} | ${ids("reader")} | ${container.querySelector("[data-note]")!.textContent}`);
    }
    expect(seen).toEqual([
      "total run |  | transaction open",
      "c1 c2 total run |  | transaction open",
      "c1 c2 total run |  | c3 -150 refused: 23514",
      "c1 c2 total run |  | next statement refused: 25P02",
      " |  | rolled back",
      "c1 c2 c3 total run |  | transaction open",
      " | c1 c2 c3 total run | committed",
      " | c1 c2 c3 total run | already billed: nothing written",
    ]);
  });

  it("shows what is left when each row is saved alone and when all are one transaction", () => {
    render(<Writes />);
    expect(screen.getAllByRole("radio").map((r) => r.textContent)).toEqual(["Row by row", "One transaction"]);
    expect(rows("Rows left to read")).toEqual([["after c3 is refused", "2"]]);
    fireEvent.click(screen.getByRole("radio", { name: "One transaction" }));
    expect(rows("Rows another session counts")).toEqual([
      ["before c3 is refused", "0", "0", "0"],
      ["after rollback", "0", "0", "0"],
    ]);
  });

  it("shows which offsets each consumer is given", () => {
    render(<Consumers />);
    expect(screen.getAllByRole("radio").map((r) => r.textContent)).toEqual(["read_uncommitted", "read_committed"]);
    const given = () => {
      const items = [...screen.getByRole("list").querySelectorAll("li")];
      expect(items).toHaveLength(7);
      return items.filter((li) => li.hasAttribute("data-given")).map((li) => `${li.getAttribute("data-offset")} ${li.getAttribute("data-value")}`);
    };
    expect(given()).toEqual(["0 a1", "1 a2", "3 b1", "4 b2", "6 p1"]);
    fireEvent.click(screen.getByRole("radio", { name: "read_committed" }));
    expect(given()).toEqual(["0 a1", "1 a2", "6 p1"]);
    expect(screen.getByRole("list").querySelectorAll("li")[2].textContent).toContain("commit marker");
    expect(screen.getByRole("list").querySelectorAll("li")[5].textContent).toContain("abort marker");
  });

  it("shows that two reads in one transaction can disagree", () => {
    render(<TwoReads />);
    expect(rows("A report that reads on both sides of the commit")).toEqual([
      ["Read Committed", "none", "700 for 3 charges"],
      ["Repeatable Read", "none", "none"],
    ]);
  });

  it("shows the run record statement and what a second run gets", () => {
    render(<><KeyedStep /><SecondRun /></>);
    expect(body()).toContain("ON CONFLICT DO NOTHING");
    expect(body()).not.toContain("%(");
    expect(rows("A second run for the same night")).toEqual([
      ["same rows again", "already billed"],
      ["c3 is 175", "refused"],
      ["same rows, first still open", "waits, then already billed"],
    ]);
    expect(body()).toContain("3 charges and a total of 700");
  });

  it("shows the read position around the aborted transaction", () => {
    render(<ReadPosition />);
    expect(rows("The committed read position")).toEqual([
      ["r1 processed and committed", "1"],
      ["r2 processed, then aborted", "1"],
      ["r2 processed again, committed", "2"],
    ]);
    expect(body()).toContain("own position was 2");
    expect(body()).toContain("gets r1, r2");
    expect(body()).toContain("gets r1, r2, r2");
    expect(body()).toContain("given no input again");
  });

  it("says what the other Kafka runs showed", () => {
    render(<><WhatKafkaRuns only="both" /><WhatKafkaRuns only="open" /><WhatKafkaRuns only="fenced" /></>);
    expect(body()).toContain("given r1 from both topics");
    expect(body()).toContain("given r1, r2 from both");
    expect(body()).toContain("not even x2");
    expect(body()).toContain("given x1, x2");
    expect(body()).toContain("_FENCED");
  });

  it("states its assumption beside the estimate", () => {
    render(<Estimate />);
    expect(body()).toMatch(/Estimated, assuming 1,000,000 charges written at 20,000 rows a second/);
    expect(body()).toContain("about 50 s");
  });

  it("works the practice answers", () => {
    const answer = (only: 1 | 2 | 3 | 4 | 5 | 6) => {
      cleanup();
      render(<PracticeAnswer only={only} />);
      return body();
    };
    expect(answer(1)).toContain("2 charges stay. In one transaction, 0.");
    expect(answer(2)).toContain("3. Without the run record, 6");
    expect(answer(3)).toContain("Refused");
    expect(answer(3)).toContain("700");
    expect(answer(4)).toContain("read_committed: a1, a2, p1. read_uncommitted: a1, a2, b1, b2, p1.");
    expect(answer(5)).toContain("0, 1 and 6");
    expect(answer(5)).toContain("2 and 5");
    expect(answer(6)).toContain("skipped");
  });

  it("draws the three boards and the application parts", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    const open = (name: string) => act(() => void fireEvent.click(screen.getByRole("tab", { name })));
    expect(panel()).toContain("2 charges stay");
    open("One commit");
    expect(panel()).toContain("all 5 rows, or none");
    open("In Kafka");
    expect(panel()).toContain("given a1, a2, p1");
    open("In production");
    expect(panel()).not.toContain("Not captured");
    for (const part of ["Rider web app", "Ride API", "App database", "Ride-ends topic", "Fare service", "Fare topics", "Offsets topic", "Notification service", "Operations service", "Finance web app", "Billing job", "Billing database", "Billing API", "Cache", "Alerting"]) {
      expect(screen.getAllByRole("button", { name: new RegExp(`^${part},`) }).length, part).toBeGreaterThan(0);
    }
    fireEvent.click(screen.getAllByRole("button", { name: /^Fare topics,/ })[0]);
    expect(panel()).toContain("zone-fare-totals");
  });

  it("puts the real writer on every production arrow into a store", () => {
    const { edges } = arch[SLUG];
    const into = (id: string) => edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(into("appdb")).toEqual(["rideapi"]);
    expect(into("rideends")).toEqual(["rideapi"]);
    expect(into("topics")).toEqual(["fare"]);
    expect(into("offsets")).toEqual(["fare"]);
    expect(into("billdb")).toEqual(["billjob"]);
    expect(into("cache")).toEqual(["billapi"]);
    expect(into("billjob")).toEqual(["appdb"]);
    expect(into("finance")).toEqual(["billapi", "ops"]);
  });
});

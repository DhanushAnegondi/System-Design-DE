// P02 page parts: what the reader sees, against values worked out by hand from content/claims/p02.md.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { place } from "@/components/preview/layout";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/replication-with-transformation";
import {
  Crash, Estimate, Guessing, Joins, NewColumn, NewKey, PracticeAnswer, PracticeRows, ReadSql, Rules, Snapshot, Where,
} from "@/components/stages/replication-with-transformation/data";
import { Picker } from "@/components/stages/replication-with-transformation/picker";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "replication-with-transformation";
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

describe("replication with transformation", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("steps through the captured copy runs", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="p02" trace={trace}>
        <StepControls playerId="p02" />
        {stage}
      </PlayerProvider>,
    );
    const seen: string[] = [];
    for (let i = 0; i < trace.steps.length; i++) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      seen.push([...container.querySelectorAll("[data-fact]")].map((li) => li.getAttribute("data-fact")).join(" "));
    }
    expect(seen).toEqual([
      "riders:6 columns:6",
      "riders:6 tickets:4",
      "t1:u02 t2:u01 t3:u01 t4:none",
      "t1:none t2:none t3:none t4:none",
      "t1:u02 t2:u01 t3:u01 t4:none",
      "this:t1,t2,t3,t4 next:t1,t2,t3,t4,t5",
      "before:north inside:south after:north rerun:south",
      "asis:42601 masked:5",
      "view:6 table:42501",
    ]);
  });

  it("shows what each of the three ways stores and what the analyst reads", () => {
    render(<Picker />);
    expect(screen.getAllByRole("radio").map((r) => r.textContent)).toEqual(["As-is", "Masked on copy", "Masked at read"]);
    const stored = () => rows("What the copy stores, first three riders");
    expect(stored()[0]).toEqual(["u01", "Asha Rao", "asha@example.com", "555-0101", "1990-03-14", "north"]);
    expect(screen.queryByRole("table", { name: "What the analyst reads, first three riders" })).toBeNull();

    fireEvent.click(screen.getByRole("radio", { name: "Masked on copy" }));
    expect(stored()).toEqual([
      ["u01", "862bea8c…", "01", "1990", "north"],
      ["u02", "9be60302…", "02", "1985", "east"],
      ["u03", "70ce00f3…", "empty", "1998", "south"],
    ]);
    expect(body()).not.toContain("Asha Rao");

    fireEvent.click(screen.getByRole("radio", { name: "Masked at read" }));
    expect(stored()[1]).toEqual(["u02", "Ben Ode", "Ben@Example.com", "555-0102", "1985-07-02", "east"]);
    expect(rows("What the analyst reads, first three riders")).toEqual([
      ["u01", "example.com", "01", "1990", "north"],
      ["u02", "Example.com", "02", "1985", "east"],
      ["u03", "example.com", "empty", "1998", "south"],
    ]);
    expect(body()).toContain("permission denied");
  });

  it("shows the source query that masks, with no comments or driver marks", () => {
    render(<ReadSql />);
    expect(body()).toContain("hmac(nullif(lower(btrim(email)), ''), :key::text, 'sha256')");
    expect(body()).toContain("right(phone, 2)");
    expect(body()).not.toContain("%(");
    expect(body()).not.toContain("--");
    expect(body()).not.toContain("full_name");
  });

  it("gives each column its rule with one rider's values", () => {
    render(<Rules />);
    expect(rows("The rules, shown on rider u02")).toEqual([
      ["name", "dropped", "Ben Ode", "not copied"],
      ["email", "keyed token", "Ben@Example.com", "9be60302…"],
      ["phone", "last two digits", "555-0102", "02"],
      ["birth date", "year only", "1985-07-02", "1985"],
    ]);
  });

  it("says what a new source column does to each job", () => {
    render(<NewColumn />);
    expect(rows("After adding national_id to the source")).toEqual([
      ["as-is, no column list", "fails with error 42601"],
      ["masked, columns named", "runs, same five columns"],
    ]);
  });

  it("shows the ticket that arrived between the two reads", () => {
    render(<Snapshot />);
    expect(body()).toContain("This run copied t1, t2, t3, t4");
    expect(body()).toContain("the next run copied t5 as well");
  });

  it("shows the old copy surviving a crash before commit", () => {
    render(<Crash />);
    expect(rows("Rider u01's zone in the copy")).toEqual([
      ["before the run", "north"],
      ["inside the open transaction", "south"],
      ["after the session closed", "north"],
      ["after the next run", "south"],
    ]);
  });

  it("shows which tickets join with and without lower-casing", () => {
    render(<Joins />);
    expect(rows("Which rider each ticket joins to")).toEqual([
      ["t1", "u02", "no rider"],
      ["t2", "u01", "u01"],
      ["t3", "u01", "u01"],
      ["t4", "no rider", "no rider"],
    ]);
  });

  it("counts the guessed phones and the matches a new key loses", () => {
    render(<><Guessing /><NewKey /></>);
    expect(body()).toContain("100 candidate numbers matched 5 of the 5 stored phones");
    expect(body()).toContain("matched 0 of the keyed values");
    expect(body()).toContain("0 tickets found a rider");
    expect(body()).toContain("3 tickets found a rider again");
  });

  it("compares the two places to mask", () => {
    render(<Where />);
    expect(rows("Mask on copy against mask at read")).toHaveLength(3);
    expect(rows("Mask on copy against mask at read")[0]).toEqual(["the copy stores", "masked values", "real values"]);
  });

  it("states its assumptions beside the estimated numbers", () => {
    render(<Estimate />);
    // 1,000,000 x 200 bytes = 200,000,000; 1,000,000 x 64 = 64,000,000.
    expect(body()).toMatch(/Estimated, assuming 1,000,000 riders of 200 bytes/);
    expect(body()).toContain("200 MB");
    expect(body()).toContain("64 MB");
    expect(body()).toContain("64 hex characters");
  });

  it("supplies every practice value and the worked answer", () => {
    render(<PracticeRows />);
    expect(rows("Source riders")).toEqual([
      ["u01", "asha@example.com", "555-0101", "1990-03-14"],
      ["u02", "Ben@Example.com", "555-0102", "1985-07-02"],
      ["u03", "chen@example.com", "no phone", "1998-11-23"],
    ]);
    expect(rows("Support tickets")).toEqual([
      ["t1", "ben@example.com"],
      ["t2", "asha@example.com"],
      ["t3", "asha@example.com"],
      ["t4", "nobody@example.com"],
    ]);
    cleanup();
    render(<PracticeAnswer only="values" />);
    expect(body()).toContain("u01: phone 01, birth year 1990");
    expect(body()).toContain("u03: phone empty");
    cleanup();
    render(<PracticeAnswer only="joins" />);
    expect(body()).toContain("3 tickets join (t1, t2, t3)");
    expect(body()).toContain("2 join (t2, t3)");
  });

  it("draws the three ways and the application parts", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    const open = (name: string) => act(() => void fireEvent.click(screen.getByRole("tab", { name })));
    expect(panel()).toContain("6 riders, 6 columns");
    open("Mask on copy");
    expect(panel()).toContain("9be60302…");
    open("Mask at read");
    expect(panel()).toContain("permission denied");
    open("In production");
    expect(panel()).not.toContain("Not captured");
    for (const part of ["Rider web app", "Account API", "App database", "Secret store", "Copy job", "Analytics database", "Reporting API", "Report cache", "Analyst web app", "Alerting"]) {
      expect(screen.getAllByRole("button", { name: new RegExp(`^${part}`) }).length, part).toBeGreaterThan(0);
    }
  });

  it("keeps a job or service between stores, and no thread behind a box", () => {
    const topic = arch[SLUG];
    const stores = ["db", "secret", "analytics", "cache"];
    expect(stores.every((id) => topic.nodes.some((n) => n.id === id))).toBe(true);
    expect(topic.edges.length).toBeGreaterThan(0);
    expect(topic.edges.filter((e) => stores.includes(e.from) && stores.includes(e.to))).toEqual([]);
    for (const narrow of [false, true]) {
      const { boxes, edges } = place(topic, narrow);
      const behind: string[] = [];
      for (const { edge, curve } of edges) {
        for (let t = 0; t <= 1; t += 0.02) {
          const at = (i: 0 | 1) => (1 - t) ** 3 * curve[0][i] + 3 * (1 - t) ** 2 * t * curve[1][i] + 3 * (1 - t) * t ** 2 * curve[2][i] + t ** 3 * curve[3][i];
          const [x, y] = [at(0), at(1)];
          for (const [id, b] of Object.entries(boxes)) {
            if (id !== edge.from && id !== edge.to && x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) behind.push(`${edge.from}-${edge.to} behind ${id}`);
          }
        }
      }
      expect([...new Set(behind)], narrow ? "phone" : "wide").toEqual([]);
    }
  });
});

// P16 page parts: what the reader sees, against values worked out by hand from the claim sheet.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/ordered-delivery";
import { Batches, Checked, Estimate, Hole, NaiveArrival, NewTopic, NextOnly, Partitions, PracticeRows, ReceiverStatement, Requests, Resend, RetrySwap } from "@/components/stages/ordered-delivery/data";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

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

/** The records of each request and the line under them, for the four steps of one sender. */
function walk(sender: string) {
  const { trace, stage } = parts();
  const { container } = render(
    <PlayerProvider id="p16" trace={trace}>
      <StepControls playerId="p16" />
      {stage}
    </PlayerProvider>,
  );
  act(() => void fireEvent.click(screen.getByRole("radio", { name: sender })));
  const seen: [string[], string][] = [];
  for (let i = 0; i < 4; i++) {
    fireEvent.click(screen.getByRole("button", { name: "next" }));
    seen.push([[...container.querySelectorAll("[data-record]")].map((g) => g.textContent!), container.querySelector("[data-said]")!.textContent!]);
  }
  expect(document.querySelector("[data-simulated]")!.textContent).toBe("simulated");
  expect(document.body.textContent).not.toMatch(/not captured/);
  return seen;
}

describe("ordered delivery", () => {
  it("is registered as a pattern concept page", () => {
    expect(pages.find((p) => p.slug === "ordered-delivery")?.kind).toBe("concept");
  });

  it("steps the naive sender until the oldest event arrives last", () => {
    expect(walk("Naive batches")).toEqual([
      [["b1#1 failed", "b2#1", "b1#2", "b3#1"], "b1 stored 2: map says locked"],
      [["b1#3", "b2#2"], "b1 stored 2, 3: map says repair"],
      [["b1#1"], "b1 stored 2, 3, 1: map says unlocked"],
      [[], "b1 stored 2, 3, 1: map says unlocked"],
    ]);
  });

  it("steps one event per bike in each request", () => {
    expect(walk("One per bike")).toEqual([
      [["b1#1 failed", "b2#1", "b3#1"], "b1 stored none: no status yet"],
      [["b1#1", "b2#2"], "b1 stored 1: map says unlocked"],
      [["b1#2"], "b1 stored 1, 2: map says locked"],
      [["b1#3"], "b1 stored 1, 2, 3: map says repair"],
    ]);
  });

  it("shows the captured partitions and record batches", () => {
    render(<><Partitions /><Batches /></>);
    expect(rows("Where the 9 events landed, in offset order")).toEqual([
      ["0", "b2#1, b2#2, b2#3"],
      ["1", "b3#1, b3#2, b3#3"],
      ["2", "b1#1, b1#2, b1#3"],
    ]);
    expect(rows("Records in each record batch of each partition's log")).toEqual([
      ["batch.num.messages=1", "1, 1, 1", "1, 1, 1", "1, 1, 1"],
      ["linger.ms=1000", "3", "3", "3"],
    ]);
  });

  it("shows what the receiver does with each resent event and where each bike ends", () => {
    render(<><Resend /><ReceiverStatement /></>);
    expect(rows("Sent again after the 9, all appended to b1's partition")).toEqual([
      ["3", "b1#1 unlocked", "stale"],
      ["4", "b1#3 repair", "duplicate"],
      ["5", "b1#3 locked", "conflict"],
      ["6", "b1#4 retired", "applied"],
      ["7", "b1#2 locked", "stale"],
    ]);
    expect(rows("Where each bike ended")).toEqual([
      ["b1", "2, locked", "4, retired"],
      ["b2", "3, unlocked", "3, unlocked"],
      ["b3", "3, unlocked", "3, unlocked"],
    ]);
    const text = document.body.textContent!;
    expect(text).toContain("WHERE t.seq < excluded.seq");
    expect(text).toContain("held 1 event");
  });

  it("shows the hole and the new topic loss as this run saw them", () => {
    render(<><Hole /><NewTopic /></>);
    expect(rows("One record too large, one record per batch")).toEqual([
      ["b1#1", "stored", "0"],
      ["b1#2", "MSG_SIZE_TOO_LARGE", "none"],
      ["b1#3", "stored", "1"],
    ]);
    expect(rows("20 new topics in one run, 9 events each")).toEqual([
      ["sent at once", "10", "5", "7"],
      ["waited for each leader first", "10", "0", "0"],
    ]);
    expect(document.body.textContent).toContain("In this run");
  });

  it("labels the retry swap simulated", () => {
    render(<RetrySwap />);
    const text = document.body.textContent!;
    expect(text).toMatch(/^simulated/);
    expect(text).not.toContain("not captured");
    expect(text).toContain("b1#3, b1#1, b1#2");
    expect(text).toContain("locked");
  });

  it("computes the throughput limit from its stated assumptions", () => {
    render(<Estimate />);
    const text = document.body.textContent!;
    expect(text).toMatch(/Estimated/);
    expect(text).toContain(`${1000 / 20} requests a second`);
    expect(text).toContain(`${((1000 / 20) * 500).toLocaleString("en-US")} records a second`);
    expect(text).toContain(`${200 - 1000 / 20} events each second`);
  });

  it("supplies the outbox and every worked answer", () => {
    render(<PracticeRows />);
    expect([...rows("The outbox, oldest first"), ...rows("The outbox, continued")]).toEqual([
      ["b1#1", "unlocked"], ["b2#1", "unlocked"], ["b1#2", "locked"], ["b3#1", "unlocked"], ["b1#3", "repair"], ["b2#2", "locked"],
    ]);
    cleanup();
    render(<><NaiveArrival /><Requests /><Checked /><NextOnly /></>);
    expect(document.body.textContent).toContain("b1 arrives 2, 3, 1");
    expect(rows("One event per bike in each request")).toEqual([
      ["1", "b1#1, b2#1, b3#1"], ["2", "b1#1, b2#2"], ["3", "b1#2"], ["4", "b1#3"],
    ]);
    expect(document.body.textContent).toContain("3 requests");
    expect(rows("The same arrivals through the sequence check")).toEqual([["2", "applied"], ["3", "applied"], ["1", "stale"]]);
    expect(rows("Applying only the next number")).toEqual([["2", "none", "2"], ["3", "none", "2, 3"], ["1", "1, 2, 3", "none"]]);
  });

  it("draws the partitions, the check, the packing and the application parts", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    const open = (name: string) => act(() => void fireEvent.click(screen.getByRole("tab", { name })));
    expect(panel()).toContain("b1#3 repair");
    open("Receiver check");
    expect(panel()).toContain("stale");
    open("One per bike");
    expect(panel()).toContain("b1#1, b2#2");
    open("In production");
    expect(panel()).not.toContain("Not captured");
    for (const part of ["Rider and repair apps", "Ride API", "Ride database", "Outbox relay", "Event topic", "Status consumer", "Status database", "Map API", "Station cache", "Map web app", "Monitoring job", "Alerting"]) {
      expect(screen.getAllByRole("button", { name: new RegExp(`^${part}`) }).length, part).toBeGreaterThan(0);
    }
  });
});

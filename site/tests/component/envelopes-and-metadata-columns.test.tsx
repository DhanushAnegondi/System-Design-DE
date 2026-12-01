// P13 page parts: what the reader sees, against values worked out by hand from content/claims/p13.md.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/envelopes-and-metadata-columns";
import {
  Console, Crashes, Estimate, KeyedOrAppended, NoEventId, PaymentRows, PracticeAnswer, Repeated, SameBytes, SameRow,
} from "@/components/stages/envelopes-and-metadata-columns/data";
import { Places } from "@/components/stages/envelopes-and-metadata-columns/picker";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "envelopes-and-metadata-columns";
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

describe("envelopes and metadata columns", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("walks the six deliveries and then all six again", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="p13" trace={trace}>
        <StepControls playerId="p13" />
        {stage}
      </PlayerProvider>,
    );
    const seen: string[] = [];
    expect(trace.steps).toHaveLength(7);
    for (let i = 0; i < 7; i++) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      const ids = [...container.querySelectorAll("[data-payment]")].map((el) => el.getAttribute("data-payment")).join(" ");
      seen.push(`${ids} | ${container.querySelector("[data-note]")!.textContent} | ${container.querySelector("[data-total]")!.textContent}`);
      // The held record never changes the stored amount of e1.
      expect(container.querySelector('[data-payment="e1"]')!.textContent).toContain("450");
    }
    expect(seen).toEqual([
      "e1 | accepted | 450 cents, 1 record read",
      "e1 e2 | accepted | 750 cents, 2 records read",
      "e1 e2 e3 | accepted | 1,650 cents, 3 records read",
      "e1 e2 e3 | duplicate: nothing added | 1,650 cents, 4 records read",
      "e1 e2 e3 | held: e1 now says 999 | 1,650 cents, 5 records read",
      "e1 e2 e3 e4 | accepted, producer empty | 2,150 cents, 6 records read",
      "e1 e2 e3 e4 | redelivery: no row changes | 2,150 cents, 6 records read",
    ]);
  });

  it("shows what an old reader gets in each of the three places", () => {
    render(<Places />);
    expect(screen.getAllByRole("radio").map((r) => r.textContent)).toEqual(["Header", "Envelope", "Column"]);
    const value = () => document.querySelector("[data-value]")!.textContent!;
    const reader = () => document.querySelector("[data-reader]")!.textContent!;
    expect(value()).toBe('{"ride_id": "r1", "amount_cents": 450}');
    expect(body()).toContain("producer: pay-1.4");
    expect(reader()).toContain("450 cents");
    fireEvent.click(screen.getByRole("radio", { name: "Envelope" }));
    expect(value()).toContain('"meta"');
    expect(reader()).toContain("no amount");
    expect(reader()).not.toContain("450");
    fireEvent.click(screen.getByRole("radio", { name: "Column" }));
    expect(value()).toBe('{"ride_id": "r1", "amount_cents": 450}');
    expect(reader()).toContain("450 cents");
    expect(rows("The row the loader keeps for e1")).toEqual([["e1", "450", "pay-1.4", "0"]]);
  });

  it("shows the bytes are the same with and without headers", () => {
    render(<SameBytes />);
    expect(body()).toContain("same fingerprint, 3fe77dd470aa");
    expect(body()).toContain("both read 450");
  });

  it("lists the four payment rows with the release that wrote each", () => {
    render(<PaymentRows />);
    expect(rows("Payments kept by the loader")).toEqual([
      ["e1", "450", "pay-1.4", "0"],
      ["e2", "300", "pay-1.4", "1"],
      ["e3", "900", "pay-1.5", "2"],
      ["e4", "500", "empty", "5"],
    ]);
  });

  it("prints the six records with their headers", () => {
    render(<Console />);
    const lines = document.querySelector("code")!.textContent!.split("\n");
    expect(lines).toHaveLength(6);
    expect(lines[4]).toContain("Offset:4");
    expect(lines[4]).toContain("999");
    expect(lines[5]).not.toContain("producer");
  });

  it("compares keyed rows with an append of every delivery", () => {
    render(<KeyedOrAppended />);
    expect(rows("Money kept after redelivery")).toEqual([
      ["six deliveries", "4 rows, 2,150 cents", "6 rows, 3,449 cents"],
      ["all six again", "4 rows, 2,150 cents", "12 rows, 6,898 cents"],
    ]);
  });

  it("shows both crash points", () => {
    render(<Crashes />);
    expect(rows("A crash on either side of the database commit")).toEqual([
      ["after commit", "1", "redelivery", "1"],
      ["before commit", "1", "accepted", "2"],
    ]);
    // Short headers keep four columns inside the 622px reading column at 1440.
    expect(screen.getAllByRole("columnheader").map((th) => th.textContent)).toEqual([
      "crash point", "rows after crash", "next read", "rows after rerun",
    ]);
  });

  it("says the arrival time makes a resend look different", () => {
    render(<SameRow />);
    expect(body()).toContain("2 different rows with ingested_at, and 1 without it");
  });

  it("shows two values under one header key", () => {
    render(<Repeated />);
    expect(rows("Reading the producer header after a forwarder added it again")).toEqual([
      ["take the first", "pay-1.4"],
      ["lastHeader", "forwarder-2.0"],
      ["all values", "pay-1.4, forwarder-2.0"],
    ]);
  });

  it("holds a record with no event_id", () => {
    render(<NoEventId />);
    expect(body()).toContain("held, with the reason “no event_id”, and the payment table stayed at 4 rows");
  });

  it("states its assumptions beside the estimate", () => {
    render(<Estimate />);
    expect(body()).toMatch(/Estimated, assuming 500 events a second/);
    for (const number of ["43,200,000 records", "8.64 GB", "6.48 GB", "45.36 GB", "453.6 GB"]) expect(body()).toContain(number);
  });

  it("works the practice answers", () => {
    const answer = (only: 1 | 2 | 3 | 4) => {
      cleanup();
      render(<PracticeAnswer only={only} />);
      return body();
    };
    expect(answer(1)).toContain("3 rows (e7, e8 and e9), 125 cents");
    expect(answer(2)).toContain("8 rows and 330 cents");
    expect(answer(3)).toContain("lastHeader gives new, and taking the first gives old");
    expect(answer(4)).toContain("no amount_cents at the top level");
  });

  it("draws the three boards and the application parts", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    const open = (name: string) => act(() => void fireEvent.click(screen.getByRole("tab", { name })));
    expect(panel()).toContain("who wrote it?");
    open("Beside it");
    expect(panel()).toContain("producer: pay-1.4");
    open("Twice");
    expect(panel()).toContain("4 payments");
    open("In production");
    for (const part of ["Rider web app", "Payment API", "App database", "Outbox publisher", "Payments topic", "Loader job", "Dead-letter topic", "Ledger database", "Snowflake sink", "Snowflake table", "Finance API", "Cache", "Finance web app", "Check job", "Alerting"]) {
      expect(screen.getAllByRole("button", { name: new RegExp(`^${part},`) }).length, part).toBeGreaterThan(0);
    }
  });

  it("puts the real writer on every production arrow into a store", () => {
    const { edges } = arch[SLUG];
    const into = (id: string) => edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(into("appdb")).toEqual(["api", "publisher"]);
    expect(into("topic")).toEqual(["publisher"]);
    expect(into("ledger")).toEqual(["loader"]);
    expect(into("dlq")).toEqual(["loader"]);
    expect(into("sftable")).toEqual(["sink"]);
    expect(into("cache")).toEqual(["finapi"]);
  });
});

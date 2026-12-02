// P05 page parts: what the reader sees, against values worked out by hand from the claim sheet.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/windowed-deduplication";
import { Crash, Estimate, PracticeAnswer, PracticeRows, Replay, Restart, Windows } from "@/components/stages/windowed-deduplication/data";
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

/** What the walkthrough says after each of the eight records, and the IDs it remembers at the end. */
function walk(choice: string) {
  const { trace, stage } = parts();
  const { container } = render(
    <PlayerProvider id="p05" trace={trace}>
      <StepControls playerId="p05" />
      {stage}
    </PlayerProvider>,
  );
  act(() => void fireEvent.click(screen.getByRole("radio", { name: choice })));
  const said: string[] = [];
  for (let i = 0; i < 8; i++) {
    fireEvent.click(screen.getByRole("button", { name: "next" }));
    said.push(container.querySelector("[data-said]")!.textContent!);
  }
  return { said, seen: [...container.querySelectorAll("[data-seen]")].map((g) => g.textContent) };
}

describe("windowed deduplication", () => {
  it("is registered as a pattern concept page", () => {
    expect(pages.find((p) => p.slug === "windowed-deduplication")?.kind).toBe("concept");
  });

  it("steps the eight records with a 10 minute window", () => {
    expect(walk("10 minutes")).toEqual({
      said: [
        "accepted: new ID",
        "accepted: new ID",
        "repeat: 2 min after 10:00, dropped",
        "accepted: new ID",
        // Exactly the window apart is still a copy.
        "repeat: 10 min after 10:01, dropped",
        "conflict: 7 min after 10:05, held",
        "accepted: 15 min after 10:00, past the window",
        "accepted: new ID",
      ],
      seen: ["e1first 10:15", "e2first 10:01", "e3first 10:05", "e4first 10:16"],
    });
  });

  it("changes the verdicts with the window the reader picks", () => {
    const one = walk("1 minute");
    expect(one.said[2]).toBe("accepted: 2 min after 10:00, past the window");
    expect(one.said[5]).toBe("accepted: 7 min after 10:05, past the window");
    cleanup();
    window.history.replaceState(null, "", "/");
    const twenty = walk("20 minutes");
    expect(twenty.said[6]).toBe("repeat: 15 min after 10:00, dropped");
    expect(twenty.seen[0]).toBe("e1first 10:00");
  });

  it("lists the offsets of each outcome for every captured window", () => {
    render(<Windows />);
    expect(rows("One run of the same 8 records per window")).toEqual([
      ["no rule", "all 8", "none", "none"],
      ["1 minute", "all 8", "none", "none"],
      ["10 minutes", "0, 1, 3, 6, 7", "2, 4", "5"],
      ["20 minutes", "0, 1, 3, 7", "2, 4, 6", "5"],
      ["for ever", "0, 1, 3, 7", "2, 4, 6", "5"],
    ]);
  });

  it("shows that IDs held in memory are lost by a restart", () => {
    render(<Restart />);
    expect(rows("A restart after offset 3, with a 10 minute window")).toEqual([
      ["process memory", "all but 2", "2", "none"],
      ["PostgreSQL table", "0, 1, 3, 6, 7", "2, 4", "5"],
    ]);
  });

  it("shows what another session sees after the crash and what a replay adds", () => {
    render(<><Crash /><Replay /></>);
    expect(rows("Killed before the commit for offset 3")).toEqual([
      ["outcome", "offsets 0, 1, 2"],
      ["readings", "offsets 0, 1"],
      ["seen", "e1, e2"],
      ["position", "next offset 3"],
    ]);
    expect(document.body.textContent).toContain("accepted offsets 0, 1, 3, 6, 7");
    expect(rows("All 8 records read again from offset 0")).toEqual([
      ["kept", "0", "no", "no"],
      ["cleared first", "0", "no", "no"],
    ]);
  });

  it("computes the state size from its stated assumptions", () => {
    render(<Estimate />);
    const fmt = (n: number) => n.toLocaleString("en-US");
    const text = document.body.textContent!;
    expect(text).toMatch(/Estimated/);
    expect(text).toContain(`about ${Math.round(10_000 / 60)} readings a second`);
    expect(text).toContain(`${fmt(10_000 * 10)} IDs, ${fmt(10_000 * 10 * 100)} bytes`);
    expect(text).toContain(`${fmt(10_000 * 24 * 60)} IDs, ${fmt(10_000 * 24 * 60 * 100)} bytes`);
  });

  it("supplies every practice value and the worked answer", () => {
    render(<PracticeRows />);
    expect([...rows("One partition, offsets 0 to 3"), ...rows("One partition, offsets 4 to 7")]).toEqual([
      ["0", "e1", "S1, 09:59, 3.0", "10:00"],
      ["1", "e2", "S2, 10:00, 4.0", "10:01"],
      ["2", "e1", "S1, 09:59, 3.0", "10:02"],
      ["3", "e3", "S1, 10:04, 3.5", "10:05"],
      ["4", "e2", "S2, 10:00, 4.0", "10:11"],
      ["5", "e3", "S1, 10:04, 9.9", "10:12"],
      ["6", "e1", "S1, 09:59, 3.0", "10:15"],
      ["7", "e4", "S2, 10:00, 4.0", "10:16"],
    ]);
    cleanup();
    render(<PracticeAnswer />);
    expect(rows("Offsets by outcome")).toEqual([
      ["10 minutes", "0, 1, 3, 6, 7", "2, 4", "5"],
      ["20 minutes", "0, 1, 3, 7", "2, 4, 6", "5"],
      ["10 minutes, memory lost after 3", "all but 2", "2", "none"],
    ]);
  });

  it("draws the rule, what slips past, the transaction and the application parts", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    const open = (name: string) => act(() => void fireEvent.click(screen.getByRole("tab", { name })));
    expect(panel()).toContain("conflict");
    open("What slips past");
    expect(panel()).toContain("15 min after");
    expect(panel()).toContain("new ID");
    expect(panel()).toContain("also accepted: 4 and 5");
    open("One transaction");
    expect(panel()).toContain("next offset 3");
    open("In production");
    expect(panel()).not.toContain("Not captured");
    for (const part of ["Fridge sensors", "Ingest API", "Dedup consumer", "Purge job", "Reporting API", "Latest cache", "Manager web app", "Monitoring job"]) {
      expect(screen.getAllByRole("button", { name: new RegExp(`^${part}`) }).length, part).toBeGreaterThan(0);
    }
  });
});

// P04 page parts: what the reader sees, against values worked out by hand from content/claims/p04.md.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/circuit-breaker";
import { Costs, CursorStory, Estimate, PracticeAnswer, Recovery } from "@/components/stages/circuit-breaker/data";
import { Policies } from "@/components/stages/circuit-breaker/picker";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "circuit-breaker";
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
const range = (from: number, to: number) => Array.from({ length: (to - from) / 10 + 1 }, (_, i) => from + i * 10);

describe("circuit breaker", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("walks the breaker through its states with the cursor", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="p04" trace={trace}>
        <StepControls playerId="p04" />
        {stage}
      </PlayerProvider>,
    );
    const seen: string[] = [];
    for (let i = 0; i < 9; i++) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      const at = (name: string) => container.querySelector(`[data-${name}]`)!.textContent!;
      seen.push(`${at("ticks")} | ${at("calls")} | ${at("state")} | ${at("cursor")}`);
    }
    expect(seen).toEqual([
      "0 to 50 s | 6 pulls succeed | closed | read up to 50 s",
      "60 s | call fails | closed | read up to 50 s",
      "70 s | call fails | closed | read up to 50 s",
      "80 s | call fails | open until 140 s | read up to 50 s",
      "90 to 130 s | 5 calls refused | open until 140 s | read up to 50 s",
      "140 s | trial call fails | open until 200 s | read up to 50 s",
      "150 to 190 s | 5 calls refused | open until 200 s | read up to 50 s",
      "200 s | trial pull succeeds | half-open | read up to 200 s",
      "210 s | trial pull succeeds | closed | read up to 210 s",
    ]);
  });

  it("shows what each of the three ways cost", () => {
    render(<Costs />);
    // 14, 42 and 4 failed calls at an assumed 3 s each.
    expect(rows("What each way cost, 0 to 290 s")).toEqual([
      ["No breaker", "30", "14", "0", "42 s"],
      ["Retry only", "58", "42", "0", "126 s"],
      ["Breaker", "20", "4", "10", "12 s"],
    ]);
    expect(body()).toMatch(/assumed 3 s/i);
    expect(body()).toMatch(/^simulated/);
    expect(body()).not.toMatch(/simulation|not a run/i);
  });

  it("shows every tick of the picked way", () => {
    render(<Policies />);
    const radios = screen.getAllByRole("radio");
    expect(radios.map((r) => r.textContent)).toEqual(["No breaker", "Retry only", "Breaker"]);
    const ticks = (word: string) =>
      within(screen.getByRole("list")).getAllByRole("listitem").filter((li) => li.textContent!.endsWith(word)).map((li) => parseInt(li.textContent!, 10));
    const choose = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));
    choose("No breaker");
    expect(within(screen.getByRole("list")).getAllByRole("listitem")).toHaveLength(30);
    expect(ticks("failed")).toEqual(range(60, 190));
    expect(ticks("refused")).toEqual([]);
    choose("Retry only");
    expect(ticks("failed x3")).toEqual(range(60, 190));
    choose("Breaker");
    expect(ticks("failed")).toEqual([60, 70, 80, 140]);
    expect(ticks("refused")).toEqual([...range(90, 130), ...range(150, 190)]);
    expect(ticks("ok")).toHaveLength(16);
  });

  it("shows that the breaker finds an earlier recovery late", () => {
    render(<Recovery />);
    expect(rows("Partner back at 150 s")).toEqual([
      ["No breaker", "150 s"],
      ["Breaker", "200 s"],
    ]);
  });

  it("says where the cursor waits", () => {
    render(<CursorStory />);
    expect(body()).toContain("stays at 50 s from 60 s to 190 s");
    expect(body()).toContain("pull at 200 s asks from 50 s");
  });

  it("states its assumptions beside the estimate", () => {
    render(<Estimate />);
    // 50 workers x 3 failures each.
    expect(body()).toMatch(/Estimated, assuming 50 workers that call one after another/);
    expect(body()).toContain("150 failing calls");
    expect(body()).toContain("after 3");
  });

  it("works the practice answers", () => {
    const answer = (only: "open" | "calls" | "first" | "close") => {
      cleanup();
      render(<PracticeAnswer only={only} />);
      return body();
    };
    expect(answer("open")).toContain("opens at 40 s and stays open until 100 s");
    expect(answer("calls")).toContain("5 refused (50 s to 90 s), 15 of 20 sent, 3 failed");
    expect(answer("first")).toContain("With the breaker: 100 s. Without it: 90 s.");
    expect(answer("close")).toContain("closes at 110 s");
  });

  it("draws the three states and the application parts", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    for (const words of ["Closed", "Open", "Half-open", "3 failures in a row", "60 s have passed", "a trial fails", "2 trials succeed"]) {
      expect(panel(), words).toContain(words);
    }
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    expect(panel()).not.toContain("Not captured");
    for (const part of ["Payment partner API", "Pull job", "Breaker state", "App database", "Dead-letter store", "Billing API", "Cache", "Finance web app", "Operations API", "Operations web app", "Alerting"]) {
      expect(screen.getAllByRole("button", { name: new RegExp(`^${part},`) }).length, part).toBeGreaterThan(0);
    }
    fireEvent.click(screen.getAllByRole("button", { name: /^Breaker state,/ })[0]);
    expect(panel()).toContain("half-open success count");
  });

  it("puts a writer on every production arrow into a store", () => {
    const { edges } = arch[SLUG];
    const stores = ["state", "db", "dlq", "cache"];
    expect(edges.length).toBeGreaterThan(0);
    expect(edges.filter((e) => stores.includes(e.from) && stores.includes(e.to))).toEqual([]);
    const into = (id: string) => edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(into("state")).toEqual(["job", "opsapi"]);
    expect(into("billing")).toEqual(["db", "state"]);
    expect(into("opsapi")).toEqual(["opsweb", "state"]);
  });
});

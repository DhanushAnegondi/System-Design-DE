// P12 page parts: what the reader sees, against values worked out by hand from content/claims/p12.md.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/enrichment-joins";
import { Estimate, Inputs, NoPrice, PracticeAnswer, Rerun } from "@/components/stages/enrichment-joins/data";
import { WhichPrice } from "@/components/stages/enrichment-joins/picker";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "enrichment-joins";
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

describe("enrichment joins", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("walks one late ride through the three joins", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="p12" trace={trace}>
        <StepControls playerId="p12" />
        {stage}
      </PlayerProvider>,
    );
    const slots = () => ["static", "temporal", "payment"].map((name) => container.querySelector(`[data-slot="${name}"]`)!.textContent!).join(" | ");
    const seen = [slots()];
    for (let i = 0; i < 4; i++) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      seen.push(slots());
    }
    expect(seen).toEqual([
      "static price: waiting | temporal price: waiting | payment: waiting",
      "static price: waiting | temporal price: waiting | payment: waiting",
      "static price: 25, so 250 cents | temporal price: waiting | payment: waiting",
      "static price: 25, so 250 cents | temporal price: 20, so 200 cents | payment: waiting",
      "static price: 25, so 250 cents | temporal price: 20, so 200 cents | payment: paid 12:08",
    ]);
  });

  it("shows the four rides and the two price versions it joins", () => {
    render(<Inputs />);
    expect(rows("The four rides, each 10 minutes long")).toEqual([
      ["r1", "north", "11:50", "11:50", "11:52"],
      ["r2", "north", "11:58", "12:02", "12:08"],
      ["r3", "north", "12:05", "12:05", "12:20"],
      ["r4", "east", "12:06", "12:06", "none"],
    ]);
    expect(rows("Price of zone north, cents a minute")).toEqual([
      ["00:00", "20"],
      ["12:00", "25"],
    ]);
  });

  it("answers the same rides three ways", () => {
    render(<WhichPrice />);
    expect(screen.getAllByRole("radio").map((r) => r.textContent)).toEqual(["Static", "Streaming", "Temporal"]);
    const choose = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));
    choose("Static");
    expect(rows("Static join: price when the ride is handled")).toEqual([
      ["r1", "north", "20", "200"],
      ["r2", "north", "25", "250"],
      ["r3", "north", "25", "250"],
      ["r4", "east", "empty", "empty"],
    ]);
    expect(body()).toContain("Total of the priced rides: 700 cents.");
    choose("Temporal");
    expect(rows("Temporal join: price when the ride ended")).toEqual([
      ["r1", "north", "20", "200"],
      ["r2", "north", "20", "200"],
      ["r3", "north", "25", "250"],
      ["r4", "east", "empty", "empty"],
    ]);
    expect(body()).toContain("Total of the priced rides: 650 cents.");
    choose("Streaming");
    expect(rows("Streaming join: payment within 10 minutes of the ride's end")).toEqual([
      ["r1", "11:50", "11:52", "matched"],
      ["r2", "11:58", "12:08", "matched"],
      ["r3", "12:05", "12:20", "no match"],
      ["r4", "12:06", "none", "no match"],
    ]);
  });

  it("says what a rerun changes", () => {
    render(<Rerun />);
    expect(body()).toContain("r1 goes from 200 to 250 cents on the static join");
    expect(body()).toContain("every temporal price is as before");
  });

  it("shows what happens to the ride with no price", () => {
    render(<NoPrice />);
    expect(rows("Ride r4, zone east, no price")).toEqual([
      ["inner join", "r4 is dropped"],
      ["left join", "r4 is kept with an empty price"],
    ]);
  });

  it("states its assumptions beside the estimate", () => {
    render(<Estimate />);
    // 100 x 86,400 x 200 and 100 x 600 x 200.
    expect(body()).toMatch(/Estimated, assuming 100 rides a second and 200 bytes each, ride side only/);
    expect(body()).toContain("8,640,000 rows, about 1.7 GB");
    expect(body()).toContain("60,000 rows, about 12 MB");
  });

  it("works the practice answers", () => {
    const answer = (only: 1 | 2 | 3 | 4 | 5) => {
      cleanup();
      render(<PracticeAnswer only={only} />);
      return body();
    };
    expect(answer(1)).toContain("r1 200, r2 250, r3 250. Total 700 cents.");
    expect(answer(2)).toContain("r1 200, r2 200, r3 250. Total 650 cents.");
    expect(answer(3)).toContain("Static 750 cents");
    expect(answer(3)).toContain("Temporal 650 cents, as before, if the price history is still available.");
    expect(answer(4)).toContain("r1 and r2 match.");
    expect(answer(4)).toContain("r2 was paid exactly 10 minutes after it ended");
    expect(answer(4)).toContain("r3 was paid 15 minutes after it ended");
    expect(answer(5)).toContain("the inner join drops r4");
    expect(answer(5)).toContain("gives no row for r4");
  });

  it("draws the three joins and the application parts", () => {
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Price now", "Price then", "Payment match", "In production"]);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    expect(panel()).toContain("250 cents");
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "Price then" })));
    expect(panel()).toContain("200 cents");
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    expect(panel()).not.toContain("Not captured");
    for (const part of ["Rider web app", "Ride API", "App database", "Payment service", "Pricing admin web app", "Pricing API", "Price publisher", "Event topics", "Flink job", "Analytics database", "Reporting API", "Cache", "Operations web app", "Alerting"]) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${part},`) }).length, part).toBeGreaterThan(0);
    }
  });

  it("puts a writer on every production arrow into a store", () => {
    const { edges } = arch[SLUG];
    const stores = ["appdb", "topics", "analytics", "cache"];
    expect(edges.length).toBeGreaterThan(0);
    expect(edges.filter((e) => stores.includes(e.from) && stores.includes(e.to))).toEqual([]);
    const into = (id: string) => edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(into("appdb")).toEqual(["pricingapi", "publisher", "rideapi"]);
    expect(into("topics")).toEqual(["payments", "publisher", "rideapi"]);
    expect(into("analytics")).toEqual(["flink"]);
    expect(into("cache")).toEqual(["reporting"]);
    expect(into("flink")).toEqual(["appdb", "topics"]);
  });
});

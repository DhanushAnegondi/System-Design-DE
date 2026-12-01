// P11 page parts: what the reader sees, against values worked out by hand from content/claims/p11.md.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/versioned-view-swap";
import { Columns, Estimate, Late, Permissions, PracticeAnswer, Retention, Waiting } from "@/components/stages/versioned-view-swap/data";
import { Versions } from "@/components/stages/versioned-view-swap/picker";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "versioned-view-swap";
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
const OLD = [["east", "18"], ["north", "20"], ["south", "15"]];
const NEW = [["east", "18"], ["north", "25"], ["south", "15"]];

describe("versioned view swap", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("walks the pointer from the old list to the new one and back", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="p11" trace={trace}>
        <StepControls playerId="p11" />
        {stage}
      </PlayerProvider>,
    );
    const at = () => {
      const view = container.querySelector("[data-view]")!.getAttribute("data-view");
      const release = container.querySelector("[data-release]")!.textContent;
      const built = container.querySelectorAll("[data-table]").length;
      return `${view} | ${release} | ${built}`;
    };
    const seen = [at()];
    for (let i = 0; i < 5; i++) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      seen.push(at());
    }
    expect(seen).toEqual([
      "rates_v1 | live 1, highest 1 | 1",
      "rates_v1 | live 1, highest 1 | 2",
      "rates_v1 | live 1, highest 1 | 2",
      "rates_v2 | live 2, highest 2 | 2",
      "rates_v1 | live 1, highest 2 | 2",
      "rates_v1 | live 1, highest 2 | 2",
    ]);
    expect(container.textContent).toContain("0 rows changed");
  });

  it("shows the view's rows and their table for each of the three choices", () => {
    render(<Versions />);
    expect(screen.getAllByRole("radio").map((r) => r.textContent)).toEqual(["Building", "Published", "Rolled back"]);
    const choose = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));
    choose("Building");
    expect(rows("current_rates, read from rates_v1")).toEqual(OLD);
    choose("Published");
    expect(rows("current_rates, read from rates_v2")).toEqual(NEW);
    choose("Rolled back");
    expect(rows("current_rates, read from rates_v1")).toEqual(OLD);
  });

  it("shows that a late and a repeated publish change nothing", () => {
    render(<Late />);
    expect(rows("Publishes that arrive late")).toEqual([
      ["the same publish again, after a roll back", "0", "1", "2"],
      ["second of two publishers, expected 1, new 5", "0", "4", "4"],
    ]);
    expect(body()).toContain("transactionid");
  });

  it("shows who waited behind an open reader", () => {
    render(<Waiting />);
    expect(rows("One reader still in its transaction")).toEqual([
      ["swap with a 1 s lock_timeout", "gave up, 55P03", "live stays 5"],
      ["swap with no timeout", "waits for AccessExclusiveLock", "not granted yet"],
      ["new reader with a 1 s lock_timeout", "gave up, 55P03", "no rows"],
      ["after the first reader commits", "the swap finishes", "live becomes 6"],
    ]);
    expect(body()).toMatch(/assumed 2 s/i);
  });

  it("shows the refused rename and the accepted new column", () => {
    render(<Columns />);
    expect(rows("Replacing a view with other columns")).toEqual([
      ["rename cents_per_minute to price", "refused, 42P16"],
      ["add a column at the end", "accepted: zone, cents_per_minute, note"],
    ]);
  });

  it("shows what the reader role may read, before and after a swap", () => {
    render(<Permissions />);
    expect(rows("What the reader role gets")).toEqual([
      ["current_rates", "3 rows", "3 rows"],
      ["the live version table", "refused, 42501", "refused, 42501"],
      ["rates_v1", "refused, 42501", "refused, 42501"],
    ]);
  });

  it("shows which version could be dropped and what that cost", () => {
    render(<Retention />);
    expect(rows("Dropping versions")).toEqual([
      ["drop the live version", "refused, 2BP01"],
      ["drop an old version", "dropped"],
      ["roll back to the dropped one", "fails, 42P01"],
    ]);
  });

  it("states its assumptions beside the estimate", () => {
    render(<Estimate />);
    // 10,000,000 x 100 = 10^9 bytes; three kept versions make 3 x 10^9.
    expect(body()).toMatch(/Estimated, assuming 10,000,000 rows of 100 bytes and 3 versions kept/);
    expect(body()).toContain("about 1 GB a version, 3 GB kept, before indexes");
  });

  it("works the practice answers", () => {
    const answer = (only: 1 | 2 | 3 | 4 | 5) => {
      cleanup();
      render(<PracticeAnswer only={only} />);
      return body();
    };
    expect(answer(1)).toContain("20 cents");
    expect(answer(2)).toContain("25 cents. rates_v1 still holds east 18, north 20, south 15.");
    expect(answer(3)).toContain("east is missing and south is not above zero. Live stays 2.");
    expect(answer(4)).toContain("Version 1. The retry changed 0 rows");
    expect(answer(5)).toContain("Refused with 42P16");
  });

  it("draws the two mechanism boards and the application parts", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    for (const words of ["Build rates_v2", "Check it", "Switch", "live 2, highest 2"]) expect(panel(), words).toContain(words);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "Waiting" })));
    for (const words of ["Old reader", "Swap", "New reader", "55P03", "AccessExclusiveLock"]) expect(panel(), words).toContain(words);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    expect(panel()).not.toContain("Not captured");
    for (const part of ["Price admin web app", "Pricing API", "App database", "Publish job", "Serving database", "Cache", "Rider web app", "Alerting"]) {
      expect(screen.getAllByRole("button", { name: new RegExp(`^${part},`) }).length, part).toBeGreaterThan(0);
    }
  });

  it("puts the real writer on every production arrow", () => {
    const { edges } = arch[SLUG];
    const stores = ["appdb", "serving", "cache"];
    expect(edges.length).toBeGreaterThan(0);
    expect(edges.filter((e) => stores.includes(e.from) && stores.includes(e.to))).toEqual([]);
    const into = (id: string) => edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(into("serving")).toEqual(["api", "job"]);
    expect(into("appdb")).toEqual(["api"]);
    expect(into("cache")).toEqual(["api"]);
    expect(into("job")).toEqual(["api", "appdb"]);
  });
});

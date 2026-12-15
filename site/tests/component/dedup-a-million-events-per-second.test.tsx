import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import parts from "@/components/stages/dedup-a-million-events-per-second";
import { BloomRates, FilterValue, KeyGroups, Outcomes, StateBudget } from "@/components/stages/dedup-a-million-events-per-second/data";
import capture from "@/generated/patterns/g21.json";

describe("Deduplicate 1M events/s", () => {
  it("reports the exact and approximate error counts against the same arrivals", () => {
    render(<><Outcomes /><BloomRates /><StateBudget /><FilterValue /></>);
    const table = screen.getByRole("table", { name: /1,080,000 deliveries/ });
    const exact = within(table).getByRole("row", { name: /Exact · 1 h/ });
    expect(within(exact).getByText(`${capture.exact[1].caught.toLocaleString("en-US")} / ${capture.exact[1].missed}`)).toBeTruthy();
    const bloom = within(table).getByRole("row", { name: /Bloom · hourly reset/ });
    expect(within(bloom).getByText(`${capture.bloom.caught.toLocaleString("en-US")} / ${capture.bloom.missed.toLocaleString("en-US")}`)).toBeTruthy();
    expect(within(bloom).getByText(String(capture.bloom.false_drops))).toBeTruthy();
    expect(screen.getByText(/17 out of 200,000/).textContent).toContain("0.00850%");
    const budget = screen.getByRole("table", { name: /State at peak/ });
    expect(within(budget).getByText(`${capture.sizing.windows[0].id_bytes / 1e9} GB`)).toBeTruthy();
    expect(within(budget).getByRole("row", { name: /100 B\/key/ }).textContent).toContain("8,640 GB");
    expect(screen.getByText(/17 out of 200,000/).textContent).toContain("352,797 IDs");
    expect(screen.getByText(/repeats\/s before the ledger/).textContent).toContain("19,619 of the 20,000");
  });

  it("shows the uneven key group split that the default leaves", () => {
    render(<KeyGroups />);
    const table = screen.getByRole("table", { name: /60 tasks/ });
    const unset = within(table).getByRole("row", { name: /128 · unset/ }).textContent;
    expect(unset).toContain("3 on 8, 2 on 52");
    expect(unset).toContain("23,438/s");
    expect(unset).toContain("2.70 GB");
    const set = within(table).getByRole("row", { name: /960 · set/ }).textContent;
    expect(set).toContain("16 on all 60");
    expect(set).toContain("16,667/s");
    expect(set).toContain("1.92 GB");
  });

  it("shows which events need the sink or raw replay", () => {
    window.history.replaceState(null, "", "/?view=static");
    const { container } = render(<>{parts().top}</>);
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Interactive" })));
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
    const current = (id: string) => container.querySelector(`[data-value="${id}"]`)?.textContent;
    next();
    expect(current("exact")).toBe("Suppress the repeat");
    next();
    expect(current("delivery")).toContain(`ID ${capture.examples.false_positive.event_id.toLocaleString("en-US")}`);
    expect(current("bloom")).toBe("Drop a new event");
    expect(current("exact")).toBe("Forward the event");
    next();
    expect(current("bloom")).toBe("Forward the event");
    expect(current("exact")).toBe("Suppress the repeat");
    next();
    expect(current("exact")).toBe("Forward the event");
    expect(current("sink")).toContain("skips the repeat");
  });
});

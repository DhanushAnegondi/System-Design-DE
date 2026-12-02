// M6 page parts. Expected values are typed by hand from the claim sheet (content/claims/m6.md).
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentType } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Estimate } from "@/components/page/estimate";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/models-per-layer";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const slug = "models-per-layer";
const part = (name: string) => parts().components![name] as ComponentType;
const body = (table: HTMLElement) => [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent));
const table = (caption: string | RegExp) => body(screen.getByRole("table", { name: caption }));

describe("M6 models per layer", () => {
  it("is registered as a concept page in the modeling track", () => {
    const entry = pages.find((p) => p.slug === slug) as { kind: string; track?: string } | undefined;
    expect([entry?.kind, entry?.track]).toEqual(["concept", "modeling"]);
  });

  it("shows the six messages as they arrived and the two totals", () => {
    const Messages = part("Messages");
    const { container } = render(<Messages />);
    expect(table("Ride r1 arrives three times")).toEqual([["m1", "r1", "1", "ST-01", "2.50"], ["m2", "r1", "1", "ST-01", "2.50"], ["m6", "r1", "2", "ST-01", "2.00"]]);
    expect(table("Three more rides")).toEqual([["m3", "r2", "1", "ST-02", "3,00"], ["m4", "r3", "1", "ST-99", "4.00"], ["m5", "r4", "1", "ST-02", "1.50"]]);
    // Readable fares 2.50 + 2.50 + 4.00 + 1.50 + 2.00; one row per readable ride 2.00 + 4.00 + 1.50.
    expect(container.textContent).toContain("12.50");
    expect(container.textContent).toContain("7.50");
    expect(container.querySelector("[data-simulated]")!.textContent).toBe("simulated");
    expect(container.textContent).not.toMatch(/not a run/i);
  });

  it("puts every message in one place and the counts add up", () => {
    const Silver = part("Silver");
    const { container } = render(<Silver />);
    expect(table("Silver: one row per ride")).toEqual([["r1", "2", "ST-01", "2.00"], ["r3", "1", "unknown", "4.00"], ["r4", "1", "ST-02", "1.50"]]);
    expect(table("Messages that are not silver rows").map((row) => row.slice(0, 2))).toEqual([["m3", "quarantine"], ["m2", "exact repeat"], ["m1", "replaced"]]);
    expect(container.textContent).toContain("fare is not a number: 3,00");
    expect(container.textContent).toContain("3 silver + 1 quarantine + 1 exact repeat + 1 replaced + 0 held = 6");
  });

  it("totals revenue per start station in gold", () => {
    const Gold = part("Gold");
    const { container } = render(<Gold />);
    expect(table("Gold: revenue per start station")).toEqual([["ST-01", "2.00"], ["ST-02", "1.50"], ["unknown", "4.00"]]);
    expect(container.textContent).toContain("7.50");
  });

  it("steps each message into its place, and moves m1 when the correction arrives", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="l" trace={trace}>
        <StepControls playerId="l" />
        {stage}
      </PlayerProvider>,
    );
    const places = () =>
      [...container.querySelectorAll("[data-place]")].map((p) => [...p.querySelectorAll("[data-message]")].map((m) => m.textContent).join(" "));
    // silver | quarantine | exact repeat | replaced | held
    const seen = [places()];
    for (let i = 0; i < 6; i++) {
      act(() => void fireEvent.click(screen.getByRole("button", { name: "next" })));
      seen.push(places());
    }
    expect(seen).toEqual([
      ["", "", "", "", ""],
      ["m1", "", "", "", ""],
      ["m1", "", "m2", "", ""],
      ["m1", "m3", "m2", "", ""],
      ["m1 m4", "m3", "m2", "", ""],
      ["m1 m4 m5", "m3", "m2", "", ""],
      ["m6 m4 m5", "m3", "m2", "m1", ""],
    ]);
    expect(container.textContent).toContain("6 messages in, 6 placed");
    expect(container.textContent).toContain("total 7.50");
    expect(container.querySelector("[data-simulated]")!.textContent).toBe("simulated");
    expect(container.textContent).not.toMatch(/not a run/i);
  });

  it("estimates daily growth from stated assumptions", () => {
    // 1,000,000 x 1.2 x 500 B = 600 MB; 1,000,000 x 200 B = 200 MB.
    const { container } = render(<Estimate topic={slug} />);
    for (const value of ["600 MB", "200 MB", "assumed"]) expect(container.textContent).toContain(value);
  });

  it("opens on the two totals, then the places, the layers and production boards", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    const open = (name: string) => act(() => void fireEvent.click(screen.getByRole("tab", { name })));
    for (const value of ["12.50", "7.50"]) expect(panel()).toContain(value);
    open("Five places");
    for (const value of ["silver", "quarantine", "m3", "m2", "m1"]) expect(panel()).toContain(value);
    open("Three layers");
    for (const value of ["Bronze", "Silver", "Gold"]) expect(panel()).toContain(value);
    open("In production");
    for (const value of ["web app", "Ride API", "PostgreSQL", "cache"]) expect(panel()).toContain(value);
  });

  it("draws the production flow with a job between every pair of stores", () => {
    const topic = arch[slug];
    const edges = topic.edges.map((e) => `${e.from}>${e.to}`);
    for (const edge of ["web>api", "api>appdb", "appdb>relay", "relay>topic", "topic>ingest", "appdb>ingest", "ingest>bronze", "bronze>silverjob", "silverjob>silver", "silver>goldjob", "goldjob>gold", "gold>reports", "reports>cache", "reports>dashboard", "bronze>check", "silver>check", "gold>check"])
      expect(edges).toContain(edge);
    for (const direct of ["appdb>silver", "bronze>silver", "silver>gold"]) expect(edges).not.toContain(direct);
    expect(topic.scale).not.toContain("not a run");
  });
});

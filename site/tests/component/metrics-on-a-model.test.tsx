// M9 page parts. Expected values are typed by hand from the claim sheet (content/claims/m9.md).
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentType } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Estimate } from "@/components/page/estimate";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/metrics-on-a-model";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const slug = "metrics-on-a-model";
const part = (name: string) => parts().components![name] as ComponentType;
const body = (table: HTMLElement) => [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent));
const table = (caption: string | RegExp) => body(screen.getByRole("table", { name: caption }));
const show = (name: string) => {
  const Part = part(name);
  return render(<Part />).container;
};
const pick = (name: string) => act(() => void fireEvent.click(screen.getByRole("radio", { name })));

describe("M9 metrics on a model", () => {
  it("is registered as a concept page in the modeling track", () => {
    const entry = pages.find((p) => p.slug === slug) as { kind: string; track?: string } | undefined;
    expect([entry?.kind, entry?.track]).toEqual(["concept", "modeling"]);
  });

  it("shows the three figures that are all called MRR", () => {
    const container = show("ThreeNumbers");
    expect(table("MRR at each month end")).toEqual([["31 July", "1,510.33"], ["31 August", "1,506.33"], ["30 September", "1,506.33"]]);
    for (const value of ["4,522.99", "1,506.33", "1,507.66"]) expect(container.textContent).toContain(value);
  });

  it("writes each metric down with grain, time rule and owner", () => {
    const text = show("Definitions").textContent!;
    for (const value of ["mrr", "mrr_per_paying_account", "one account at one month end", "month_end_key", "never added across months", "after grouping", "MRR above 0", "owner"]) expect(text).toContain(value);
  });

  it("computes the picked rule for all accounts or one", () => {
    const container = show("AcrossTime");
    const said = () => container.querySelector("[data-said]")!.textContent;
    const seen = ["sum", "closing", "average"].map((rule) => {
      pick(rule);
      return ["all accounts", "1001", "1006"].map((account) => {
        pick(account);
        return said();
      });
    });
    expect(seen).toEqual([
      ["4,522.99", "630.00", "217.00"],
      ["1,506.33", "225.00", "56.00"],
      ["1,507.66", "210.00", "72.33"],
    ].map((row, r) => row.map((value, a) => `${["Sum of the three month ends", "Closing, 30 September", "Average of the three month ends"][r]} for ${["all accounts", "account 1001", "account 1006"][a]}: ${value}`)));
  });

  it("compares the ratio of totals with the average of plan ratios per month", () => {
    const container = show("ByPlan");
    pick("30 Sep");
    expect(table("By plan at the month end")).toEqual([
      ["annual", "1", "1", "83.33", "83.33"],
      ["starter", "11", "11", "568.00", "51.64"],
      ["team", "8", "7", "855.00", "122.14"],
      ["total", "20", "19", "1,506.33", "79.28"],
    ]);
    const said = () => container.querySelector("[data-said]")!.textContent!;
    expect(said()).toContain("Average of the plan figures: 85.70");
    expect(said()).toContain("ratio of the totals: 79.28");
    expect(said()).toContain("Divided by all 20 accounts: 75.32");
    pick("31 Jul");
    expect(table("By plan at the month end")).toEqual([
      ["annual", "1", "1", "83.33", "83.33"],
      ["starter", "10", "10", "512.00", "51.20"],
      ["team", "9", "8", "915.00", "114.38"],
      ["total", "20", "19", "1,510.33", "79.49"],
    ]);
    expect(said()).toContain("Average of the plan figures: 82.97");
  });

  it("steps the month ends and keeps the three rules apart", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="l" trace={trace}>
        <StepControls playerId="l" />
        {stage}
      </PlayerProvider>,
    );
    const rules = () => [...container.querySelectorAll("[data-rule] [data-value]")].map((v) => v.textContent);
    const seen = [rules()];
    for (let i = 0; i < 3; i++) {
      act(() => void fireEvent.click(screen.getByRole("button", { name: "next" })));
      seen.push(rules());
    }
    // sum | closing | average, so far
    expect(seen).toEqual([["", "", ""], ["1,510.33", "1,510.33", "1,510.33"], ["3,016.66", "1,506.33", "1,508.33"], ["4,522.99", "1,506.33", "1,507.66"]]);
    expect(container.textContent).not.toMatch(/dbt not run|capture/i);
  });

  it("estimates the snapshot and the overstatement", () => {
    // 100,000 x 36 = 3,600,000 rows; a sum with no month filter adds 36 month ends.
    const { container } = render(<Estimate topic={slug} />);
    for (const value of ["3,600,000", "36", "assumed"]) expect(container.textContent).toContain(value);
  });

  it("asks the practice with both months' rows", () => {
    show("PracticeRows");
    expect(table("31 August")).toEqual([["A", "DE", "10", "100"], ["B", "DE", "1", "50"], ["C", "FR", "4", "100"], ["D", "FR", "0", "0"]]);
    expect(table("30 September")).toEqual([["A", "DE", "10", "100"], ["C", "FR", "8", "200"], ["D", "FR", "0", "0"], ["E", "DE", "2", "30"]]);
  });

  it("opens on the three figures, then the ratio and production boards", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    const open = (name: string) => act(() => void fireEvent.click(screen.getByRole("tab", { name })));
    for (const value of ["4,522.99", "1,506.33", "1,507.66"]) expect(panel()).toContain(value);
    open("Two ratios");
    for (const value of ["85.70", "79.28"]) expect(panel()).toContain(value);
    open("In production");
    for (const value of ["web app", "Billing API", "PostgreSQL", "cache", "Metrics API"]) expect(panel()).toContain(value);
  });

  it("draws the production flow with a job or service between every pair of stores", () => {
    const topic = arch[slug];
    const edges = topic.edges.map((e) => `${e.from}>${e.to}`);
    for (const edge of ["web>billing", "billing>appdb", "appdb>extract", "extract>staging", "staging>monthjob", "monthjob>mart", "repo>ci", "ci>layer", "mart>layer", "layer>api", "api>cache", "api>dashboards", "mart>reconcile", "layer>reconcile", "reconcile>results"])
      expect(edges).toContain(edge);
    for (const direct of ["appdb>staging", "staging>mart", "repo>layer", "mart>cache", "mart>results"]) expect(edges).not.toContain(direct);
    expect(topic.scale).not.toContain("not a run");
  });
});

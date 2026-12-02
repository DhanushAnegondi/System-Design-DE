// M5 page parts. Expected values are typed by hand from the claim sheet (content/claims/m5.md); table sizes are
// the capture's, and the totals per layout are added by hand here (8192-byte pages).
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentType } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Estimate } from "@/components/page/estimate";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/star-snowflake-obt-vault";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const slug = "star-snowflake-obt-vault";
const part = (name: string) => parts().components![name] as ComponentType;
const body = (table: HTMLElement) => [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent));
const table = (caption: string | RegExp) => body(screen.getByRole("table", { name: caption }));
const pick = (name: string) => act(() => void fireEvent.click(screen.getByRole("radio", { name })));

// Task 1: the same four groups in every layout.
const RESULT = [["AMER", "annual", "600"], ["AMER", "monthly", "70"], ["EMEA", "annual", "1500"], ["EMEA", "monthly", "230"]];

describe("M5 star, snowflake, one big table, vault", () => {
  it("is registered as a concept page in the modeling track", () => {
    const entry = pages.find((p) => p.slug === slug) as { kind: string; track?: string } | undefined;
    expect([entry?.kind, entry?.track]).toEqual(["concept", "modeling"]);
  });

  it("switches the layout: the query and join count change, the result per group does not", () => {
    const Layouts = part("Layouts");
    const { container } = render(<Layouts />);
    const status = () => screen.getByRole("status").textContent;
    const query = () => container.querySelector("pre")!.textContent!;
    expect(status()).toContain("2 joins");
    expect(query()).toContain("dim_account");
    expect(table("Euros by region and billing period")).toEqual(RESULT);
    pick("Snowflake shape");
    expect(status()).toContain("3 joins");
    expect(query()).toContain("dim_country");
    expect(table("Euros by region and billing period")).toEqual(RESULT);
    pick("One big table");
    expect(status()).toContain("no joins");
    expect(query()).toContain("obt_invoice");
    expect(query()).not.toContain("JOIN");
    expect(table("Euros by region and billing period")).toEqual(RESULT);
  });

  it("corrects Germany's region: 1, 2 and 4 rows, and the new result per group", () => {
    const Correction = part("Correction");
    render(<Correction />);
    expect(table("Existing rows changed by the correction")).toEqual([["Snowflake shape", "dim_country", "1"], ["Star", "dim_account", "2"], ["One big table", "obt_invoice", "4"]]);
    expect(table("The result afterwards, the same in all three")).toEqual([["AMER", "annual", "600"], ["AMER", "monthly", "70"], ["DACH", "annual", "300"], ["DACH", "monthly", "230"], ["EMEA", "annual", "1200"]]);
  });

  it("gives value at the time and value today per region", () => {
    const History = part("History");
    const { container } = render(<History />);
    expect(table("Euros by region after account A1 moves to the US")).toEqual([["AMER", "710", "1160"], ["EMEA", "1730", "1280"]]);
    expect(container.textContent).toContain("3 old rows");
  });

  it("breaks the seat total when the account's number is summed over invoice rows", () => {
    const Seats = part("Seats");
    render(<Seats />);
    const status = () => screen.getByRole("status").textContent;
    expect(status()).toContain("18 seats");
    pick("Every invoice row");
    expect(status()).toContain("40 seats");
    expect(status()).not.toContain("18 seats");
  });

  it("shows table sizes with the page overhead note beside them", () => {
    const Sizes = part("Sizes");
    const { container } = render(<Sizes />);
    expect(table("The star's tables after load, 300 invoices")).toEqual([
      ["fct_invoice", "300", "16,384", "73,728"],
      ["dim_account", "20", "8,192", "65,536"],
      ["dim_plan", "3", "8,192", "65,536"],
    ]);
    expect(table("Tables only the other two layouts use")).toEqual([
      ["dim_account_snow", "20", "8,192", "65,536"],
      ["dim_country", "3", "8,192", "65,536"],
      ["obt_invoice", "300", "24,576", "81,920"],
    ]);
    // Star 73728 + 2 x 65536; snowflake shape 73728 + 3 x 65536; one big table alone.
    expect(table("Each layout added up")).toEqual([["Star", "204,800"], ["Snowflake shape", "270,336"], ["One big table", "81,920"]]);
    expect(container.textContent).toMatch(/one big table is smallest here.*fixed.*page/i);
    expect(container.textContent).toContain("32,768");
    expect(container.textContent).toContain("VACUUM");
  });

  it("shows the one big table growing on the update and staying so after VACUUM", () => {
    const Rewrite = part("Rewrite");
    const { container } = render(<Rewrite />);
    expect(table("Germany's region corrected, on 300 invoices")).toEqual([
      ["dim_country", "1", "8,192", "8,192", "8,192"],
      ["dim_account", "7", "8,192", "8,192", "8,192"],
      ["obt_invoice", "105", "24,576", "32,768", "32,768"],
    ]);
    expect(container.textContent).toContain("left 1, 7, 105 old row versions");
  });

  it("estimates the copied bytes and rewritten rows from stated assumptions", () => {
    // 100 B x 100,000,000 = 10 GB; 100 B x 1,000,000 = 100 MB; 5% of 1,000,000 and of 100,000,000.
    const { container } = render(<Estimate topic={slug} />);
    for (const value of ["10 GB", "100 MB", "50,000 rows", "5,000,000 rows", "assumed"]) expect(container.textContent).toContain(value);
  });

  it("walks the correction: each step marks the rows that layout rewrites", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="m" trace={trace}>
        <StepControls playerId="m" />
        {stage}
      </PlayerProvider>,
    );
    const marked = () => Object.fromEntries([...container.querySelectorAll("[data-layout]")].map((l) => [l.getAttribute("data-layout")!, l.querySelectorAll("[data-changed]").length]));
    const seen = [marked()];
    for (let i = 0; i < 3; i++) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      seen.push(marked());
    }
    expect(seen).toEqual([
      { snowflake: 0, star: 0, obt: 0 },
      { snowflake: 1, star: 0, obt: 0 },
      { snowflake: 1, star: 2, obt: 0 },
      { snowflake: 1, star: 2, obt: 4 },
    ]);
    expect(within(container).queryByText(/uses PostgreSQL|illustration/)).toBeNull();
  });

  it("opens on the three layouts, then the correction, history and production boards", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    const open = (name: string) => act(() => void fireEvent.click(screen.getByRole("tab", { name })));
    for (const value of ["dim_country", "fct_invoice", "obt_invoice", "3 joins", "2 joins", "no joins"]) expect(panel()).toContain(value);
    open("One correction");
    for (const value of ["1 row", "2 rows", "4 rows"]) expect(panel()).toContain(value);
    open("A move");
    for (const value of ["1730", "710", "1280", "1160"]) expect(panel()).toContain(value);
    open("In production");
    for (const value of ["web app", "Billing API", "PostgreSQL", "cache"]) expect(panel()).toContain(value);
  });

  it("draws the production flow with a named writer on every edge", () => {
    const topic = arch[slug];
    const edges = topic.edges.map((e) => `${e.from}>${e.to}`);
    for (const edge of ["web>api", "api>appdb", "appdb>extract", "extract>raw", "raw>dimtask", "dimtask>dims", "raw>factload", "dims>factload", "factload>fact", "fact>wide", "dims>wide", "wide>reports", "reports>cache", "reports>dashboard", "wide>check", "fact>check", "check>alerts"])
      expect(edges).toContain(edge);
    expect(topic.scale).not.toContain("not a run");
  });
});

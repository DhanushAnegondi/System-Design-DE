// M3 page parts: what the reader sees, against values worked out by hand from the committed capture's rows.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/keys-and-conformed-dimensions";
import { BusMatrix, DrillAcross, Early, Estimate, Lookups, Mrr, Reruns, Review, Roles, Versions, WrongJoin } from "@/components/stages/keys-and-conformed-dimensions/data";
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

describe("keys and conformed dimensions", () => {
  it("is registered as a modeling concept page", () => {
    expect(pages.find((p) => p.slug === "keys-and-conformed-dimensions")?.kind).toBe("concept");
  });

  it("fills the bus matrix cell by cell from the catalog's foreign keys", () => {
    render(<BusMatrix />);
    expect(rows("Bus matrix: processes by dimension")).toEqual([
      ["Plan change", "one change", "date", "account", "previous plan, new plan"],
      ["Seat change", "one change", "date", "account", "none"],
      ["Invoicing", "one invoice or credit note, one plan", "date, month end", "account", "plan"],
      ["Month-end MRR", "one account per month end", "month end", "account", "plan"],
    ]);
  });

  it("shows that swapped plan roles are read differently", () => {
    render(<Roles />);
    expect(rows("Plan roles read from the catalog")).toEqual([
      ["previous_plan_key", "previous_plan", "new_plan"],
      ["new_plan_key", "new_plan", "previous_plan"],
    ]);
  });

  it("prices each account at month end and marks the sum over months as wrong", () => {
    render(<Mrr />);
    expect(rows("Month-end MRR for July by app account")).toEqual([
      ["1001", "monthly", "12 x 15.00", "180.00"],
      ["1002", "annual", "10 x 100.00 / 12", "83.33"],
      ["1003", "monthly", "0 x 15.00", "0.00"],
    ]);
    // 180.00 + 225.00 + 225.00
    expect(rows("App account 1001 over three month ends")).toEqual([["180.00", "225.00", "225.00", "630.00"]]);
    expect(document.body.textContent).toContain("8.34");
    const columns = screen.getByRole("table", { name: "Month-end MRR for July by app account" }).querySelectorAll("thead th");
    expect(columns[0].textContent).toContain("app account");
  });

  it("keeps unmatched sides in the drill across and leaves the ratio empty", () => {
    render(<DrillAcross />);
    expect(screen.getByRole("table", { name: "Billed EUR per month-end active seat by app account" }).querySelector("thead th")!.textContent).toContain("app account, month");
    expect(rows("Billed EUR per month-end active seat by app account")).toEqual([
      ["1001, 31 Jul", "180.00", "12", "both", "15.00"],
      ["1001, 30 Sep", "none", "15", "seats_only", "none"],
      ["1002, 31 Jul", "1000.00", "10", "both", "100.00"],
      ["1003, 31 Jul", "15.00", "0", "both", "none"],
      ["no account ID, 31 Jul", "12.00", "none", "billed_only", "none"],
    ]);
  });

  it("puts the repeated join beside the right total, per account", () => {
    render(<WrongJoin />);
    expect(screen.getByRole("table", { name: "July by app account, wrong join and right total" }).querySelector("thead th")!.textContent).toContain("app account");
    // 1004: invoices 105 and 15, each joined to 2 seat changes. 1005: 90 and -90, so the net hides the repeat.
    expect(rows("July by app account, wrong join and right total")).toEqual([
      ["1004", "4", "240.00", "120.00"],
      ["1005", "4", "0.00", "0.00"],
    ]);
    expect(rows("The same join, invoice by invoice")).toEqual([
      ["INV-0004", "105.00", "210.00"],
      ["INV-0005", "15.00", "30.00"],
      ["INV-0006", "90.00", "180.00"],
      ["INV-0007", "-90.00", "-180.00"],
    ]);
  });

  it("shows one account's two versions and which row key each event time got", () => {
    render(<><Versions /><Lookups /><Early /></>);
    expect(rows("Versions of account ID 25")).toEqual([
      ["25", "2026-06-01", "2026-07-15", "DE"],
      ["43", "2026-07-15", "open", "AT"],
    ]);
    expect(rows("Which version a fact got")).toEqual([
      ["older than the change", "accepted", "25"],
      ["exactly on the change", "accepted", "43"],
      ["no version covers it", "no_version", "none"],
      ["two versions cover it", "overlap", "none"],
    ]);
    // Row 47 was filled in place from the profile's date; row 48 keeps the unknown time before it.
    expect(rows("Billing 7018 after its profile arrived")).toEqual([
      ["48", "start", "2026-07-10", "unknown, inferred"],
      ["47", "2026-07-10", "open", "Quill Labs"],
    ]);
  });

  it("lists the unlinked records with their reason and each rerun with its outcome", () => {
    render(<><Review /><Reruns /></>);
    expect(rows("Records queued for review")).toEqual([
      ["app", "1017", "domain_candidate"],
      ["app", "1018", "shared_mail_domain"],
      ["app", "1019", "no_domain"],
      ["billing", "1001", "domain_candidate"],
      ["billing", "7018", "shared_mail_domain"],
    ]);
    expect(rows("Reruns and disagreements").map((r) => r[1])).toEqual(["stored outcomes returned", "duplicate", "applied", "stale", "conflict"]);
  });

  it("labels the size as an estimate with its assumptions", () => {
    render(<Estimate />);
    // 50,000 + 50,000 x 2
    expect(document.body.textContent).toContain("150,000");
    expect(document.body.textContent).toMatch(/Estimated/);
    expect(document.body.textContent).toContain("50,000 accounts");
  });

  it("keeps every table to five rows", () => {
    const { container } = render(<><BusMatrix /><Roles /><Mrr /><DrillAcross /><WrongJoin /><Versions /><Lookups /><Early /><Review /><Reruns /></>);
    const tables = [...container.querySelectorAll("table")];
    expect(tables.length).toBeGreaterThan(0);
    for (const t of tables) expect(t.querySelectorAll("tbody tr").length).toBeLessThanOrEqual(5);
  });

  it("opens on boards that show the two keys, the two versions and the invoice", () => {
    render(<>{parts().boards}</>);
    const panel = () => within(document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!);
    expect(panel().getAllByText("billing 7004").length).toBeGreaterThan(0);
    expect(panel().getAllByText("account ID 25").length).toBeGreaterThan(0);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "Facts find a key" })));
    expect(panel().getAllByText("row key 43").length).toBeGreaterThan(0);
    expect(panel().getAllByText("Zero or two versions: no fact.").length).toBeGreaterThan(0);
  });

  it("walks the load: one account ID, a second version, the lookups, then a resend that writes nothing", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="m3" trace={trace}>
        <StepControls playerId="m3" />
        {stage}
      </PlayerProvider>,
    );
    expect(container.textContent).not.toMatch(/illustration|captured|simulated/i);
    expect(container.textContent).not.toContain("captured");
    const of = (name: string) => [...container.querySelectorAll(`[data-${name}]`)].map((e) => e.textContent);
    const seen = () => [of("map"), of("version"), of("fact")];
    const states = [seen()];
    for (let i = 0; i < 6; i++) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      states.push(seen());
    }
    const app = "app 1004account 25";
    const billing = "billing 7004account 25";
    const open = "row 25 DEfrom 06-01";
    const closed = "row 25 DE06-01 to 07-15";
    const next = "row 43 ATfrom 07-15";
    expect(states).toEqual([
      [[], [], []],
      [[app], [open], []],
      [[app, billing], [open], []],
      [[app, billing], [closed, next], []],
      [[app, billing], [closed, next], ["invoice at 07-15 00:00row 43"]],
      [[app, billing], [closed, next], ["older invoicerow 25"]],
      [[app, billing], [closed, next], ["same batch againnothing written"]],
    ]);
  });
});

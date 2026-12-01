import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import C1Page from "@/app/kit/c1/page";
import { TableCard, type TableCardProps } from "@/components/proto/tables/table-card";
import fixture from "../fixtures/lab/c1.json";

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const props = fixture as TableCardProps;
const card = (extra: Partial<TableCardProps> = {}) => render(<TableCard {...props} selectable {...extra} />);

const bodyRows = () => within(screen.getByRole("table").querySelector("tbody")!).getAllByRole("row");
const ids = () => bodyRows().map((r) => r.querySelector("td")!.textContent!.replace("ord_", ""));
const header = (name: string) => screen.getByRole("columnheader", { name });
const sortBy = (name: string) => userEvent.click(within(header(name)).getByRole("button"));
const row = (id: string) => bodyRows().find((r) => r.textContent!.startsWith(id))!;
const rowHeight = () => screen.getByRole("table").style.getPropertyValue("--row-h");
const text = () => document.body.textContent!;

// c1.expect.md
const newestFirst = ["5018", "4841", "5019", "5012", "5047", "5078", "4977", "4821"];
const byCustomer = ["5012", "5047", "4977", "5019", "5078", "4841", "4821", "5018"];

describe("TableCard", () => {
  it("starts sorted by the time column, newest first, whatever order the rows arrive in", () => {
    card();
    expect(ids()).toEqual(newestFirst);
    expect(header("updated").getAttribute("aria-sort")).toBe("descending");
    expect(header("customer").getAttribute("aria-sort")).toBe("none");
    expect(text()).toContain("sorted by updated · newest first");
  });

  it("a header click sets aria-sort ascending, then descending, and reorders the rows", async () => {
    card();
    await sortBy("customer");
    expect(header("customer").getAttribute("aria-sort")).toBe("ascending");
    expect(header("updated").getAttribute("aria-sort")).toBe("none");
    expect(ids()).toEqual(byCustomer);
    expect(text()).toContain("sorted by customer · ascending");
    await sortBy("customer");
    expect(header("customer").getAttribute("aria-sort")).toBe("descending");
    expect(ids()).toEqual([...byCustomer].reverse());
    expect(text()).toContain("sorted by customer · descending");
  });

  // jsdom has no layout: the box itself is measured in the browser.
  it("a sort button takes touches over its whole header cell, 44px high on a phone", () => {
    card();
    for (const th of screen.getAllByRole("columnheader")) {
      expect(th.className.split(/\s+/)).toEqual(expect.arrayContaining(["relative", "h-10", "max-sm:h-11"]));
      const button = within(th).getByRole("button").className.split(/\s+/);
      expect(button).toEqual(expect.arrayContaining(["after:absolute", "after:inset-0"]));
      expect(button).not.toContain("relative");
    }
  });

  it("number columns sort by value, not by text", async () => {
    card();
    await sortBy("amount");
    expect(ids()).toEqual(["5019", "5018", "5012", "5078", "4841", "4821", "5047", "4977"]);
  });

  it("the density control changes the row height token", async () => {
    card();
    expect(rowHeight()).toBe("var(--s-12)");
    await userEvent.click(screen.getByRole("radio", { name: "Condensed rows" }));
    expect(rowHeight()).toBe("var(--s-10)");
    await userEvent.click(screen.getByRole("radio", { name: "Relaxed rows" }));
    expect(rowHeight()).toBe("calc(var(--s-12) + var(--s-2))");
  });

  it("a row click sets aria-selected, one row at a time, and a second click clears it", async () => {
    card();
    const selected = () => bodyRows().filter((r) => r.getAttribute("aria-selected") === "true");
    expect(selected()).toEqual([]);
    expect(text()).toContain("click a row to select it");
    await userEvent.click(row("ord_4841").querySelectorAll("td")[1]);
    expect(selected()).toEqual([row("ord_4841")]);
    expect(text()).toContain("selected ord_4841 · cus_020 · 106.01");
    await userEvent.click(row("ord_5012").querySelectorAll("td")[1]);
    expect(selected()).toEqual([row("ord_5012")]);
    await userEvent.click(row("ord_5012").querySelectorAll("td")[1]);
    expect(selected()).toEqual([]);
  });

  it("the keyboard selects a row through the button in its first cell, and the selection follows a sort", async () => {
    card();
    const button = within(row("ord_4841")).getByRole("button", { name: "ord_4841" });
    button.focus();
    await userEvent.keyboard("{Enter}");
    expect(row("ord_4841").getAttribute("aria-selected")).toBe("true");
    expect(button.getAttribute("aria-pressed")).toBe("true");
    await sortBy("customer");
    expect(row("ord_4841").getAttribute("aria-selected")).toBe("true");
  });

  it("marks the newest row only", () => {
    card();
    expect(bodyRows().filter((r) => r.hasAttribute("data-newest"))).toEqual([row("ord_5018")]);
  });

  it("the foot shows the count and the exact sum, and the table is captioned", () => {
    card();
    const foot = screen.getByRole("table").querySelector("tfoot")!;
    expect(foot.textContent).toBe("8 of 160sum1,245.00");
    expect(screen.getByRole("table", { name: props.caption })).toBeTruthy();
  });

  it("without selectable, a click selects nothing and there is no row button", async () => {
    card({ selectable: false });
    await userEvent.click(row("ord_4841"));
    expect(row("ord_4841").hasAttribute("aria-selected")).toBe(false);
    expect(within(row("ord_4841")).queryByRole("button")).toBeNull();
  });

  it("plain table preset: no title, no sort buttons, fixed density, rows kept in the order given", () => {
    render(<TableCard columns={props.columns} rows={props.rows} caption="Source rows" sortable={false} density="fixed" />);
    expect(screen.queryAllByRole("button")).toEqual([]);
    expect(screen.queryByRole("radiogroup")).toBeNull();
    expect(screen.queryByRole("heading")).toBeNull();
    expect(rowHeight()).toBe("var(--s-10)");
    expect(ids()).toEqual(props.rows.map((r) => String(r.order_id).replace("ord_", "")));
    expect(header("order").hasAttribute("aria-sort")).toBe(false);
    expect(screen.getByRole("table").querySelector("tfoot")).toBeNull();
  });
});

describe("/kit/c1/", () => {
  const open = (state: string | null) => {
    window.history.replaceState(null, "", state ? `/?state=${state}` : "/");
    const { container } = render(<C1Page />);
    expect(row("ord_4841").getAttribute("aria-selected")).toBe("true");
    return container.querySelector("[data-parity-state]")?.getAttribute("data-parity-state") ?? null;
  };

  it.each([
    [null, null, newestFirst, "var(--s-12)"],
    ["default", "default", newestFirst, "var(--s-12)"],
    ["sorted", "sorted", byCustomer, "var(--s-12)"],
    ["condensed", "condensed", byCustomer, "var(--s-10)"],
    ["nope", null, newestFirst, "var(--s-12)"],
  ])("?state=%s", (state, marker, order, height) => {
    expect(open(state)).toBe(marker);
    expect(ids()).toEqual(order);
    expect(rowHeight()).toBe(height);
  });
});

describe("a status with a detail", () => {
  it("keeps the word in the pill and the detail beside it", () => {
    render(
      <TableCard
        caption="c"
        columns={[{ key: "s", label: "s", kind: "status", align: "left" }]}
        rows={[{ s: "fail: 6 rows, all expected exclusions" }]}
        sortable={false}
        density="fixed"
      />,
    );
    const pill = document.querySelector("[data-pill]")!;
    expect(pill.textContent).toBe("fail");
    expect(pill.querySelector("[data-mark]")!.getAttribute("data-mark")).toBe("fail");
    expect(pill.className).toContain("status-warn");
    expect(pill.nextElementSibling!.textContent).toBe("6 rows, all expected exclusions");
  });
});

describe("stacked on a phone", () => {
  it("draws no row line under the card's own top border", () => {
    render(<TableCard caption="c" columns={[{ key: "a", label: "a", kind: "text", align: "left" }]} rows={[{ a: "1" }]} stack />);
    expect(screen.getByText("1").closest("tr")!.className.split(/\s+/)).toContain("max-sm:first:border-t-0");
  });
});

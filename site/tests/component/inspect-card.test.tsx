import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import LabPage from "@/app/kit/c11/page";
import { InspectCard, type InspectBody, type InspectMode, placeCard, useInspectCard } from "@/components/proto/cards/inspect-card";
import fixture from "../fixtures/lab/c11.json";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

const kv: InspectBody = { kind: "kv", entries: [["rows", "155"]] };
const wide: InspectBody = { kind: "table", columns: ["order_id", "at"], rows: [["ord_5053", "23:45:56"]] };

function Demo({ mode = "follow", body = kv }: { mode?: InspectMode; body?: InspectBody | InspectBody[] }) {
  const { triggerProps, cardProps } = useInspectCard({ mode });
  return (
    <>
      <button type="button" {...triggerProps}>
        orders
      </button>
      <InspectCard {...cardProps} title="public.orders" chip="155 rows" body={body} />
      <button type="button">elsewhere</button>
    </>
  );
}

const trigger = () => screen.getByRole("button", { name: "orders" });
const card = () => document.getElementById(trigger().getAttribute("aria-controls")!)!;
// jsdom lays nothing out, so the two widths that decide overflow are given.
const widths = (scroll: number, client: number) => {
  vi.spyOn(Element.prototype, "scrollWidth", "get").mockReturnValue(scroll);
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(client);
};
const scroller = () => card().querySelector("table")!.parentElement!;
const expectOpen = (open: boolean) => {
  expect(trigger().getAttribute("aria-expanded")).toBe(String(open));
  expect(card().dataset.state).toBe(open ? "open" : "closed");
};

describe("C11 inspect card", () => {
  it("opens on keyboard focus as a dialog named by its title, and closes on blur", async () => {
    const user = userEvent.setup();
    render(<Demo />);
    expectOpen(false);
    await user.tab();
    expectOpen(true);
    expect(screen.getByRole("dialog", { name: "public.orders" })).toBe(card());
    expect(card().getAttribute("aria-modal")).toBeNull();
    await user.tab();
    expectOpen(false);
  });

  it("closes on Esc while the trigger keeps focus", async () => {
    const user = userEvent.setup();
    render(<Demo />);
    await user.tab();
    await user.keyboard("{Escape}");
    expectOpen(false);
    expect(document.activeElement).toBe(trigger());
  });

  it("opens on mouse hover, stays open on a mouse click, closes on leave and on Esc", async () => {
    const user = userEvent.setup();
    render(<Demo />);
    await user.hover(trigger());
    expectOpen(true);
    await user.click(trigger());
    expectOpen(true);
    await user.unhover(trigger());
    expectOpen(false);
    await user.hover(trigger());
    await user.keyboard("{Escape}");
    expectOpen(false);
  });

  it("toggles on touch tap, stays pinned after the finger lifts, and closes on an outside tap", async () => {
    const user = userEvent.setup();
    render(<Demo />);
    const tap = (target: Element) => user.pointer({ keys: "[TouchA]", target });
    await tap(trigger());
    expectOpen(true);
    await tap(trigger());
    expectOpen(false);
    await tap(trigger());
    await tap(screen.getByRole("button", { name: "elsewhere" }));
    expectOpen(false);
  });

  it("stays open while focus is inside it, and Esc returns focus to the trigger without reopening", async () => {
    const user = userEvent.setup();
    widths(600, 300);
    render(<Demo body={wide} />);
    await user.tab();
    await user.tab();
    expect(document.activeElement).toBe(scroller());
    expectOpen(true);
    await user.tab({ shift: true });
    expectOpen(true);
    await user.tab();
    await user.keyboard("{Escape}");
    expectOpen(false);
    expect(document.activeElement).toBe(trigger());
  });

  // A closing card stays visible while it fades, so only `inert` keeps Tab out of it.
  it("is inert from the moment it is dismissed, not while open", async () => {
    const user = userEvent.setup();
    render(<Demo />);
    await user.tab();
    expect(card().hasAttribute("inert")).toBe(false);
    await user.keyboard("{Escape}");
    expect(card().hasAttribute("inert")).toBe(true);
  });

  it("closes when focus leaves the card for something else", async () => {
    const user = userEvent.setup();
    widths(600, 300);
    render(<Demo body={wide} />);
    await user.tab();
    await user.tab();
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "elsewhere" }));
    expectOpen(false);
  });

  it.each(["[TouchA]", "[MouseLeft]"])("counts a %s press inside a focus-opened card as inside", async (keys) => {
    const user = userEvent.setup();
    render(<Demo />);
    await user.tab();
    await user.pointer({ keys, target: card().querySelector("dd")! });
    expectOpen(true);
  });

  it("stays pinned on a tap inside it", async () => {
    const user = userEvent.setup();
    render(<Demo />);
    await user.pointer({ keys: "[TouchA]", target: trigger() });
    await user.pointer({ keys: "[TouchA]", target: card().querySelector("dd")! });
    expectOpen(true);
  });

  it("takes the pointer when pinned or focused, not when hovered or closed", async () => {
    const user = userEvent.setup();
    const takesPointer = () => card().classList.contains("pointer-events-auto");
    render(<Demo />);
    expect(takesPointer()).toBe(false);
    await user.hover(trigger());
    expect(takesPointer()).toBe(false);
    await user.unhover(trigger());
    await user.pointer({ keys: "[TouchA]", target: trigger() });
    expect(takesPointer()).toBe(true);
    await user.keyboard("{Escape}");
    expect(takesPointer()).toBe(false);
    await user.tab({ shift: true });
    await user.tab();
    expect(takesPointer()).toBe(true);
  });

  it("scrolls a mini table sideways, focusable only when it does not fit", async () => {
    widths(300, 300);
    render(<Demo body={wide} />);
    await act(async () => {});
    expect(scroller().className).toContain("overflow-x-auto");
    expect(scroller().hasAttribute("tabindex")).toBe(false);
    cleanup();
    widths(600, 300);
    render(<Demo body={wide} />);
    await act(async () => {});
    expect(scroller().getAttribute("tabindex")).toBe("0");
  });

  it("shows table headers in the given case, as the prototype does", () => {
    render(<Demo body={wide} />);
    for (const th of card().querySelectorAll("th")) expect(th.className).not.toContain("uppercase");
  });

  it("renders the kv pairs and the sql text", () => {
    render(<Demo body={[kv, { kind: "sql", code: "select count(*) from orders" }]} />);
    expect([...card().querySelectorAll("dt")].map((e) => e.textContent)).toEqual(["rows"]);
    expect([...card().querySelectorAll("dd")].map((e) => e.textContent)).toEqual(["155"]);
    expect(card().querySelector("pre")!.textContent).toBe("select count(*) from orders");
    expect(card().querySelector("pre")!.getAttribute("aria-label")).toBe("SQL");
  });

  it("moves with the pointer in follow mode", async () => {
    const user = userEvent.setup();
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(240);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(100);
    vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(1024);
    vi.spyOn(document.documentElement, "clientHeight", "get").mockReturnValue(768);
    render(<Demo />);
    // 18 px right of the pointer, 14 px above it.
    await user.pointer({ target: trigger(), coords: { clientX: 100, clientY: 300 } });
    expect(card().style.transform).toBe("translate3d(118px, 186px, 0px)");
    await user.pointer({ target: trigger(), coords: { clientX: 200, clientY: 320 } });
    expect(card().style.transform).toBe("translate3d(218px, 206px, 0px)");
  });

  it("in anchor mode opens on hover and on focus, and closes on Esc", async () => {
    const user = userEvent.setup();
    render(<Demo mode="anchor" />);
    await user.hover(trigger());
    expectOpen(true);
    await user.keyboard("{Escape}");
    expectOpen(false);
    await user.unhover(trigger());
    await user.tab();
    expectOpen(true);
    await user.keyboard("{Escape}");
    expectOpen(false);
  });

  it.each([
    ["right", 100],
    ["left", 900],
  ])("puts the card on the %s of an anchor at x=%i in a 1024 px viewport", async (side, x) => {
    const user = userEvent.setup();
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(240);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(100);
    vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(1024);
    vi.spyOn(document.documentElement, "clientHeight", "get").mockReturnValue(768);
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(x, 300, 60, 20));
    render(<Demo />);
    await user.tab();
    await act(async () => {});
    expect(card().dataset.side).toBe(side);
  });

  const view = { width: 240, height: 100, viewportWidth: 1024, viewportHeight: 768 };
  it.each([
    ["follow", [100, 300, 60, 20], undefined, { x: 178, y: 186, side: "right" }],
    ["follow", [900, 300, 60, 20], undefined, { x: 642, y: 186, side: "left" }],
    ["follow", [0, 0, 0, 0], { x: 500, y: 50 }, { x: 518, y: 68, side: "right" }],
    ["anchor", [400, 300, 100, 50], undefined, { x: 330, y: 186, side: "top" }],
    ["anchor", [980, 20, 40, 40], undefined, { x: 778, y: 74, side: "bottom" }],
  ] as const)("places %s mode at the hand-derived point %#", (mode, [x, y, width, height], pointer, expected) => {
    expect(placeCard({ ...view, mode, anchor: { x, y, width, height }, pointer })).toEqual(expected);
  });
});

describe("/kit/c11/", () => {
  it("shows three closed triggers by default and no parity marker", () => {
    render(<LabPage />);
    for (const s of Object.values(fixture)) {
      expect(screen.getByRole("button", { name: s.trigger }).getAttribute("aria-expanded")).toBe("false");
    }
    expect(document.querySelector("[data-parity-state]")).toBeNull();
  });

  it.each([
    ["iceberg", "ord_4821", "refunded", 3, null],
    ["postgres", "public.orders", "155 rows", 6, "+ 149 more rows"],
  ])("?state=%s opens that card with its content", async (state, title, chip, rows, trailer) => {
    window.history.replaceState(null, "", `/?state=${state}`);
    render(<LabPage />);
    await act(async () => {});
    expect(document.querySelectorAll("[data-parity-state]")).toHaveLength(1);
    expect(document.querySelector(`[data-parity-state="${state}"]`)).not.toBeNull();
    const dialog = screen.getByRole("dialog", { name: title });
    expect(dialog.dataset.state).toBe("open");
    expect(dialog.textContent).toContain(chip);
    expect(dialog.querySelectorAll("tbody tr")).toHaveLength(rows);
    if (trailer) expect(dialog.textContent).toContain(trailer);
    else expect(dialog.textContent).not.toContain("more rows");
  });

  it("falls back to the default view for an unknown state", () => {
    window.history.replaceState(null, "", "/?state=nope");
    render(<LabPage />);
    expect(screen.getAllByRole("button")).toHaveLength(3);
    expect(document.querySelector("[data-parity-state]")).toBeNull();
  });

  it("renders JSON keys apart from their values, keeping the text intact", () => {
    render(<LabPage />);
    const keys = [...document.querySelectorAll("pre [data-key]")].map((e) => e.textContent);
    expect(keys).toEqual(['"order_id"', '"customer_id"', '"amount"', '"status"']);
    expect(document.querySelector("pre")?.textContent).toBe(fixture.json.body.code);
    // The shared C12 block, not a second style (D-23).
    expect(document.querySelector("pre")?.getAttribute("aria-label")).toBe("JSON");
  });
});

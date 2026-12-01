// Q-07: N4 interaction. Expected values are hand-derived from the data file and the two traces' phase and diff columns.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useVariantScope, VariantScope } from "@/components/page/variant-scope";
import { ArchitectureDiagram } from "@/components/proto/architecture/architecture-diagram";
import architecture from "@/generated/architecture/idempotent-hourly-orders-load.json";
import naive from "@/generated/traces/question-naive.json";
import loads from "@/generated/traces/question-loads.json";
import type { Trace } from "@/player/types";

vi.mock("server-only", () => ({}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState(null, "", "/");
});

const NODES = ["scheduler", "postgres", "extract", "staging", "merge", "iceberg"];
const EDGES = ["scheduler-to-extract", "postgres-to-extract", "extract-to-staging", "staging-to-merge", "merge-to-iceberg"];

let scope: ReturnType<typeof useVariantScope>;
function Probe() {
  // eslint-disable-next-line react-hooks/globals -- the test's window into the scope
  scope = useVariantScope();
  return null;
}

const mount = () =>
  render(
    <VariantScope variants={architecture.variants} traces={[naive, loads] as unknown as Trace[]}>
      <Probe />
      <ArchitectureDiagram id="idempotent-hourly-orders-load" />
      <p>outside</p>
    </VariantScope>,
  );

const item = (id: string) => document.querySelector<HTMLElement>(`[data-id="${id}"]`)!;
const card = () => document.getElementById(item("postgres").getAttribute("aria-controls")!)!;
const openFor = () =>
  [...document.querySelectorAll('[data-id][aria-expanded="true"]')].map((el) => el.getAttribute("data-id"));
const tiered = (tier: string) =>
  [...document.querySelectorAll(`[data-id][data-tier="${tier}"]`)].map((el) => el.getAttribute("data-id"));
const radio = (name: string) => screen.getByRole("radio", { name });

describe("ArchitectureDiagram", () => {
  it("is reached by Tab: the load toggle, then nodes and edges in data order", async () => {
    const user = userEvent.setup();
    mount();
    await user.tab();
    expect(document.activeElement).toBe(radio("naive load"));
    const seen: (string | null)[] = [];
    for (let i = 0; i < NODES.length + EDGES.length; i++) {
      await user.tab();
      seen.push(document.activeElement!.getAttribute("data-id"));
      expect(openFor()).toEqual([seen[i]]); // keyboard focus opens at once
    }
    expect(seen).toEqual([...NODES, ...EDGES]);
  });

  it("pins with Enter, keeps the pin while focus moves on, and unpins with Esc", async () => {
    const user = userEvent.setup();
    mount();
    item("postgres").focus();
    await user.keyboard("{Enter}");
    expect(item("postgres").style.outline).toContain("var(--accent)");
    expect(card().className).toContain("pointer-events-auto");
    item("extract").focus();
    expect(openFor()).toEqual(["postgres"]);
    await user.keyboard("{Escape}");
    expect(openFor()).toEqual([]);
    expect(item("postgres").style.outline).toBe("");
    expect(card().dataset.state).toBe("closed");
  });

  it("keeps a pinned card while another is hovered, and unpins on a second click or an outside press", async () => {
    vi.useFakeTimers();
    mount();
    fireEvent.click(item("postgres"));
    fireEvent.pointerEnter(item("iceberg"));
    act(() => void vi.advanceTimersByTime(500));
    expect(openFor()).toEqual(["postgres"]);
    expect(card().textContent).toContain("public.orders");
    fireEvent.click(item("postgres"));
    expect(openFor()).toEqual([]);
    fireEvent.click(item("postgres"));
    fireEvent.pointerDown(screen.getByText("outside"));
    expect(openFor()).toEqual([]);
    fireEvent.click(item("postgres"));
    fireEvent.click(item("iceberg"));
    expect(openFor()).toEqual(["iceberg"]); // one pinned card at a time
  });

  it("opens a hover card after 125 ms, swaps to a neighbour at once, and closes on leave", () => {
    vi.useFakeTimers();
    mount();
    fireEvent.pointerEnter(item("postgres"));
    act(() => void vi.advanceTimersByTime(124));
    expect(openFor()).toEqual([]);
    act(() => void vi.advanceTimersByTime(1));
    expect(openFor()).toEqual(["postgres"]);
    expect(card().className).toContain("pointer-events-none");
    fireEvent.pointerLeave(item("postgres"));
    act(() => void vi.advanceTimersByTime(50)); // crossing the gap
    fireEvent.pointerEnter(item("extract"));
    expect(openFor()).toEqual(["extract"]);
    fireEvent.pointerLeave(item("extract"));
    expect(openFor()).toEqual([]);
    act(() => void vi.advanceTimersByTime(500));
    fireEvent.pointerEnter(item("merge"));
    fireEvent.pointerLeave(item("merge"));
    act(() => void vi.advanceTimersByTime(500));
    expect(openFor()).toEqual([]); // left before the delay: nothing opens
  });

  it("gives the pinned card no source link or number and, for Iceberg at a loaded step, only the concept link", () => {
    mount();
    const links = () => [...document.querySelectorAll('[role="dialog"] a')].map((a) => a.getAttribute("href"));
    fireEvent.click(item("postgres"));
    expect(links()).toEqual([]);
    expect(card().textContent).not.toMatch(/source \d|from docs/i);
    act(() => scope.setLoad("idempotent"));
    act(() => scope.player.seek(2));
    fireEvent.click(item("iceberg"));
    expect(links()).toHaveLength(1);
    expect(links()[0]).toMatch(/^\/concepts\/iceberg-one-commit#cp=\d+$/);
  });

  it("reaches the pinned card's link by Tab and goes on to the next item after it", async () => {
    const user = userEvent.setup();
    mount();
    act(() => scope.setLoad("idempotent"));
    act(() => scope.player.seek(2));
    item("iceberg").focus();
    await user.keyboard("{Enter}");
    await user.tab();
    expect(document.activeElement!.getAttribute("href")).toMatch(/^\/concepts\/iceberg-one-commit#cp=\d+$/);
    await user.tab();
    expect(document.activeElement).toBe(item("scheduler-to-extract")); // nodes first, then edges
    expect(openFor()).toEqual(["iceberg"]);
  });

  it("dims what the hovered, focused or pinned item does not touch", () => {
    mount();
    expect(tiered("dimmed")).toEqual([]);
    fireEvent.click(item("postgres"));
    expect(tiered("dimmed")).toEqual([
      "scheduler", "staging", "merge", "iceberg",
      "scheduler-to-extract", "extract-to-staging", "staging-to-merge", "merge-to-iceberg",
    ]);
    fireEvent.click(item("staging-to-merge"));
    expect(tiered("active")).toEqual(["staging", "merge", "staging-to-merge"]);
  });

  it("accents the edges whose data moves at the current step", () => {
    mount();
    const at = (n: number) => {
      act(() => scope.player.seek(n));
      return tiered("accent");
    };
    expect(tiered("accent")).toEqual([]); // before the first step
    expect(at(1)).toEqual(["postgres-to-extract", "extract-to-staging"]);
    expect(at(7)).toEqual(["staging-to-merge", "merge-to-iceberg"]); // naive rerun appends again
    expect(at(8)).toEqual([]); // a read
    expect(at(9)).toEqual(["merge-to-iceberg"]); // the backfill reads no extract file
    act(() => scope.setLoad("idempotent"));
    expect(at(0)).toEqual([]); // create table
    expect(at(8)).toEqual([]); // idempotent rerun changes nothing
    expect(at(13)).toEqual([]); // expiry deletes files, moves nothing
  });

  it("draws no run toggle, and the load toggle writes the scope", async () => {
    const user = userEvent.setup();
    mount();
    expect(screen.getAllByRole("radiogroup").map((g) => g.getAttribute("aria-label"))).toEqual(["load"]);
    await user.click(radio("idempotent load"));
    expect(scope.load).toBe("idempotent");
    expect(radio("idempotent load").getAttribute("aria-checked")).toBe("true");
  });

  it("keeps keyboard focus on the load toggle across the remount, and never takes it otherwise", async () => {
    const user = userEvent.setup();
    mount();
    await user.tab();
    await user.keyboard("{ArrowRight}");
    expect(scope.load).toBe("idempotent");
    expect(document.activeElement).toBe(radio("idempotent load"));
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(radio("naive load"));
    (document.activeElement as HTMLElement).blur();
    act(() => scope.setLoad("idempotent"));
    expect(document.activeElement).toBe(document.body);
  });

  it("draws an arrowhead and the data file's label on every edge", () => {
    mount();
    for (const edge of architecture.edges as { id: string; label?: string }[]) {
      expect(item(edge.id).querySelector("[data-head]"), edge.id).not.toBeNull();
      expect(edge.label?.split(" ").length, edge.id).toBeLessThanOrEqual(3);
      const words = [...item(edge.id).querySelectorAll("tspan")].map((t) => t.textContent);
      expect(words.join(" "), edge.id).toBe(edge.label);
    }
  });

  it("names the table of the selected load on the node", () => {
    mount();
    const shown = () => item("iceberg").textContent?.match(/db\.orders(_naive)?/g);
    expect(shown()).toEqual(["db.orders_naive"]);
    act(() => scope.setLoad("idempotent"));
    expect(shown()).toEqual(["db.orders"]);
  });

  // Hand-derived from each captured step's diff: rows inserted only, rows updated, no change at all, rows deleted.
  // "-" is a step that does not write the table, where the edge carries the data file's own label.
  it.each([
    ["naive", ["-", "-", "append", "-", "append", "-", "append", "append", "-", "append"]],
    [
      "idempotent",
      ["-", "-", "append", "-", "upsert", "-", "upsert", "upsert", "skip write", "-", "-", "overwrite day", "overwrite day", "-"],
    ],
  ])("names on the edge into Iceberg what each %s step did to the table", (load, expected) => {
    mount();
    act(() => scope.setLoad(load));
    const own = architecture.edges.find((e) => e.id === "merge-to-iceberg")!.label;
    const words = () => [...item("merge-to-iceberg").querySelectorAll("tspan")].map((t) => t.textContent).join(" ");
    const seen = expected.map((_, i) => {
      act(() => scope.player.seek(i));
      return words() === own ? "-" : words();
    });
    expect(seen).toEqual(expected);
  });

  it("sends the browser only the views the cards read, and no concept trace", () => {
    const element = ArchitectureDiagram({ id: "idempotent-hourly-orders-load" }) as ReactElement<{
      views: Record<string, unknown>;
      concept: Record<string, number>;
    }>;
    const { views, concept } = element.props;
    console.log(`client props: ${JSON.stringify(views).length} views, ${JSON.stringify(concept).length} concept`);
    expect(Object.keys(views).filter((k) => !k.startsWith("rows/") && !k.endsWith(".sql"))).toEqual([]);
    expect(Object.values(concept).filter((step) => typeof step !== "number")).toEqual([]);
  });

  it("clears the focus ring on Escape", async () => {
    const user = userEvent.setup();
    mount();
    item("postgres").focus();
    await user.keyboard("{Enter}");
    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(document.body);
  });

  it("says nothing about how the docs card is known, and has no link", () => {
    mount();
    fireEvent.click(item("scheduler"));
    expect(card().textContent).not.toMatch(/captured|from docs/i);
    expect(card().querySelector("a")).toBeNull();
  });

  it("on a phone puts the card in the page flow and gives a pinned card a close control", () => {
    window.matchMedia = ((query: string) => ({
      matches: query.includes("max-width"),
      addEventListener() {},
      removeEventListener() {},
    })) as unknown as typeof window.matchMedia;
    try {
      mount();
      fireEvent.click(item("postgres"));
      expect(card().className).not.toMatch(/(^| )fixed( |$)/);
      fireEvent.pointerDown(screen.getByText("outside")); // scrolling by touch must not close what is being read
      expect(openFor()).toEqual(["postgres"]);
      fireEvent.click(screen.getByRole("button", { name: "Close details" }));
      expect(openFor()).toEqual([]);
    } finally {
      delete (window as { matchMedia?: unknown }).matchMedia;
    }
  });

  it("transitions only on tokens that reduced motion zeroes", () => {
    mount();
    fireEvent.click(item("postgres"));
    const used = [...document.querySelectorAll<HTMLElement>("[style]")]
      .map((el) => el.style.transition)
      .filter(Boolean);
    expect(used.length).toBeGreaterThan(0);
    const reduced = readFileSync("src/styles/theme.css", "utf8").split("prefers-reduced-motion: reduce")[1];
    for (const value of used) {
      expect(value).not.toMatch(/\d+m?s\b/);
      for (const [, token] of value.matchAll(/var\((--d-[a-z-]+)\)/g)) {
        expect(reduced).toContain(`${token}: var(--d-rm)`);
      }
    }
  });

  it("scrolls the board frame, and only it, so the step's destination node is visible", () => {
    // The frame is 959 wide; the Iceberg node sits at 1201..1241, the rest inside the frame.
    const rects = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const [left, right] = this.getAttribute("data-id") === "iceberg" ? [1201, 1241] : this.getAttribute("role") === "group" && this.getAttribute("aria-label") === "Architecture diagram" ? [0, 959] : [100, 200];
      return { left, right, x: left, width: right - left, top: 0, bottom: 0, y: 0, height: 0, toJSON() {} } as DOMRect;
    });
    const scrollTo = vi.fn();
    Element.prototype.scrollTo = scrollTo;
    const page = vi.fn();
    window.scrollTo = page;
    try {
      mount();
      const board = screen.getByRole("group", { name: "Architecture diagram" });
      scrollTo.mockClear();
      act(() => scope.player.seek(1)); // extract: data ends in staging, which is inside the frame
      expect(scrollTo).not.toHaveBeenCalled();
      act(() => scope.player.seek(7)); // naive rerun: the write ends in the Iceberg node
      expect(scrollTo).toHaveBeenCalledTimes(1);
      expect(scrollTo.mock.contexts[0]).toBe(board);
      expect(scrollTo.mock.calls[0][0]).toEqual({ left: 1241 - 959 + 8, behavior: "auto" }); // jsdom has no matchMedia: no motion
      expect(page).not.toHaveBeenCalled();
    } finally {
      rects.mockRestore();
      delete (Element.prototype as { scrollTo?: unknown }).scrollTo;
    }
  });
});

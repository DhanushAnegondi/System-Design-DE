// jsdom has no matchMedia, which the block reads as reduced motion: every change lands at once.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { IcebergBlock } from "@/components/proto/iceberg/iceberg-block";
import { PlayerProvider, usePlayer } from "@/player/provider";
import type { Trace } from "@/player/types";
import fixture from "../fixtures/lab/c9.json";

const trace = fixture.trace as unknown as Trace;
const views = fixture.views as Record<string, unknown>;

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

let player: ReturnType<typeof usePlayer>;
function Probe() {
  const current = usePlayer();
  useEffect(() => {
    player = current;
  });
  return null;
}
function mount(step?: string, over: Record<string, unknown> = views) {
  const result = render(
    <PlayerProvider id="t" trace={trace}>
      <Probe />
      <IcebergBlock views={over} />
    </PlayerProvider>,
  );
  if (step) act(() => player.seek(trace.steps.findIndex((s) => s.id === step)));
  return result;
}

const stage = () => screen.getByRole("group", { name: /^Iceberg table/ });
const file = (name: RegExp) => screen.getByRole("button", { name });
const card = () => screen.getByRole("dialog");
const firstFile = /^data file 00000-0-edd0a0d3/;
const keepOpen = () => screen.getByRole("button", { name: "keep open" });
/** A step turns `keep open` on; the tests of the hover and focus behaviour turn it off again. */
const release = () => userEvent.click(keepOpen());

describe("IcebergBlock", () => {
  it("is closed at rest, opens on focus and closes when focus leaves", () => {
    mount();
    expect(stage().dataset.open).toBe("false");
    fireEvent.focus(stage());
    expect(stage().dataset.open).toBe("true");
    fireEvent.blur(stage(), { relatedTarget: document.body });
    expect(stage().dataset.open).toBe("false");
  });

  it.each([
    ["the first step", () => player.next()],
    ["play", () => player.play()],
    ["a jump to a later step", () => player.seek(6)],
  ])("turns keep open on at %s, from controls outside the stage", (_name, start) => {
    mount();
    expect(keepOpen().getAttribute("aria-pressed")).toBe("false");
    act(start);
    expect(keepOpen().getAttribute("aria-pressed")).toBe("true");
    expect(stage().dataset.open).toBe("true");
    fireEvent.pointerLeave(stage(), { pointerType: "mouse" });
    expect(stage().dataset.open).toBe("true");
  });

  it("leaves keep open off once the reader turns it off, through later steps", async () => {
    mount("load-0002");
    await release();
    expect(keepOpen().getAttribute("aria-pressed")).toBe("false");
    expect(stage().dataset.open).toBe("false");
    act(() => player.next());
    expect(keepOpen().getAttribute("aria-pressed")).toBe("false");
    expect(stage().dataset.open).toBe("false");
  });

  it("opens on hover, and keep open holds it when the pointer leaves", async () => {
    mount();
    fireEvent.pointerEnter(stage(), { pointerType: "mouse" });
    expect(stage().dataset.open).toBe("true");
    fireEvent.pointerLeave(stage(), { pointerType: "mouse" });
    expect(stage().dataset.open).toBe("false");
    await userEvent.click(screen.getByRole("button", { name: "keep open" }));
    fireEvent.pointerLeave(stage(), { pointerType: "mouse" });
    expect(stage().dataset.open).toBe("true");
  });

  it("a view button opens the block, pins it and takes the camera there", async () => {
    mount("load-0002");
    const view = (name: string) => screen.getByRole("radio", { name });
    expect(view("3D").getAttribute("aria-checked")).toBe("true");
    await userEvent.click(view("2D"));
    expect(view("2D").getAttribute("aria-checked")).toBe("true");
    expect(stage().dataset.open).toBe("true");
    expect(stage().dataset.camera).toBe("0 0");
    expect(screen.getByRole("button", { name: "keep open" }).getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(view("eye level"));
    expect(stage().dataset.camera).toBe("32 0");
  });

  it("offers no file to the keyboard while closed", async () => {
    mount("load-0002");
    await release();
    act(() => (document.activeElement as HTMLElement).blur());
    expect(file(firstFile).getAttribute("tabindex")).toBe("-1");
    fireEvent.focus(stage());
    expect(file(firstFile).getAttribute("tabindex")).toBe("0");
  });

  it("a focused data file shows its own rows, and Escape closes the card", async () => {
    mount("load-0002");
    fireEvent.focus(stage());
    // Real focus, so the Escape key press below reaches the file.
    act(() => (file(firstFile) as unknown as SVGElement).focus());
    // The first row of that parquet file (read from the file), and its record count (files.json).
    expect(within(card()).getByText("ord_4956")).toBeTruthy();
    expect(within(card()).getByText("155")).toBeTruthy();
    expect(within(card()).getByText("+ 150 more rows")).toBeTruthy();
    expect(card().textContent).toContain("not in current snapshot");
    await userEvent.keyboard("{Escape}");
    expect(card().dataset.state).toBe("closed");
  });

  it("says a file is in no snapshot only once expiry has removed the ones that listed it", () => {
    mount("expire");
    fireEvent.focus(stage());
    act(() => (file(firstFile) as unknown as SVGElement).focus());
    expect(card().textContent).toContain("in no snapshot");
  });

  it("shows trace facts only when a file's view is missing", () => {
    mount("load-0002", {});
    fireEvent.focus(stage());
    fireEvent.focus(file(firstFile));
    expect(within(card()).getByText("8408")).toBeTruthy();
    expect(within(card()).getByText("155")).toBeTruthy();
    expect(card().textContent).not.toContain("ord_");
    expect(within(card()).queryByRole("table")).toBeNull();
  });

  it("metadata, manifest, manifest list and catalog cards come from their files", () => {
    mount("load-0002");
    fireEvent.focus(stage());
    const open = (name: RegExp) => {
      fireEvent.focus(file(name));
      const text = card().textContent!;
      fireEvent.blur(file(name), { relatedTarget: null });
      return text;
    };
    expect(open(/^metadata file 00002/)).toContain('"current-snapshot-id": 5414115120369836327');
    expect(open(/^manifest file edd0a0d3-[^ ]*-m0/)).toContain("ADDED");
    expect(open(/^manifest list file snap-5414115120369836327/)).toContain("5414115120369836327");
    expect(open(/^catalog /)).toContain("00002-53e237b0");
  });

  it("states reach the drawing", () => {
    mount("load-0002");
    expect(file(firstFile).dataset.state).toBe("dead");
  });

  it("says before the first step that there is no snapshot yet, and what Next does", () => {
    mount();
    const panel = screen.getByRole("complementary");
    expect(within(panel).getByRole("cell", { name: "no snapshot yet" })).toBeTruthy();
    expect(within(panel).getByRole("list", { name: "What just happened" }).textContent).toBe(
      `Nothing yet. Next: ${trace.steps[0].title}.`,
    );
    act(() => player.seek(6));
    expect(panel.textContent).not.toContain("no snapshot yet");
    expect(panel.textContent).not.toContain("Nothing yet");
  });

  it("shows the panel facts and the file name patterns of this capture", () => {
    mount("load-0002");
    const panel = screen.getByRole("complementary");
    expect(within(panel).getByText(trace.steps[6].title, { selector: "h3" })).toBeTruthy();
    expect(within(panel).getByText("v2")).toBeTruthy();
    expect(within(panel).queryByRole("group", { name: "SQL" })).toBeNull();
    for (const sub of ["<V>-<uuid>.metadata.json", "<uuid>-m<N>.avro · file list + stats"]) {
      expect(screen.getByText(sub)).toBeTruthy();
    }
  });
});

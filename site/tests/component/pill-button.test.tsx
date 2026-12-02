import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import C20Page from "@/app/kit/c20/page";
import KitLayout from "@/app/kit/layout";
import { PillButton } from "@/components/proto/controls/pill-button";
import { ThemePill } from "@/lab/theme-pill";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
});

const classes = (el: HTMLElement) => el.className.split(/\s+/);

describe("PillButton", () => {
  it("renders variant pill from tokens, as a button that does not submit", () => {
    render(<PillButton>pause</PillButton>);
    const b = screen.getByRole("button", { name: "pause" });
    expect(b.dataset.variant).toBe("pill");
    expect(b.getAttribute("type")).toBe("button");
    expect(b.hasAttribute("aria-pressed")).toBe(false);
    expect(classes(b)).toEqual(
      expect.arrayContaining(["h-8", "min-w-8", "rounded-(--r-pill)", "border", "border-mid", "bg-plate", "text-ink", "text-mono-md", "font-mono", "hover:border-ink"]),
    );
    expect(b.getAttribute("style")).toBeNull();
  });

  it("renders variant pill-pressed from the accent tokens and sets aria-pressed", () => {
    render(<PillButton pressed>s3</PillButton>);
    const b = screen.getByRole("button", { name: "s3", pressed: true });
    expect(b.dataset.variant).toBe("pill-pressed");
    expect(classes(b)).toEqual(expect.arrayContaining(["border-accent", "bg-accent", "text-accent-soft"]));
    expect(classes(b)).not.toContain("bg-plate");
    expect(classes(b)).not.toContain("text-ink");
  });

  it("an unpressed toggle says aria-pressed=false and keeps variant pill", () => {
    render(<PillButton pressed={false}>pause</PillButton>);
    const b = screen.getByRole("button", { pressed: false });
    expect(b.dataset.variant).toBe("pill");
  });

  it("disabled sets aria-disabled, stays focusable and ignores clicks", async () => {
    const onClick = vi.fn();
    render(
      <PillButton disabled onClick={onClick}>
        flush batch
      </PillButton>,
    );
    const b = screen.getByRole("button", { name: "flush batch" });
    expect(b.getAttribute("aria-disabled")).toBe("true");
    expect(b.hasAttribute("disabled")).toBe(false);
    await userEvent.tab();
    expect(document.activeElement).toBe(b);
    await userEvent.click(b);
    await userEvent.keyboard("{Enter} ");
    expect(onClick).not.toHaveBeenCalled();
  });

  // Element opacity would dim the focus outline with the pill (1.87:1 on white), so only the paint is dimmed.
  it.each([
    [false, ["aria-disabled:text-ink/35", "aria-disabled:border-mid/35", "aria-disabled:bg-plate/35"]],
    [true, ["aria-disabled:border-accent/35", "aria-disabled:bg-accent/35"]],
  ])("disabled (pressed=%s) dims fill, stroke and ink, never the button with its focus ring", (pressed, dimmed) => {
    render(
      <PillButton disabled pressed={pressed}>
        s3
      </PillButton>,
    );
    const list = classes(screen.getByRole("button"));
    expect(list.filter((c) => /(^|:)opacity-/.test(c))).toEqual([]);
    expect(list).toEqual(expect.arrayContaining(dimmed));
  });

  it("enabled runs onClick", async () => {
    const onClick = vi.fn();
    render(<PillButton onClick={onClick}>1×</PillButton>);
    await userEvent.click(screen.getByRole("button"));
    expect(onClick).toHaveBeenCalledOnce();
  });
});

describe("ThemePill", () => {
  const root = document.documentElement;
  const pill = () => screen.getByRole("button", { name: /^Switch to (dark|light) theme$/ });

  it("is light by default, and a click stores and applies the other theme, both ways", async () => {
    render(<ThemePill />);
    expect(pill().textContent).toBe("dark");
    expect(localStorage.getItem("theme")).toBeNull();

    await userEvent.click(pill());
    expect(root.getAttribute("data-theme")).toBe("dark");
    expect(localStorage.getItem("theme")).toBe("dark");
    expect(pill().textContent).toBe("light");

    await userEvent.click(pill());
    expect(root.getAttribute("data-theme")).toBe("light");
    expect(localStorage.getItem("theme")).toBe("light");
    expect(pill().textContent).toBe("dark");
  });

  it("follows the theme the head script already applied", async () => {
    root.setAttribute("data-theme", "dark");
    render(<ThemePill />);
    await act(async () => {});
    expect(pill().textContent).toBe("light");
  });

  it("still switches when storage throws", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    render(<ThemePill />);
    await userEvent.click(pill());
    expect(root.getAttribute("data-theme")).toBe("dark");
    expect(pill().textContent).toBe("light");
  });
});

describe("lab pages", () => {
  it("get one theme pill from the kit layout, with the page below it", () => {
    render(<KitLayout>{<p>page body</p>}</KitLayout>);
    expect(screen.getAllByRole("button", { name: "Switch to dark theme" })).toHaveLength(1);
    expect(screen.getByText("page body")).toBeTruthy();
  });

  it("/kit/c20/ shows every fixture pill in the default parity state", () => {
    const { container } = render(<C20Page />);
    const state = container.querySelector('[data-parity-state="default"]');
    expect(state).not.toBeNull();
    expect(screen.getAllByRole("button").map((b) => [b.textContent, b.dataset.variant, b.getAttribute("aria-pressed"), b.getAttribute("aria-disabled")])).toEqual([
      ["pause", "pill", "false", null],
      ["1×", "pill", null, null],
      ["s3", "pill-pressed", "true", null],
      ["flush batch", "pill", null, "true"],
    ]);
    expect(screen.getByRole("button", { name: "Pause simulation" }).querySelector("svg")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Speed 1×" })).toBeTruthy();
  });
});

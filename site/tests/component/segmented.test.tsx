import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import C2Page from "@/app/kit/c2/page";
import { Segmented } from "@/components/proto/controls/segmented";

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const options = [
  { value: "a", label: "s1" },
  { value: "b", label: "s2" },
  { value: "c", label: "s3" },
];

function Harness({ start = "a", disabled, onChange }: { start?: string; disabled?: boolean; onChange?: (v: string) => void }) {
  const [value, setValue] = useState(start);
  const [pressed, setPressed] = useState(false);
  return (
    <Segmented
      label="Snapshot"
      variant="view"
      options={options}
      value={value}
      disabled={disabled}
      onChange={(v) => {
        onChange?.(v);
        setValue(v);
      }}
      toggle={{ label: "keep open", pressed, onChange: setPressed }}
    />
  );
}

const checked = () => screen.getAllByRole("radio").map((r) => r.getAttribute("aria-checked"));
const radio = (name: string) => screen.getByRole("radio", { name });

describe("Segmented", () => {
  it("is a named radiogroup of radios with one checked; the toggle is outside it", () => {
    render(<Harness />);
    const group = screen.getByRole("radiogroup", { name: "Snapshot" });
    expect(within(group).getAllByRole("radio").map((r) => r.textContent)).toEqual(["s1", "s2", "s3"]);
    expect(checked()).toEqual(["true", "false", "false"]);
    expect(within(group).queryByRole("button", { name: "keep open" })).toBeNull();
  });

  it("a click selects", async () => {
    render(<Harness />);
    await userEvent.click(radio("s2"));
    expect(checked()).toEqual(["false", "true", "false"]);
  });

  it("arrow keys, Home and End move focus and selection, wrapping", async () => {
    render(<Harness />);
    await userEvent.tab();
    expect(document.activeElement).toBe(radio("s1"));
    for (const [key, now] of [
      ["{ArrowRight}", "s2"],
      ["{ArrowDown}", "s3"],
      ["{ArrowRight}", "s1"],
      ["{ArrowLeft}", "s3"],
      ["{ArrowUp}", "s2"],
      ["{Home}", "s1"],
      ["{End}", "s3"],
    ]) {
      await userEvent.keyboard(key);
      expect(document.activeElement, key).toBe(radio(now));
      expect(checked(), key).toEqual(["s1", "s2", "s3"].map((n) => String(n === now)));
    }
  });

  it("Tab reaches the checked radio only, then leaves the group", async () => {
    render(<Harness start="b" />);
    await userEvent.tab();
    expect(document.activeElement).toBe(radio("s2"));
    await userEvent.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "keep open" }));
  });

  it("with no value matching, the first radio takes Tab", async () => {
    render(<Harness start="dragged" />);
    expect(checked()).toEqual(["false", "false", "false"]);
    await userEvent.tab();
    expect(document.activeElement).toBe(radio("s1"));
  });

  it("the toggle sets aria-pressed both ways and leaves the selection alone", async () => {
    render(<Harness />);
    const t = screen.getByRole("button", { name: "keep open" });
    expect(t.getAttribute("aria-pressed")).toBe("false");
    await userEvent.click(t);
    expect(t.getAttribute("aria-pressed")).toBe("true");
    await userEvent.keyboard("{Enter}");
    expect(t.getAttribute("aria-pressed")).toBe("false");
    expect(checked()).toEqual(["true", "false", "false"]);
  });

  it("disabled says aria-disabled and ignores click and keys", async () => {
    const onChange = vi.fn();
    render(<Harness disabled onChange={onChange} />);
    for (const r of screen.getAllByRole("radio")) expect(r.getAttribute("aria-disabled")).toBe("true");
    await userEvent.tab();
    expect(document.activeElement).toBe(radio("s1"));
    await userEvent.keyboard("{End}{ArrowRight}{Home} ");
    expect(document.activeElement).toBe(radio("s1"));
    expect(checked()).toEqual(["true", "false", "false"]);
    await userEvent.click(radio("s2"));
    expect(checked()).toEqual(["true", "false", "false"]);
    await userEvent.click(screen.getByRole("button", { name: "keep open" }));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "keep open" }).getAttribute("aria-pressed")).toBe("false");
  });

  // The dim ink of the shared pill outranks aria-checked:text-accent-soft unless the pair is stated.
  it("the checked pill of a disabled pills group keeps its soft label on the dimmed accent", () => {
    render(<Segmented label="Snapshot" variant="pills" options={options} value="a" disabled onChange={() => {}} />);
    expect(radio("s1").className.split(/\s+/)).toContain("aria-checked:aria-disabled:text-accent-soft");
  });

  describe.each(["icon", "text"] as const)("joined %s variant", (variant) => {
    const joinedOptions = options.map((o) => (variant === "icon" ? { ...o, icon: "M2 3h10" } : o));
    function Joined({ disabled, onChange }: { disabled?: boolean; onChange: (v: string) => void }) {
      const [value, setValue] = useState("a");
      return (
        <Segmented
          label="Load"
          variant={variant}
          options={joinedOptions}
          value={value}
          disabled={disabled}
          onChange={(v) => {
            onChange(v);
            setValue(v);
          }}
        />
      );
    }

    it("a click selects; arrows, Home and End move focus and selection", async () => {
      render(<Joined onChange={() => {}} />);
      await userEvent.click(radio("s2"));
      expect(checked()).toEqual(["false", "true", "false"]);
      for (const [key, now] of [
        ["{ArrowRight}", "s3"],
        ["{ArrowRight}", "s1"],
        ["{ArrowLeft}", "s3"],
        ["{Home}", "s1"],
        ["{End}", "s3"],
      ]) {
        await userEvent.keyboard(key);
        expect(document.activeElement, key).toBe(radio(now));
        expect(checked(), key).toEqual(["s1", "s2", "s3"].map((n) => String(n === now)));
      }
    });

    it("disabled keeps focus and selection under keys and clicks, with an undimmed focus ring", async () => {
      const onChange = vi.fn();
      render(<Joined disabled onChange={onChange} />);
      await userEvent.tab();
      expect(document.activeElement).toBe(radio("s1"));
      await userEvent.keyboard("{ArrowRight}{End}{Home}{Enter} ");
      expect(document.activeElement).toBe(radio("s1"));
      await userEvent.click(radio("s2"));
      expect(onChange).not.toHaveBeenCalled();
      expect(checked()).toEqual(["true", "false", "false"]);
      for (const r of screen.getAllByRole("radio")) {
        expect(r.getAttribute("aria-disabled")).toBe("true");
        const list = r.className.split(/\s+/);
        expect(list.filter((c) => /(^|:)opacity-/.test(c))).toEqual([]);
        expect(list).toContain("aria-disabled:text-muted-foreground/35");
      }
    });
  });

  it("icon options are named by their label and draw the icon", () => {
    render(
      <Segmented
        label="Row density"
        variant="icon"
        value="reg"
        onChange={() => {}}
        options={[{ value: "reg", label: "Regular rows", icon: "M2 3h10" }]}
      />,
    );
    const r = radio("Regular rows");
    expect(r.textContent).toBe("");
    expect(r.querySelector("path")?.getAttribute("d")).toBe("M2 3h10");
  });
});

describe("/kit/c2/", () => {
  const groups = () => screen.getAllByRole("radiogroup").map((g) => g.getAttribute("aria-label"));
  const chosen = () =>
    screen.getAllByRole("radio", { checked: true }).map((r) => r.getAttribute("aria-label") ?? r.textContent);

  it("without a state shows every specimen and a disabled one, as in c2.expect.md", () => {
    const { container } = render(<C2Page />);
    expect(groups()).toEqual(["View", "Snapshot to read", "Load", "Row density", "Snapshot to read, disabled"]);
    expect(chosen()).toEqual(["3D", "s1", "load_0003", "Regular rows", "s1"]);
    expect(screen.getByRole("button", { name: "keep open" }).getAttribute("aria-pressed")).toBe("false");
    expect(container.querySelector("[data-parity-state]")).toBeNull();
  });

  it.each([
    ["view", "View"],
    ["pills", "Snapshot to read"],
  ])("?state=%s shows that specimen alone and it stays interactive", async (state, name) => {
    window.history.replaceState(null, "", `/?state=${state}`);
    const { container } = render(<C2Page />);
    expect(container.querySelector("[data-parity-state]")?.getAttribute("data-parity-state")).toBe(state);
    expect(groups()).toEqual([name]);
    await userEvent.click(screen.getAllByRole("radio")[2]);
    expect(checked()).toEqual(["false", "false", "true"]);
  });

  it("an unknown state shows everything and no parity marker", () => {
    window.history.replaceState(null, "", "/?state=nope");
    const { container } = render(<C2Page />);
    expect(groups()).toHaveLength(5);
    expect(container.querySelector("[data-parity-state]")).toBeNull();
  });
});

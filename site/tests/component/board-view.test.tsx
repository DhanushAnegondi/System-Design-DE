// The boards' view toggle: topics open in Interactive, ?view=static selects Static, the toggle writes the URL.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { BoardView } from "@/components/boards/view";

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const mount = () => render(<BoardView staticView={<p>boards</p>} interactiveView={<p>stepper</p>} />);
const hidden = (text: string) => screen.getByText(text).closest("[hidden]") !== null;

it("opens in Interactive with no query", () => {
  mount();
  expect(screen.getByRole("radio", { name: "Interactive" }).getAttribute("aria-checked")).toBe("true");
  expect(hidden("stepper")).toBe(false);
  expect(hidden("boards")).toBe(true);
});

it("selects Static for ?view=static", () => {
  window.history.replaceState(null, "", "/?view=static");
  mount();
  expect(screen.getByRole("radio", { name: "Static" }).getAttribute("aria-checked")).toBe("true");
  expect(hidden("boards")).toBe(false);
  expect(hidden("stepper")).toBe(true);
});

it("writes ?view=static when Static is chosen and clears it for Interactive", () => {
  mount();
  fireEvent.click(screen.getByRole("radio", { name: "Static" }));
  expect(window.location.search).toBe("?view=static");
  fireEvent.click(screen.getByRole("radio", { name: "Interactive" }));
  expect(window.location.search).toBe("");
});

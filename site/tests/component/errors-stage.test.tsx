import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { Lesson } from "@/components/page/lesson";
import { ErrorsStage } from "@/components/stages/errors-and-replay/stage";
import { trace } from "@/components/stages/errors-and-replay/scenes";
import { errorBoards } from "@/components/stages/errors-and-replay/boards";
import arch from "@/content/arch/errors-and-replay";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

const mount = () => render(<Lesson trace={trace} walk={{ label: "Errors", empty: "Ready" }} stage={<ErrorsStage />}><h1>Errors</h1></Lesson>);
const next = () => userEvent.click(screen.getByRole("button", { name: /^next$/i }));
const all = (selector: string) => [...document.querySelectorAll(selector)];
const at = (place: string) => all(`[data-place="${place}"]`).map((e) => e.getAttribute("data-record")!.slice(-2)).join(" ");
const drawn = () => ({
  source: at("source"),
  step: at("step"),
  dlq: at("dlq"),
  fixed: at("fixed"),
  sink: at("sink"),
  task: document.querySelector("[data-task]")?.getAttribute("data-task"),
});

// By hand from the cited cards: tolerance "none" stops the task at the bad record; "all" with a dead letter topic
// moves it aside; a retried operation succeeds later; a replayed record lands twice unless the write is keyed.
const row = (source: string, step: string, dlq: string, fixed: string, sink: string, task = "running") => ({ source, step, dlq, fixed, sink, task });
const expected = [
  row("21 22 23 24", "", "", "", ""),
  row("22 23 24", "", "", "", "21"),
  row("23 24", "22", "", "", "21", "stopped"),
  row("23 24", "", "22", "", "21"),
  row("24", "23", "22", "", "21", "waiting"),
  row("", "", "22", "", "21 23 24"),
  row("", "", "22", "22", "21 23 24"),
  row("", "", "22", "22", "21 23 24 22"),
  row("", "", "22", "22", "21 23 24 22 22"),
  row("", "", "22", "22", "21 23 24 22"),
];

it("draws where every record is at each step, at rest without motion", async () => {
  mount();
  expect(screen.getByText("simulated")).toBeTruthy();
  for (let step = 0; step < expected.length; step++) {
    if (step) await next();
    expect(drawn(), `step ${step}`).toEqual(expected[step]);
    expect(all(".k-move, .k-pack, .k-late, .k-until, .k-fade, .e-pass, .e-wait")).toHaveLength(0);
  }
});

it("marks the duplicate row only in the run without a key", async () => {
  mount();
  for (let i = 0; i < 8; i++) await next();
  expect(all('[data-tag="duplicate"]')).toHaveLength(1);
  await next();
  expect(all('[data-tag="duplicate"]')).toHaveLength(0);
});

it("moves each step's record, and only that one", async () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", () => {});
  mount();
  const travelling = () => all(".k-move[data-record], .e-pass").map((e) => e.getAttribute("data-record")!.slice(-2));
  for (const records of [["21"], ["22"], ["22"], ["23"], ["23", "24"], ["22"], ["22"], ["22"], ["22"]]) {
    await next();
    expect(travelling()).toEqual(records);
    // The topic is not called empty before its last record has left.
    const empty = screen.queryByText("all four read");
    if (records.length === 2) expect(empty?.closest(".k-late")).toBeTruthy();
  }
});

it("shows each record as readable order data under labelled columns, with the planted defect marked", async () => {
  mount();
  const text = (id: string, place: string) => [...document.querySelectorAll(`[data-record="${id}"][data-place="${place}"] text`)].map((e) => e.textContent);
  expect(text("ord_4821", "source")).toEqual(["offset 0", "ord_4821", "cus_021", "237.51", "refunded"]);
  expect(text("ord_4822", "source")).toEqual(["offset 1", "ord_4822", "cus_035", "abc", "shipped"]);
  for (const column of ["offset", "order", "customer", "amount", "status"]) expect(screen.getAllByText(column).length).toBeGreaterThan(0);
  expect(screen.getByText(/planted defect.*amount.*abc/i)).toBeTruthy();
  for (let i = 0; i < 7; i++) await next();
  // The corrected row carries the generator's amount.
  expect(text("ord_4822", "dlq")).toContain("abc");
  expect(text("ord_4822", "fixed")).toContain("55.27");
  // The corrected copy sits in its own repair lane, and the original is shown with its source identity.
  expect(document.querySelector('[data-box="repair"]')!.textContent).toContain("repair / replay job");
  expect(document.querySelector('[data-box="dlq"]')!.textContent).toContain("source offset 1");
  expect(text("ord_4822", "sink")).toEqual(["ord_4822", "cus_035", "55.27", "shipped"]);
});

// Cards kafka--connect-retry-retriable-only and kafka--connect-sink-put-retriable: the error type raised decides a
// retry. The record's value does not.
it("says retry follows the error type raised, not the bad value, on every surface", async () => {
  const retry = errorBoards.find((board) => board.id === "retry")!;
  const board = render(<>{retry.content}</>).container.textContent!;
  expect(board).toMatch(/non-retriable validation error/i);
  expect(board).toMatch(/error type decides, not the value/i);
  expect(retry.caption).toMatch(/error type raised, not the value/i);
  expect(retry.caption).toMatch(/non-retriable validation error/i);
  expect(arch.nodes.find((node) => node.id === "connect")!.job).toMatch(/error type raised, not the value/i);
  cleanup();
  mount();
  await next();
  await next();
  expect(document.body.textContent).toMatch(/non-retriable validation error for abc/i);
  expect(document.body.textContent).toMatch(/error type, not value, decides/i);
});

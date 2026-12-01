import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { HowMade } from "@/components/page/how-made";
import type { Trace } from "@/generated/trace";
import fixture from "@/generated/traces/concept-commit-overwrite.json";

// Hand-derived from the trace's captured block: command "make capture". TX-1: commands only, no date, engines or story.
const trace = fixture as unknown as Trace;
const derived = { script: "scripts/x.py", command: "make x" };

afterEach(cleanup);

const made = (evidence: "captured" | "docs", extra?: typeof derived) => {
  const { container } = render(<HowMade trace={trace} evidence={evidence} derived={extra} />);
  expect(screen.getByRole("heading", { level: 2, name: "How this was made" })).toBeTruthy();
  return { commands: [...container.querySelectorAll("code")].map((c) => c.textContent), text: container.textContent! };
};

describe("HowMade", () => {
  it("lists the commands of a run and its derived figures, and nothing about the run", () => {
    expect(made("captured").commands).toEqual(["make capture"]);
    cleanup();
    const both = made("captured", derived);
    expect(both.commands).toEqual(["make capture", "make x"]);
    expect(both.text).toBe("How this was mademake capturemake x");
  });

  it("names a docs page's derived command only, never the trace's run", () => {
    expect(made("docs", derived).text).toBe("How this was mademake x");
  });

  it("points a docs page with no script at its sources", () => {
    expect(made("docs").text).toBe("How this was madeSources are under Deep dive.");
  });
});

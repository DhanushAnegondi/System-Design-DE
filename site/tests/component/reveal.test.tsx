import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Reveal } from "@/components/page/reveal";
import { useMDXComponents } from "../../mdx-components";

// mdx-components pulls in Cite, which is server-only.
vi.mock("server-only", () => ({}));
afterEach(cleanup);

describe("Reveal", () => {
  it("keeps the answer in a closed native details inside a data-reveal wrapper", () => {
    const { container } = render(<Reveal>Replay the batch.</Reveal>);
    const details = container.querySelector("[data-reveal] > details") as HTMLDetailsElement;
    expect(details.open).toBe(false);
    // CSS shows one of the two, so a closed block says Show and an open one says Hide.
    const [closed, open] = details.querySelectorAll("summary > span");
    expect([closed.textContent, open.textContent]).toEqual(["Show answer", "Hide answer"]);
    expect(details.className).toContain("group");
    expect(closed.className).toBe("group-open:hidden");
    expect(open.className).toBe("hidden group-open:inline");
    expect(details.textContent).toContain("Replay the batch.");
    expect(container.querySelector("[data-practice-question]")).toBeNull();
  });

  it("marks a practice question and shows it outside the closed details", () => {
    const { container } = render(
      <Reveal question="What do you replay?" label="Show model answer">
        The batch.
      </Reveal>,
    );
    expect(container.querySelector("[data-practice-question][data-reveal]")).not.toBeNull();
    expect(screen.getByText("What do you replay?").closest("details")).toBeNull();
    expect(container.querySelector("summary")?.textContent).toBe("Show model answerHide model answer");
  });

  it("is registered for MDX with TrackNav", () => {
    expect(Object.keys(useMDXComponents())).toEqual(expect.arrayContaining(["Cite", "Reveal", "TrackNav"]));
  });
});

import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CodeBox } from "@/components/boards";
import { CodeBlock } from "@/components/proto/cards/code-block";

afterEach(cleanup);
const sql = "-- why\nselect 1\n-- note\nfrom t";

describe("no SQL comment reaches the screen", () => {
  it("in a code block", () => {
    const { container } = render(<CodeBlock lang="sql" code={sql} />);
    expect(container.querySelector("code")!.textContent).toBe("select 1\nfrom t");
  });

  it("in a board code box, which also shrinks to the lines left", () => {
    const { container } = render(<svg><CodeBox x={0} y={0} width={200} lines={sql.split("\n")} /></svg>);
    expect([...container.querySelectorAll("text")].map((t) => t.textContent)).toEqual(["select 1", "from t"]);
    expect(container.querySelector("rect")!.getAttribute("height")).toBe("44");
  });
});

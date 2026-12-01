// cn keeps the site's own text sizes (src/styles/theme.css --text-*) beside a text colour; plain twMerge reads them as colours and drops one.
import { describe, expect, it } from "vitest";
import { cn } from "@/lib/utils";

describe("cn", () => {
  it.each(["body", "card-title", "display", "h1", "h2", "mono-md", "mono-sm", "mono-xs", "name"])("keeps text-%s next to a text colour", (size) => {
    expect(cn(`font-mono text-${size} text-muted-foreground`).split(" ")).toEqual(["font-mono", `text-${size}`, "text-muted-foreground"]);
  });

  it("still lets a later size win over an earlier one", () => {
    expect(cn("text-mono-sm", "text-name")).toBe("text-name");
  });
});

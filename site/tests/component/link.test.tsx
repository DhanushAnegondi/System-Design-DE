import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SiteLink } from "@/components/page/link";

afterEach(cleanup);

const href = "https://skiper-ui.com";

describe("SiteLink", () => {
  it.each([0, 1, 2, 3, 4, 5] as const)("variant %i renders only the caller's link", (variant) => {
    const { container } = render(
      <SiteLink variant={variant} href={href}>
        Skiper UI
      </SiteLink>,
    );
    expect(screen.getByRole("link", { name: "Skiper UI" }).getAttribute("href")).toBe(href);
    expect(container.querySelectorAll("a")).toHaveLength(1);
    expect(container.innerHTML).not.toContain("hi@skiper-ui.com");
    // Link000 has no arrow; Link001..005 do; only Link001 opens a new tab.
    expect(container.querySelector("svg") !== null).toBe(variant !== 0);
    expect(screen.getByRole("link").getAttribute("target")).toBe(variant === 1 ? "_blank" : null);
  });

  it("defaults to Link000 and keeps the caller's class", () => {
    const { container } = render(
      <SiteLink href="/colophon/" className="text-name">
        Colophon
      </SiteLink>,
    );
    expect(container.querySelector("svg")).toBeNull();
    expect(screen.getByRole("link").classList.contains("text-name")).toBe(true);
  });
});

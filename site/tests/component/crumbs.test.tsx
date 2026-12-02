// N1: the breadcrumb over a topic's title. Tracks and labels are read by hand from src/generated/curriculum.json.
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { TopicCrumbs } from "@/components/page/crumbs";

afterEach(cleanup);

const parts = () => within(screen.getByRole("navigation", { name: "Breadcrumb" })).getAllByRole("listitem");

describe("TopicCrumbs", () => {
  it("shows Home / Storage / topic on a concept of the storage track, the first two linking up", () => {
    // The page title is the long h1; the crumb names the topic by its short curriculum title, as the menu does.
    render(<TopicCrumbs slug="iceberg-one-commit" title="Inside an Apache Iceberg table: what one commit writes" />);
    expect(parts().map((li) => li.textContent)).toEqual(["Home", "Storage", "One Iceberg commit"]);
    expect(screen.getByRole("navigation", { name: "Breadcrumb" }).textContent).toBe("Home/Storage/One Iceberg commit");
    const links = screen.getAllByRole("link");
    expect(links.map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["Home", "/"],
      ["Storage", "/#section-storage"],
    ]);
  });

  it("keeps the site's small mono size beside the muted colour (cn once dropped it)", () => {
    render(<TopicCrumbs slug="iceberg-one-commit" title="One Iceberg commit" />);
    expect(screen.getByRole("list").className.split(" ")).toEqual(expect.arrayContaining(["text-mono-sm", "text-muted-foreground"]));
  });

  it("marks the last part as the current page and gives it no link", () => {
    render(<TopicCrumbs slug="iceberg-one-commit" title="One Iceberg commit" />);
    const current = screen.getByText("One Iceberg commit");
    expect(current.getAttribute("aria-current")).toBe("page");
    expect(current.closest("a")).toBeNull();
    expect(screen.getAllByRole("link")).toHaveLength(2);
  });

  it("gives a question page the track of its own row, not the concept's", () => {
    render(<TopicCrumbs slug="idempotent-hourly-orders-load" title="Hourly orders load" />);
    expect(screen.getByRole("link", { name: "Ingestion" }).getAttribute("href")).toBe("/#section-ingestion");
    expect(screen.queryByRole("link", { name: "Storage" })).toBeNull();
  });

  it("drops the backticks of a title", () => {
    render(<TopicCrumbs slug="a-new-page" title="The `MERGE` step" />);
    expect(screen.getByText("The MERGE step").getAttribute("aria-current")).toBe("page");
  });

  it("shows Home / topic for a slug with no curriculum row, without throwing", () => {
    render(<TopicCrumbs slug="a-new-page" title="A new page" />);
    expect(parts().map((li) => li.textContent)).toEqual(["Home", "A new page"]);
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });
});

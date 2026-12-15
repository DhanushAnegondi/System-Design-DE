// The shell (redesign ticket A): brand and topic icons, the branched menu, the header's reading state.
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BrandIcon, type BrandName } from "@/components/icons/brand-icon";
import { topicIcons } from "@/components/icons/topic-icon";
import { BranchedMenu } from "@/components/nav/branched-menu";
import { ReadingBar } from "@/components/nav/reading-bar";
import { SiteMenu } from "@/components/page/site-menu";
import curriculum from "@/generated/curriculum.json";

// next/link outside Next drops the trailing slash the static export needs.
vi.mock("next/link", () => ({ default: ({ prefetch, ...rest }: ComponentProps<"a"> & { prefetch?: boolean }) => <a data-prefetch={String(prefetch)} {...rest} /> }));

let path = "/";
vi.mock("next/navigation", () => ({ usePathname: () => path }));

beforeEach(() => {
  path = "/";
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("brand and topic icons", () => {
  const names: BrandName[] = [
    "postgres", "kafka", "iceberg", "delta", "spark", "flink", "trino", "airflow", "s3", "glue", "snowflake", "dbt", "dms", "redis", "athena", "lambda",
    "api", "web", "database", "cache", "function", "job", "service", "queue", "store", "alert", "device", "person", "secret", "generic",
  ];

  it("draws every brand at the asked size, hidden unless titled", () => {
    for (const name of names) {
      const { container, unmount } = render(<BrandIcon name={name} size={20} />);
      const icon = container.querySelector(`[data-icon="${name}"]`)!;
      expect(icon.getAttribute("width"), name).toBe("20");
      expect(icon.getAttribute("aria-hidden"), name).toBe("true");
      unmount();
    }
    render(<BrandIcon name="postgres" title="PostgreSQL" />);
    expect(screen.getByRole("img", { name: "PostgreSQL" })).toBeTruthy();
  });

  it("gives every curriculum topic its own icon", () => {
    const icons = curriculum.topics.map((t) => topicIcons[t.slug]);
    expect(icons.filter((icon) => !icon)).toEqual([]);
    expect(new Set(icons).size).toBe(curriculum.topics.length);
  });
});

const sections = [
  { id: "a", title: "Storage", topics: [{ slug: "parquet-inside", title: "Parquet inside" }, { slug: "iceberg-one-commit", title: "One Iceberg commit", group: "Table formats", href: "/concepts/iceberg-one-commit/" }] },
  { id: "b", title: "Streaming", topics: [{ slug: "kafka-partitions-offsets-groups", title: "Kafka offsets", href: "/concepts/kafka-partitions-offsets-groups/" }] },
];

describe("the branched menu", () => {
  it("opens the current page's section, marks the page, and keeps planned topics unlinked", () => {
    path = "/concepts/iceberg-one-commit/";
    render(<BranchedMenu sections={sections} />);
    const nav = screen.getByRole("navigation", { name: "Curriculum" });
    expect(within(nav).getByRole("button", { name: "Storage" }).getAttribute("aria-expanded")).toBe("true");
    expect(within(nav).getByRole("button", { name: "Streaming" }).getAttribute("aria-expanded")).toBe("false");
    expect(within(nav).getByRole("link", { name: "One Iceberg commit" }).getAttribute("aria-current")).toBe("page");
    expect(within(nav).getByText("Table formats")).toBeTruthy();
    expect(within(nav).getByText("Parquet inside").closest("a")).toBeNull();
  });

  it("opens a section on its own index page, such as /patterns/ (HI-3)", () => {
    path = "/b/";
    render(<BranchedMenu sections={sections} />);
    const nav = screen.getByRole("navigation", { name: "Curriculum" });
    expect(within(nav).getByRole("button", { name: "Streaming" }).getAttribute("aria-expanded")).toBe("true");
    expect(within(nav).getByRole("button", { name: "Storage" }).getAttribute("aria-expanded")).toBe("false");
  });

  it("folds and unfolds a section; a folded section is inert", async () => {
    render(<BranchedMenu sections={sections} />);
    const head = screen.getByRole("button", { name: "Streaming" });
    const body = () => document.getElementById(head.getAttribute("aria-controls")!)!;
    expect(body().hasAttribute("inert")).toBe(true);
    await userEvent.click(head);
    expect(head.getAttribute("aria-expanded")).toBe("true");
    expect(body().hasAttribute("inert")).toBe(false);
  });
});

describe("the header's reading state", () => {
  const built = [
    { href: "/concepts/one/", title: "One" },
    { href: "/concepts/two/", title: "Two" },
    { href: "/concepts/three/", title: "Three" },
  ];
  const href = (name: RegExp) => screen.getByRole("link", { name }).getAttribute("href");

  it("starts at the first page with nothing read", () => {
    render(<ReadingBar pages={built} />);
    expect(screen.getByText("0 of 3 read")).toBeTruthy();
    expect(href(/Next up/)).toBe("/concepts/one/");
    expect(screen.queryByRole("link", { name: /Continue reading/ })).toBeNull();
  });

  it("counts a visited page once and offers the one after it", () => {
    path = "/concepts/two"; // no trailing slash: the same page
    const first = render(<ReadingBar pages={built} />);
    expect(screen.getByText("1 of 3 read")).toBeTruthy();
    expect(href(/Next up/)).toBe("/concepts/three/");
    // The page being read is never offered as the one to continue.
    expect(screen.queryByRole("link", { name: /Continue reading/ })).toBeNull();
    first.unmount();
    path = "/";
    render(<ReadingBar pages={built} />);
    expect(screen.getByText("1 of 3 read")).toBeTruthy();
    expect(href(/Continue reading/)).toBe("/concepts/two/");
  });

  it("still renders when storage throws or holds junk", () => {
    localStorage.setItem("sdde.visited", "{not json");
    render(<ReadingBar pages={built} />);
    expect(screen.getByText("0 of 3 read")).toBeTruthy();
    cleanup();
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    path = "/concepts/one/";
    render(<ReadingBar pages={built} />);
    expect(screen.getByText("0 of 3 read")).toBeTruthy();
  });
});

describe("the header on a phone", () => {
  // The layout itself is measured in e2e/stage-bar.spec.ts; this is which parts share the box that sticks.
  it("sticks the home link, Menu and sections, and leaves the reading links outside that box", () => {
    render(<SiteMenu sections={sections} pages={[{ href: "/concepts/one/", title: "One" }]} />);
    const header = screen.getByRole("banner");
    const stuck = header.querySelector<HTMLElement>("[data-site-bar]")!;
    expect(within(stuck).getByRole("button", { name: "Menu" })).toBeTruthy();
    expect(within(stuck).getByRole("navigation", { name: "Sections" })).toBeTruthy();
    expect(within(stuck).queryByText("0 of 1 read")).toBeNull();
    expect(within(header).getByText("0 of 1 read")).toBeTruthy();
  });
});

describe("what the menu leaves out of a page until it is wanted", () => {
  it("draws a folded section's rows when it is first unfolded and keeps them after folding", async () => {
    render(<BranchedMenu sections={sections} />);
    expect(screen.queryByText("Kafka offsets")).toBeNull();
    const head = screen.getByRole("button", { name: "Streaming" });
    await userEvent.click(head);
    expect(screen.getByRole("link", { name: "Kafka offsets" })).toBeTruthy();
    await userEvent.click(head);
    expect(screen.getByText("Kafka offsets")).toBeTruthy();
  });

  it("builds the drawer's menu when the drawer is first opened", async () => {
    // jsdom has no modal dialogs.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    render(<SiteMenu sections={sections} pages={[]} />);
    const drawer = () => document.querySelector<HTMLElement>('dialog[aria-label="Curriculum menu"]')!;
    expect(within(drawer()).queryByRole("navigation", { hidden: true })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Menu" }));
    expect(within(drawer()).getByRole("navigation", { name: "Curriculum" })).toBeTruthy();
  });
});

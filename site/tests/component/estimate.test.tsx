import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Estimate } from "@/components/page/estimate";
import { loadListed } from "@/lib/trace/manifest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/trace/manifest", async (original) => {
  const real = await original<typeof import("@/lib/trace/manifest")>();
  return { ...real, loadListed: vi.fn(real.loadListed) };
});

// 2,000 x 1,500,000 B = 3 GB; ceil(2,000 / 300) = 7.
const DEMO = {
  terms: { events: "events", bytes_per_event: "an event", per_partition: "a partition" },
  estimates: [
    {
      id: "volume",
      label: "volume",
      value: 3000000000,
      unit: "bytes/day",
      formula: "events * bytes_per_event",
      inputs: { events: 2000, bytes_per_event: 1500000 },
    },
    {
      id: "partitions",
      label: "partitions",
      value: 7,
      unit: "partitions",
      formula: "ceil(events / per_partition) ** 1",
      inputs: { events: 2000, per_partition: 300 },
    },
  ],
};

// Hand-derived from data/orders/assumptions.yaml: 500,000 x 3 = 1,500,000; / 24 = 62,500; x 3 = 187,500;
// 1,500,000 x 120 B = 180 MB; 24 x 2 = 48; 24 x 1 = 24; x 7 = 168; 24 x 20 KB x 30 = 14.4 MB.
const ROWS = [
  ["change rows a day", "500,000 orders × 3 changes each", "1,500,000 rows/day"],
  ["mean hour", "1,500,000 rows ÷ 24 hours", "62,500 rows/hour"],
  ["peak hour", "62,500 rows × 3 peak ratio", "187,500 rows/hour"],
  ["change volume (proxy)", "1,500,000 rows × 120 B a row", "180 MB/day"],
  ["data files written", "24 loads × 2 files each", "48 files/day"],
  ["snapshots written", "24 loads × 3 snapshots each", "72 snapshots/day"],
  ["snapshots kept", "72 snapshots × 7 days kept", "504 snapshots"],
  ["metadata growth", "72 snapshots × 20 KB each × 30 days", "43.2 MB/month"],
];

afterEach(cleanup);

describe("Estimate", () => {
  it("is one table of quantity, calculation and result in human units, with no identity row", () => {
    render(<Estimate topic="orders" />);
    const table = screen.getByRole("table");
    const [head, ...body] = within(table).getAllByRole("row");
    expect([...head.children].map((c) => c.textContent)).toEqual(["quantity", "calculation", "result"]);
    expect(body.map((r) => [...r.children].map((c) => c.textContent))).toEqual(ROWS);
  });

  it("says what each key number decides", () => {
    render(<Estimate topic="orders" />);
    const lines = screen.getAllByRole("listitem").map((li) => li.textContent!);
    // Copied word for word from the question page this component was moved out of.
    expect(lines).toEqual([
      "187,500 rows in the peak hour: the batch one PyIceberg process has to read and merge before the next load. " +
        "This page did not time that size, so time it before you settle on one process.",
      "180 MB of changes a day: a proxy, small enough to start with CSV staging files. " +
        "Measure the real row width before you trust it.",
      "48 data files a day: small files pile up, so plan compaction.",
      "504 snapshots kept: schedule snapshot expiry to match the retention audits need, " +
        "or old snapshots and their files keep growing.",
    ]);
  });

  it("is the size section", () => {
    const { container } = render(<Estimate topic="orders" />);
    expect(container.firstElementChild?.getAttribute("data-section")).toBe("size");
  });

  it("renders another topic: functions, powers, GB, and no decision list when the data has none", () => {
    vi.mocked(loadListed).mockReturnValueOnce(DEMO);
    render(<Estimate topic="demo" />);
    const body = within(screen.getByRole("table")).getAllByRole("row").slice(1);
    expect(body.map((r) => [...r.children].map((c) => c.textContent))).toEqual([
      ["volume", "2,000 events × 1.5 MB an event", "3 GB/day"],
      ["partitions", "ceil(2,000 events ÷ 300 a partition) ^ 1", "7 partitions"],
    ]);
    expect(vi.mocked(loadListed).mock.lastCall?.[1]).toBe("estimate/demo.json");
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.queryByText("What the numbers decide:")).toBeNull();
  });

  it("fails on an input with no words and on a topic with no data", () => {
    vi.mocked(loadListed).mockReturnValueOnce({ ...DEMO, terms: {} });
    expect(() => Estimate({ topic: "demo" })).toThrow(/no words or value for events/);
    expect(() => Estimate({ topic: "nope" })).toThrow(/estimate\/nope\.json/);
  });
});

describe("<Estimate> and the size section", () => {
  it("is the page's size section unless told it is a second table", () => {
    expect(render(<Estimate topic="orders" />).container.querySelectorAll('[data-section="size"]').length).toBe(1);
    cleanup();
    const second = render(<Estimate topic="orders-scale" section={false} />).container;
    expect(second.querySelector('[data-section="size"]')).toBeNull();
    expect(second.querySelector("table")).not.toBeNull();
  });
});

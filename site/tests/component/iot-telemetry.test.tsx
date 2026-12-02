// G16 page parts: what the reader sees, against values worked out by hand from content/claims/g16.md.
// Docs only: nothing is run, so the numbers are arithmetic from assumed inputs and the rows are an illustration.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import parts from "@/components/stages/iot-telemetry";
import { Kept, OutageReplay, Rates, Tables, TenTimes } from "@/components/stages/iot-telemetry/data";
import { hourRow, ILLUSTRATION, type Reading } from "@/components/stages/iot-telemetry/rules";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "iot-telemetry";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

// Through a variable: Vite rewrites a `new URL` written in place into an asset address.
const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/questions/${SLUG}.mdx`);
const plain = () => page().replace(/<Cite [^>]*\/>/g, "").replace(/[`*]/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");

function rows(caption: string) {
  const table = screen.getByRole("table", { name: caption });
  return [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));
}

const r = (seq: number, value: number, event: number, received: number): Reading => ({ boot: 3, seq, value, event, received });

describe("iot telemetry", () => {
  it("is registered as a 25 minute docs question that cites only listed cards", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect([entry.kind, entry.evidence]).toEqual(["question", "docs"]);
    expect(entry.kind === "question" && entry.minutes).toBe(25);
    const used = [...page().matchAll(/<Cite id="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
    expect(used.length).toBeGreaterThan(20);
    for (const id of used) expect(entry.cards, id).toContain(id);
  });

  it("counts each reading of the hour once, and late data changes the hour", () => {
    // Before seq 4: -18 and -17. The resend of seq 2 adds nothing; seq 3 never came.
    const first = hourRow(ILLUSTRATION.filter((x) => x.seq !== 4));
    expect(first).toMatchObject({ n: 2, sum: -35, average: -17.5, coverage: "2 of 360", conflicts: 0 });
    // -18 - 17 - 16 = -51 over 3.
    expect(hourRow(ILLUSTRATION)).toMatchObject({ n: 3, sum: -51, average: -17, coverage: "3 of 360", conflicts: 0 });
    // An hour with nothing has no average, never 0 degrees.
    expect(hourRow([])).toMatchObject({ n: 0, average: null, coverage: "0 of 360" });
  });

  it("keeps the first received copy of a conflicting resend and refuses a clock far ahead", () => {
    // Given out of order on purpose: the copy received at 11 wins over the one received at 20.
    expect(hourRow([r(2, 99, 10, 20), r(2, -17, 10, 11)])).toMatchObject({ n: 1, sum: -17, conflicts: 1 });
    // Practice 2: 4, 6, 6 again, then 9 dated a year ahead of its received time.
    expect(hourRow([r(1, 4, 0, 1), r(2, 6, 10, 11), r(2, 6, 10, 12), r(3, 9, 31_536_020, 21)])).toMatchObject({ n: 2, average: 5, coverage: "2 of 360" });
    // 300 s ahead is allowed, 301 s is not.
    expect(hourRow([r(1, 4, 300, 0)]).n).toBe(1);
    expect(hourRow([r(1, 4, 301, 0)]).n).toBe(0);
  });

  it("steps the six rows of one sensor to the rebuilt hour", () => {
    const { container } = render(<>{parts().top}</>);
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Interactive" })));
    const hour = () => [...container.querySelectorAll("[data-hour] dd")].map((d) => d.textContent);
    expect(hour()).toEqual(["0 of 360", "empty"]);
    const want = [
      ["2 of 360", "-17.5"],
      ["2 of 360", "-17.5"],
      ["2 of 360", "-17.5"],
      ["3 of 360", "-17.0"],
    ];
    want.forEach((values, i) => {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect(hour(), `step ${i + 1}`).toEqual(values);
    });
    expect([...container.querySelectorAll("[data-reading]")].map((e) => e.getAttribute("data-state"))).toEqual(["counted", "counted", "resend", "missing", "late"]);
  });

  it("computes the sizes from the assumed fleet", () => {
    render(
      <>
        <Rates />
        <Kept />
        <TenTimes />
        <OutageReplay />
      </>,
    );
    // 100,000 / 10 = 10,000; x 200 B = 2 MB; x 86,400 = 864,000,000; x 200 B = 172.8 GB.
    expect(rows("Estimated, assuming 100,000 sensors, one 200 byte reading each 10 seconds").map((x) => x[1])).toEqual(["10,000", "2 MB", "864,000,000", "172.8 GB"]);
    // 172.8 x 90 = 15,552 GB; 172.8 x 7 x 3 = 3,628.8 GB; 100,000 x 24.
    expect(rows("Estimated storage, before compression and headroom").map((x) => x[1])).toEqual(["15.6 TB", "3.6 TB", "2,400,000"]);
    expect(rows("Estimated, today and with 10 times the sensors").map((x) => x.slice(1))).toEqual([
      ["10,000", "100,000"],
      ["100,000", "1,000,000"],
      ["36,000,000", "360,000,000"],
      ["3,000,000", "30,000,000"],
      ["5", "50"],
    ]);
    // 5,000 x 360 = 1,800,000; 10,000 + 5,000; 5,000 x 100.
    expect(rows("Estimated, 5,000 sensors back after an hour offline").map((x) => x[1])).toEqual(["1,800,000", "360 seconds", "15,000", "500,000"]);
    for (const table of screen.getAllByRole("table")) expect(table.querySelectorAll("tbody tr").length).toBeLessThanOrEqual(5);
  });

  it("shows each warehouse table with the columns that key it", () => {
    render(<Tables />);
    expect(rows("Warehouse tables").map((x) => [x[0], x[1].split(". Key: ")[1]])).toEqual([
      ["sensor_registry", "sensor_id"],
      ["reading_raw", "none, append only"],
      ["sensor_hour", "sensor_id, hour"],
      ["silent_sensor", "sensor_id"],
    ]);
  });

  it("states each setting, rule and repair with its condition", () => {
    const text = plain();
    for (const said of [
      // Decisions, with the reversal condition.
      "15 to 20 minutes", "11 minutes", "about 16,667", "at least 15 of the 30", "passed the end of its window", "checkpoints", "MSK Serverless", "stand-in", "5 times the smaller", "both directions",
      // Ingestion.
      "QoS 1", "PUBACK", "100 publishes a second", "acks", "min.insync.replicas", "Base64", "Basic Ingest", "three weeks", "7 days",
      // Alerts.
      "30 seconds", "1 minute", "5 minutes after", "side output", "not enough data", "only if no item with this key", "repeated message",
      // History.
      "first received", "append-only", "60 days", "30 days", "90 days", "SHOW_INITIAL_ROWS", "1,440", "sums and counts", "20 percent", "15 minutes", "Last Will",
      // Scale.
      "20,000", "2,000 in select Regions", "500,000 concurrent", "128 KB", "adding partitions later moves keys",
    ]) expect(text, said).toContain(said);
    expect(text).toContain("A reading that reaches neither Kafka nor the error bucket is lost");
    expect(page()).not.toContain("```");
    expect(page()).not.toContain("<CodeCard");
    expect(page()).not.toMatch(/\bquiet|\breal\b|—/i);
  });

  it("gives self-contained practice with the sheet's answers and five follow-ups", () => {
    const text = plain();
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
    expect(page().match(/<Reveal question="Follow-up:/g)).toHaveLength(5);
    // 20,000 / 20; x 300 B x 86,400; 3,600 / 20; (1,440 + 360) / 396; 2,000 sensors: 1,800 s / 10 and 180 / 2.
    for (const said of ["1,000 readings a second", "25.92 GB", "180", "2 of 360", "about 4.5", "90 seconds", "4,000", "neither"]) expect(text, said).toContain(said);
  });

  it("opens on the two paths and the production board", () => {
    window.history.replaceState(null, "", "/?view=static");
    const { container } = render(<>{parts().top}</>);
    expect(container.textContent).toContain("Try it: press Next twice to watch a resend count once");
    // A phone shows both readers hanging off the stored readings, not one under the other.
    const fork = container.querySelector('.sd-board-stacked svg[aria-label="Stored readings"]')!;
    expect(fork.querySelectorAll("[data-thread]")).toHaveLength(2);
    expect(fork.textContent).toContain("Hourly history");
    const tabs = screen.getAllByRole("tab").map((t) => t.textContent);
    expect(tabs).toEqual(["Two paths", "In production"]);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    for (const node of arch[SLUG].nodes) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${node.name.replace(/[()]/g, "\\$&")},`) }).length, node.name).toBeGreaterThan(0);
    }
  });

  it("draws each writer of the sheet's board table", () => {
    const topic = arch[SLUG];
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    expect(topic.nodes).toHaveLength(11);
    expect(topic.edges).toHaveLength(14);
    expect(into("iot")).toEqual(["sensors"]);
    // The error bucket and its replay are told on the page and in the IoT node, not drawn.
    expect(into("kafka")).toEqual(["iot"]);
    expect(into("flink")).toEqual(["kafka"]);
    expect(into("live")).toEqual(["flink", "notifier"]);
    expect(into("notifier")).toEqual(["live"]);
    expect(into("sink")).toEqual(["kafka"]);
    expect(into("tables")).toEqual(["api", "jobs", "sink"]);
    expect(into("jobs")).toEqual(["tables"]);
    expect(into("api")).toEqual(["live", "tables"]);
    expect(into("web")).toEqual(["api"]);
    expect(["iot", "live"].map((id) => topic.nodes.find((n) => n.id === id)!.icon)).toEqual(["iot-core", "dynamodb"]);
  });
});

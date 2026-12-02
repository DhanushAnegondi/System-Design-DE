// M8 page parts. Expected values are typed by hand from the claim sheet (content/claims/m8.md).
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentType } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Estimate } from "@/components/page/estimate";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/events-and-semi-structured-data";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const slug = "events-and-semi-structured-data";
const part = (name: string) => parts().components![name] as ComponentType;
const body = (table: HTMLElement) => [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent));
const table = (caption: string | RegExp) => body(screen.getByRole("table", { name: caption }));
const show = (name: string) => {
  const Part = part(name);
  return render(<Part />).container;
};

describe("M8 events and semi-structured data", () => {
  it("is registered as a concept page in the modeling track", () => {
    const entry = pages.find((p) => p.slug === slug) as { kind: string; track?: string } | undefined;
    expect([entry?.kind, entry?.track]).toEqual(["concept", "modeling"]);
  });

  it("shows the door seconds repeating per reading row, 47 against 89", () => {
    const container = show("TwoGrains");
    expect(table("Door seconds before and after the join")).toEqual([["e1", "12", "2", "24"], ["e2", "0", "2", "0"], ["e3", "30", "2", "60"], ["e5", "5", "1", "5"]]);
    expect(container.textContent).toContain("once per event the total is 47 seconds");
    expect(container.textContent).toContain("over the joined rows it is 89");
  });

  it("splits one message into envelope and payload", () => {
    const [envelope, payload] = [...show("Message").querySelectorAll("pre")].map((p) => p.textContent!);
    for (const key of ["event_id", "type", "schema_version", "device_id", "shop_id", "sent_at"]) {
      expect(envelope).toContain(key);
      expect(payload).not.toContain(key);
    }
    for (const key of ["door_open_s", "readings", "temp_c"]) expect(payload).toContain(key);
    expect(envelope).not.toContain("door_open_s");
  });

  it("shows what each way of reading returns for the picked delivery", () => {
    const container = show("Picker");
    const pick = (name: string) => {
      act(() => void fireEvent.click(screen.getByRole("radio", { name })));
      return [table("What each way of reading returns"), container.querySelector("[data-said]")!.textContent];
    };
    expect(pick("JSON null")).toEqual([[["top", "7.9", "7.9", "SQL NULL"], ["bottom", "JSON null", "SQL NULL", "SQL NULL"]], "Delivery d3, version 1: accepted."]);
    expect(pick("new key")).toEqual([[["top", "SQL NULL", "SQL NULL", "8.4"], ["bottom", "SQL NULL", "SQL NULL", "8.8"]], "Delivery d5, version 2: rejected, unknown_version."]);
    expect(pick("text")).toEqual([[["top", '"n/a"', "n/a", "SQL NULL"]], "Delivery d8, version 1: rejected, bad_type."]);
  });

  it("tells a JSON null from a missing key, and shows the cast error", () => {
    show("NullMissing");
    expect(table("A null and a missing key")).toEqual([["JSON null (d3, bottom)", "JSON null", "SQL NULL", "null", "yes"], ["key missing (d5, top)", "SQL NULL", "SQL NULL", "SQL NULL", "no"]]);
    cleanup();
    expect(show("CastError").textContent).toContain('invalid input syntax for type numeric: "n/a"');
    cleanup();
    show("JsonTypes");
    expect(table("The same text in two types")).toEqual([["json", '{"a":1,"a":2}'], ["jsonb", '{"a": 2}']]);
  });

  it("gives each delivery its outcome and reason", () => {
    show("Outcomes");
    expect(table("Written, or already there")).toEqual([["d1", "e1", "accepted"], ["d2", "e2", "accepted"], ["d3", "e3", "accepted"], ["d4", "e1", "duplicate"], ["d6", "e5", "accepted"]]);
    expect(table("Kept back with a reason")).toEqual([["d5", "e4", "rejected", "unknown_version"], ["d7", "e1", "held", "content_conflict"], ["d8", "e6", "rejected", "bad_type"], ["d9", "e7", "held", "reading_conflict"]]);
  });

  it("shows the crash, the second parse, the latest readings and fridge F2", () => {
    const crash = show("Crash").textContent!;
    expect(crash).toContain("1 event, 2 readings and 1 outcome");
    expect(crash).toContain("0 events, 0 readings and 0 outcomes");
    cleanup();
    const again = show("Reparse").textContent!;
    expect(again).toContain("5 events, 9 reading rows and 55 door seconds");
    expect(again).toContain("second run changed nothing");
    cleanup();
    show("Latest");
    expect(table("Latest reading per fridge and probe")).toEqual([["F1", "bottom", "10:04", "4.3"], ["F1", "top", "10:04", "4.0"], ["F2", "bottom", "10:04", "8.8"], ["F2", "top", "10:04", "8.4"]]);
    cleanup();
    show("FridgeTwo");
    expect(table("Fridge F2 average temperature")).toEqual([["before version 2", "2", "1", "7.90"], ["after version 2", "4", "3", "8.37"]]);
    cleanup();
    expect(show("Generated").textContent).toContain("GENERATED ALWAYS AS ((body ->> 'schema_version')::integer) STORED");
  });

  it("steps nine deliveries and the second parse into their outcomes", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="l" trace={trace}>
        <StepControls playerId="l" />
        {stage}
      </PlayerProvider>,
    );
    // accepted | duplicate | held | rejected
    const places = () => [...container.querySelectorAll("[data-place]")].map((p) => [...p.querySelectorAll("[data-delivery]")].map((d) => d.textContent).join(" "));
    const status = () => container.querySelector('[role="status"]')!.textContent;
    const seen: [string, string][] = [];
    for (let i = 0; i < 10; i++) {
      act(() => void fireEvent.click(screen.getByRole("button", { name: "next" })));
      seen.push([places().join("|"), status()!]);
    }
    const said = (events: number, rows: number, door: number) => `${events} events, ${rows} reading rows, door total ${door} s.`;
    expect(seen).toEqual([
      ["d1|||", "1 event, 2 reading rows, door total 12 s."],
      ["d1 d2|||", said(2, 4, 12)],
      ["d1 d2 d3|||", said(3, 6, 42)],
      ["d1 d2 d3|d4||", said(3, 6, 42)],
      ["d1 d2 d3|d4||d5", said(3, 6, 42)],
      ["d1 d2 d3 d6|d4||d5", said(4, 7, 47)],
      ["d1 d2 d3 d6|d4|d7|d5", said(4, 7, 47)],
      ["d1 d2 d3 d6|d4|d7|d5 d8", said(4, 7, 47)],
      ["d1 d2 d3 d6|d4|d7 d9|d5 d8", said(4, 7, 47)],
      ["d1 d2 d3 d5 d6|d4|d7 d9|d8", said(5, 9, 55)],
    ]);
    expect(container.textContent).not.toMatch(/captured|simulated/i);
  });

  it("estimates a day of messages from stated assumptions", () => {
    // 20,000 x 1,440 = 28,800,000; x 400 B = 11.52 GB; x 2 = 57,600,000.
    const { container } = render(<Estimate topic={slug} />);
    for (const value of ["28,800,000", "11.52 GB", "57,600,000", "assumed"]) expect(container.textContent).toContain(value);
  });

  it("asks the practice with its four deliveries", () => {
    show("PracticeRows");
    expect(table("Deliveries, in order").map((r) => r.slice(0, 4))).toEqual([["1", "e1", "1", "20"], ["2", "e2", "1", "10"], ["3", "e1", "1", "20"], ["4", "e4", "2", "0"]]);
  });

  it("opens on the two grains, then the join, the loader and production boards", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    const open = (name: string) => act(() => void fireEvent.click(screen.getByRole("tab", { name })));
    for (const value of ["door_open_s 12", "top 3.8", "bottom 4.1"]) expect(panel()).toContain(value);
    open("Join repeats");
    for (const value of ["47", "89"]) expect(panel()).toContain(value);
    open("Four outcomes");
    for (const value of ["d1 d2 d3 d6", "d4", "d7 d9", "d5 d8"]) expect(panel()).toContain(value);
    open("In production");
    for (const value of ["web app", "Ingestion API", "Lambda", "Kafka topic", "cache"]) expect(panel()).toContain(value);
  });

  it("draws the production flow with a job between every pair of stores", () => {
    const topic = arch[slug];
    const edges = topic.edges.map((e) => `${e.from}>${e.to}`);
    for (const edge of ["probes>gateway", "gateway>api", "api>topic", "topic>writer", "writer>raw", "raw>parser", "parser>tables", "parser>cache", "cache>status", "status>web", "tables>checks", "checks>alerts"])
      expect(edges).toContain(edge);
    for (const direct of ["topic>raw", "raw>tables", "tables>cache", "tables>status"]) expect(edges).not.toContain(direct);
    expect(topic.scale).not.toContain("not a run");
  });
});

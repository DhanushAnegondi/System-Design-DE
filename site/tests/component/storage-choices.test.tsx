// H2 page parts: what the reader sees, against values worked out by hand from content/claims/h2.md.
// Docs only: nothing is run, so the numbers are arithmetic from assumed inputs and the frames are the documented rules.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PhaseList } from "@/components/proto/readouts/phase-list";
import parts from "@/components/stages/storage-choices";
import { BreaksCopy, BreaksStores, Compare, SizeLoad, SizeReport } from "@/components/stages/storage-choices/data";
import { SIZES } from "@/components/stages/storage-choices/rules";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider, useStep } from "@/player/provider";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "storage-choices";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

// Through a variable: Vite rewrites a `new URL` written in place into an asset address.
const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/concepts/${SLUG}.mdx`);
const plain = () => page().replace(/<Cite [^>]*\/>/g, "").replace(/[`*]/g, "");

function rows(caption: string) {
  const table = screen.getByRole("table", { name: caption });
  return [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));
}

// The caption the stage bar would show: the stage alone has no read-out.
function Said() {
  const step = useStep();
  return <p data-caption="">{step?.caption}</p>;
}

describe("storage choices", () => {
  it("is registered as a docs concept that cites only listed cards", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect([entry.kind, entry.evidence]).toEqual(["concept", "docs"]);
    const used = [...page().matchAll(/<Cite id="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
    expect(used.length).toBeGreaterThan(30);
    for (const id of used) expect(entry.cards, id).toContain(id);
  });

  it("computes the sheet's numbers from the assumed inputs", () => {
    expect(SIZES).toEqual({
      neededMB: 480, // 20,000,000 x 3 x 8 B
      wholeGB: 10, // 20,000,000 x 500 B
      scanUnits: 1_250_000, // 10,000,000 KB / 4 KB x 0.5
      sessionUnits: 0.5, // 2 KB is one 4 KB unit, halved when eventual
      sessionsUnits: 20_000, // 40,000 x 0.5
      sessionsStrong: 40_000,
      sessionPartitions: 7, // 20,000 / 3,000 = 6.7
      copySeconds: 200, // 10,000 MB / 50
      tenGB: 100,
      tenMinutes: 33, // 2,000 s
    });
    render(
      <>
        <SizeReport />
        <SizeLoad />
      </>,
    );
    expect(rows("The report, estimated assuming 20,000,000 tickets of 500 bytes").map((x) => x[1])).toEqual(["480 MB", "10 GB", "about 1,250,000"]);
    expect(rows("Sessions and the nightly copy, estimated from assumed rates").map((x) => x[1])).toEqual(["20,000 (strong: 40,000)", "at least 7", "200 seconds", "about 33 minutes"]);
  });

  it("lets the reader pick one of four questions, and the stores and caption follow the choice", () => {
    const made = parts();
    const { container } = render(
      <PlayerProvider id="t" trace={made.trace}>
        {made.stage}
        <PhaseList />
        <Said />
      </PlayerProvider>,
    );
    const stores = () => [...container.querySelectorAll("[data-store]")].map((s) => `${s.getAttribute("data-store")}: ${s.querySelector("[data-how]")!.textContent} ${s.querySelector("[data-touches]")!.textContent}`);
    const caption = () => container.querySelector("[data-caption]")!.textContent!;
    expect(made.trace.phases.map((p) => p.label)).toEqual(["Sell", "Session", "Event page", "Report"]);
    expect(made.trace.steps.map((s) => s.phase)).toEqual(made.trace.phases.map((p) => p.id));
    for (const step of made.trace.steps) expect(step.caption.length, step.id).toBeLessThanOrEqual(120);
    expect(stores().map((s) => s.split(":")[0])).toEqual(["PostgreSQL", "Amazon DynamoDB", "Amazon DocumentDB", "Snowflake standard table"]);

    const choose = (name: string) => fireEvent.click(within(screen.getByRole("list", { name: "Phases" })).getByRole("button", { name }));
    // Out of order: a choice must not depend on stepping to it.
    choose("Report");
    expect(caption()).toMatch(/Snowflake.*columns/);
    expect(stores()[0]).toContain("10 GB");
    expect(stores()[1]).toContain("1,250,000 read units");
    expect(stores()[3]).toContain("480 MB");
    expect(container.textContent).toContain("no index or precomputed total");
    choose("Sell");
    expect(caption()).toMatch(/second buyer/);
    expect(stores()[0]).toContain("unique rule");
    expect(stores()[1]).toContain("no item has that key");
    expect(stores()[2]).toContain("We would not pick it");
    expect(stores()[3]).toContain("does not enforce");
    choose("Session");
    expect(caption()).toMatch(/id/);
    expect(stores()[1]).toContain("0.5 read units");
    expect(stores()[3]).toContain("our judgement");
    choose("Event page");
    expect(stores()[0]).toContain("jsonb");
    expect(stores()[1]).toContain("400 KB");
    expect(stores()[2]).toContain("document");
    expect(stores()[3]).toContain("our choice");
  });

  it("says what to try above the view switch and draws the four shapes first", () => {
    const made = parts();
    render(<>{made.lede}</>);
    expect(document.body.textContent).toContain("Try it: choose Interactive, then press Report");
    cleanup();
    render(<>{made.boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Four shapes", "In production"]);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    for (const node of arch[SLUG].nodes) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    }
  });

  it("draws each writer of the sheet's board table with official marks", () => {
    const topic = arch[SLUG];
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    expect(topic.nodes).toHaveLength(9);
    expect(topic.edges).toHaveLength(8);
    expect(into("api")).toEqual(["app", "events"]);
    expect(into("orders")).toEqual(["api"]);
    expect(into("sessions")).toEqual(["api"]);
    expect(into("events")).toEqual(["organiser"]);
    expect(into("export")).toEqual(["orders"]);
    expect(into("sales")).toEqual(["export"]);
    expect(into("dashboards")).toEqual(["sales"]);
    const icon = (id: string) => topic.nodes.find((n) => n.id === id)!.icon;
    expect(["orders", "sessions", "events", "export", "sales"].map(icon)).toEqual(["postgres", "dynamodb", "documentdb", "airflow", "snowflake"]);
  });

  it("compares the four stores on the same four questions, and lists six failures", () => {
    render(
      <>
        <Compare />
        <BreaksStores />
        <BreaksCopy />
      </>,
    );
    expect(rows("The same four questions, side by side").map((x) => x[0])).toEqual(["Sell one seat", "Session by id", "Event page", "Report, 3 years"]);
    const broken = [...rows("What breaks while selling and looking up"), ...rows("What breaks around the report")];
    expect(broken.map((x) => x[0])).toEqual(["New question with no key (DynamoDB)", "Missing index (DocumentDB)", "Expired session still readable", "Report on the selling database", "Copy failed", "Doubled rows in the copy"]);
    for (const row of broken) expect(row.every((cell) => cell.length > 3), row[0]).toBe(true);
  });

  it("states each rule with its product and condition", () => {
    const text = plain();
    for (const said of [
      "not from the product names", "one relational database", "measured",
      "unique constraint", "foreign key", "completely or not at all", "NOT NULL", "two null values", "waits", "same booking id", "payment provider", "Cancellations are not covered", "scan the whole table",
      "partition key", "no table joins", "400 KB", "ConsistentRead", "eventually consistent", "global secondary index", "100 writes", "within a few days", "checks the expiry on every read",
      "COLLSCAN", "every write", "transactions across", "jsonb", "GIN", "locks the whole row", "nightly check",
      "micro-partitions", "not enforced", "hybrid tables",
      "REPEATABLE READ", "staging", "above zero", "data as of", "max_active_runs", "by hand", "one query", "Apache Airflow", "up to about a day old", "stream and task",
      "no index or precomputed total", "ScannedCount", "partitions scanned", "PostgreSQL alone",
    ]) expect(text, said).toContain(said);
    expect(text).not.toMatch(/\bdatabases (do|are|will|can|always|never)\b/i);
    expect(page()).not.toContain("```");
    expect(page()).not.toContain("<CodeCard");
    expect(page()).not.toMatch(/\bquiet|\breal\b|—/i);
  });

  it("gives self-contained practice with the sheet's answers and four follow-ups", () => {
    const text = plain();
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
    expect(page().match(/<Reveal question="Follow-up:/g)).toHaveLength(4);
    for (const said of ["20 minutes", "about 1,250,000 read units", "0.5", "16 GB", "800 MB", "12,000 read units", "at least 4", "you have the seat", "previous night"]) expect(text, said).toContain(said);
  });
});

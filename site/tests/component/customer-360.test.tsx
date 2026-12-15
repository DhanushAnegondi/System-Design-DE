// G17 page parts: what the reader sees, against values worked out by hand from content/claims/g17.md.
// Docs only: nothing is run, so the numbers are arithmetic from assumed inputs and the rows are an illustration.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { placeTiers } from "@/components/preview/layout";
import parts from "@/components/stages/customer-360";
import { Daily, Matching, SamRecords, StateTables } from "@/components/stages/customer-360/data";
import { type Change, resolve } from "@/components/stages/customer-360/rules";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "customer-360";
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

const add = (key: string, email?: string, phone?: string): Change => ({ add: { key, email, phone } });
const remove = (key: string): Change => ({ remove: key });
// Arrival order of the sheet: S1, B9, H3, A7.
const SAM = [add("S1", "sam@example.com"), add("B9", "s.lee@work.example"), add("H3", undefined, "555-0100"), add("A7", "sam@example.com", "555-0100")];

describe("customer 360", () => {
  it("is registered as a 25 minute docs question that cites only listed cards", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect([entry.kind, entry.evidence]).toEqual(["question", "docs"]);
    expect(entry.kind === "question" && entry.minutes).toBe(25);
    const used = [...page().matchAll(/<Cite id="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
    expect(used.length).toBeGreaterThan(20);
    for (const id of used) expect(entry.cards, id).toContain(id);
  });

  it("links Sam's records one by one, and unlinks them when A7 is deleted", () => {
    expect(resolve(SAM.slice(0, 3))).toEqual({ customers: { S1: "C1", B9: "C2", H3: "C3" }, aliases: {}, removed: [] });
    // A7 shares the email with S1 and the phone with H3: C1 wins, C3 points to it.
    expect(resolve(SAM)).toEqual({ customers: { S1: "C1", B9: "C2", H3: "C1", A7: "C1" }, aliases: { C3: "C1" }, removed: [] });
    // Without A7 the two have nothing in common; C3 is live again on its own anchor.
    expect(resolve([...SAM, remove("A7")])).toEqual({ customers: { S1: "C1", B9: "C2", H3: "C3" }, aliases: {}, removed: [] });
  });

  it("moves a deleted anchor by the rule, and removes an id whose records are all gone", () => {
    // S1 anchors C1. H3 already anchors C3, so C1 moves to A7; A7 and H3 still share the phone.
    expect(resolve([...SAM, remove("S1")])).toEqual({ customers: { B9: "C2", H3: "C1", A7: "C1" }, aliases: { C3: "C1" }, removed: [] });
    // Then A7 goes too: every remaining record holds an anchor, so C1 shares H3 with C3.
    expect(resolve([...SAM, remove("S1"), remove("A7")])).toEqual({ customers: { B9: "C2", H3: "C1" }, aliases: { C3: "C1" }, removed: [] });
    expect(resolve([...SAM, remove("B9")]).removed).toEqual(["C2"]);
    // Ids are never reused: a new stranger gets C4, not C2.
    expect(resolve([...SAM, remove("B9"), add("N1", "new@example.com")]).customers.N1).toBe("C4");
  });

  it("answers the two practice cases", () => {
    const first = [add("R1", "x"), add("R2", undefined, "p"), add("R3", "y"), add("R4", "x", "p")];
    expect(resolve(first)).toEqual({ customers: { R1: "C1", R2: "C1", R3: "C3", R4: "C1" }, aliases: { C2: "C1" }, removed: [] });
    expect(resolve([...first, remove("R4")])).toEqual({ customers: { R1: "C1", R2: "C2", R3: "C3" }, aliases: {}, removed: [] });
  });

  it("steps the stage from four strangers to one customer and back", () => {
    const { container } = render(<>{parts().top}</>);
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Interactive" })));
    // Rows keep their place: S1, B9, H3, A7.
    const ids = () => [...container.querySelectorAll("[data-record] [data-customer]")].map((e) => e.textContent);
    const total = () => container.querySelector("[data-total]")!.textContent;
    expect(ids()).toEqual(["not yet", "not yet", "not yet", "not yet"]);
    const want: [string[], string][] = [
      [["C1", "not yet", "not yet", "not yet"], "1"],
      [["C1", "C2", "not yet", "not yet"], "2"],
      [["C1", "C2", "C3", "not yet"], "3"],
      [["C1", "C2", "C1", "C1"], "2"],
      [["C1", "C2", "C3", "deleted"], "3"],
    ];
    want.forEach(([customers, count], i) => {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect(ids(), `step ${i + 1}`).toEqual(customers);
      expect(total(), `step ${i + 1}`).toBe(count);
      const alias = container.querySelector("[data-alias]")!.textContent;
      expect(alias, `step ${i + 1}`).toBe(i === 3 ? "C3 points to C1" : "none");
    });
  });

  it("computes the sizes from the assumed sources", () => {
    render(
      <>
        <SamRecords />
        <Matching />
        <Daily />
      </>,
    );
    // Made-up rows carry the data label, and the shortened phones are said so.
    expect(screen.getByText("simulated")).toBeTruthy();
    expect(rows("Sam's four source records (phones shortened)")).toEqual([
      ["shop S1", "sam@example.com"],
      ["app A7", "sam@example.com, 555-0100"],
      ["support H3", "555-0100"],
      ["billing B9", "s.lee@work.example"],
    ]);
    // 2 + 5 + 3 + 1.5 + 0.5 = 12 million; 12e6 x 11,999,999 / 2; x 2; / 2.4.
    expect(rows("Estimated: today and with 10 times the records").map((r) => r.slice(1))).toEqual([
      ["12,000,000", "120,000,000"],
      ["72 trillion", "7.2 quadrillion"],
      ["24,000,000", "240,000,000"],
      ["5,000,000", "50,000,000"],
    ]);
    // 1% = 120,000; x 2.4 = 288,000; 5e6 / 1,000 = 5,000 s = 83 min; 50,000 s = 13.9 h.
    expect(rows("Estimated: one day of changes and a full republish").map((r) => r.slice(1))).toEqual([
      ["120,000", "1,200,000"],
      ["288,000", "2,880,000"],
      ["about 83 minutes", "about 13.9 hours"],
    ]);
    for (const table of screen.getAllByRole("table")) expect(table.querySelectorAll("tbody tr").length).toBeLessThanOrEqual(5);
  });

  // Rows takes a column called `key` for itself and prints the row number, so the key is asserted as text.
  it("shows what each table is keyed by", () => {
    render(<StateTables />);
    expect(rows("Records and identity").map((r) => [r[0], r[1].split(/key: /i)[1]])).toEqual([
      ["change_raw", "append only."],
      ["source_record", "source, source_key."],
      ["identifier", "source, source_key, type, value."],
      ["identity_map", "source, source_key."],
      ["customer_id", "customer_id."],
    ]);
  });

  it("states each rule and repair with its condition", () => {
    const text = plain();
    for (const said of [
      // Needs and choice.
      "about 15 minutes", "20 data inputs", "0.0 to 1.0",
      // Input and crash safety.
      "APPEND_ONLY = TRUE", "rising version", "work table", "does not end the transaction", "DDL", "one instance", "wait for the current run to finish", "one person",
      // Cleaning, versions, deletes.
      "highest version", "conflicts table", "marked deleted", "Trim", "verified", "does not enforce primary keys",
      // Linking and ids.
      "more than 5 records", "until a person removes it", "the smallest of its own label and the labels of the records it links to", "anchor", "never reused", "lowest id first", "source record", "recheck",
      // Golden record and publish.
      "billing, CRM, shop, app, then support", "Enterprise Edition", "outbox", "PutItem", "absent or its stored batch number is lower", "never deleted", "part of a batch",
      // Repairs.
      "Tell whoever owns privacy", "never join on a name alone", "SHOW_INITIAL_ROWS", "a day before the last successful run", "never in two batches", "stays open for a day",
      // Erasure.
      "blocked", "even keys their source had already deleted", "holds only markers once the publisher finishes", "90 days", "7 days", "exports and backups", "never seen is not blocked",
    ]) expect(text, said).toContain(said);
    expect(page()).not.toContain("```");
    expect(page()).not.toContain("<CodeCard");
    expect(page()).not.toMatch(/\bquiet\b|\bquietly\b|\breal\b|â€”|Debezium/i);
    // Identity resolution is named only after Sam's records are shown.
    expect(page().indexOf("identity resolution")).toBeGreaterThan(page().indexOf("<SamRecords />"));
  });

  it("states the conditions on conflicts, rechecks, replay, lookups and erasure", () => {
    const text = plain();
    for (const said of [
      "First list conflicts", "carries the whole record", "once per record, version and content",
      "even when the stream is empty", "separate groups", "start again at step 2",
      "through the lookup items below or in identity_map", "A shared value returns every match", "5 + 5 + 2 + 1 = 13 minutes", "treat it as unavailable", "ConsistentRead",
      "last successful run started", "run again from the same start", "repair, not a rerun",
      "Loaders keep running", "outbox (sent or not)", "rows per source and source key", "single ones too", "manual-change rule", "run history", "No other write touches those 500 keys",
    ]) expect(text, said).toContain(said);
    expect(text).not.toContain("10 by default");
  });

  it("names the walkthrough and its merge step on the first screen", () => {
    const { container } = render(<>{parts().top}</>);
    expect(container.querySelector("[data-try]")!.textContent).toMatch(/Press Merge to see/);
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Interactive" })));
    const merge = within(container.querySelector<HTMLElement>("[data-stage-phases]")!).getByText("Merge");
    fireEvent.click(merge);
    expect(container.querySelector("[data-alias]")!.textContent).toBe("C3 points to C1");
  });

  it("gives self-contained practice with the sheet's answers and five follow-ups", () => {
    const text = plain();
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
    expect(page().match(/<Reveal question="Follow-up:/g)).toHaveLength(5);
    const practice = text.slice(text.indexOf('<h2 id="practice">'));
    for (const said of ["Two customers", "three customers", "780", "300 are refused", "200 are accepted", "second is listed as a conflict", "lowest anchored id", "more than 5 records"]) expect(practice, said).toContain(said);
  });

  it("opens on the three ideas and the production board", () => {
    window.history.replaceState(null, "", "/?view=static");
    render(<>{parts().top}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Clean, link, number", "In production"]);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    for (const node of arch[SLUG].nodes) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    }
  });

  it("draws each writer of the sheet's board table, with no two wires crossing", () => {
    const topic = arch[SLUG];
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    expect(topic.nodes).toHaveLength(11);
    expect(into("loaders")).toEqual(["sources"]);
    expect(into("raw")).toEqual(["loaders"]);
    // The task reads the stream, and the stored records it compares with.
    expect(into("task")).toEqual(["raw", "tables"]);
    // The task commits; the publisher records finished batches.
    expect(into("tables")).toEqual(["publisher", "task"]);
    expect(into("publisher")).toEqual(["tables"]);
    expect(into("store")).toEqual(["publisher"]);
    expect(into("api")).toEqual(["store"]);
    expect(into("web")).toEqual(["api"]);
    expect(into("analysts")).toEqual(["tables"]);
    expect(into("alerts")).toEqual(["raw", "tables"]);
    for (const narrow of [false, true]) {
      const { edges } = placeTiers(topic, narrow);
      const runs = edges.flatMap(({ edge, points }) => points.slice(1).map((b, i) => ({ id: `${edge.from}>${edge.to}`, a: points[i], b })));
      const between = (v: number, p: number, q: number) => v > Math.min(p, q) + 1 && v < Math.max(p, q) - 1;
      const crossed = runs.flatMap((h) =>
        runs
          .filter((v) => v.id !== h.id && h.a[1] === h.b[1] && v.a[0] === v.b[0])
          .filter((v) => between(v.a[0], h.a[0], h.b[0]) && between(h.a[1], v.a[1], v.b[1]))
          .map((v) => `${h.id} x ${v.id}`),
      );
      expect(crossed, narrow ? "phone" : "wide").toEqual([]);
    }
  });
});

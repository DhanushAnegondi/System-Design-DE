// Q2 page parts: what the reader sees, against values worked out by hand from content/claims/q2.md.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { placeTiers } from "@/components/preview/layout";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/clarifying-questions-and-pushback";
import { Assumed, Budget, FollowUps, HundredTimes, PracticeAnswer, Volume } from "@/components/stages/clarifying-questions-and-pushback/data";
import { STEPS } from "@/components/stages/clarifying-questions-and-pushback/scenes";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "clarifying-questions-and-pushback";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

// The path is a variable: Vite rewrites a literal `new URL(..., import.meta.url)` into an asset address.
const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/concepts/${SLUG}.mdx`);
const plain = (text: string) => text.replace(/<Cite [^>]*\/>/g, "").replace(/`/g, "").replace(/\*\*/g, "");
const section = (id: string) => plain(page().split(`data-section="${id}"`)[1].split("</section>")[0]);

function rows(caption: string) {
  const table = screen.getByRole("table", { name: caption });
  return [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));
}

const shown = () => document.body.textContent!;

describe("clarifying questions and pushback", () => {
  it("is registered as a concept page and cites only cards it lists", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect(entry.kind).toBe("concept");
    const used = [...page().matchAll(/<Cite id="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
    expect(used.length).toBeGreaterThan(15);
    for (const id of used) expect(entry.cards, id).toContain(id);
  });

  it("flips one answer and changes only that box, then settles on the chosen board", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="q2" trace={trace}>
        <StepControls playerId="q2" />
        {stage}
      </PlayerProvider>,
    );
    const boxes = () => [...container.querySelectorAll("[data-box] [data-value]")].map((b) => b.textContent);
    const changing = () => [...container.querySelectorAll("[data-box][data-changing]")].map((b) => b.getAttribute("data-box"));
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
    const pick = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));

    expect(trace.steps).toHaveLength(7);
    // The caption stays true whichever answer the reader flips to.
    const captions = STEPS.slice(0, 6).map((s) => s.text);
    expect(captions[0]).toContain("Next puts our answer back");
    for (const text of captions) expect(text).toMatch(/^This decides /);
    expect(boxes()).toEqual(Array(6).fill("Not asked yet"));
    expect(screen.queryAllByRole("radio")).toHaveLength(0);

    next();
    expect(changing()).toEqual(["load"]);
    expect(screen.getAllByRole("radio").map((r) => r.textContent)).toEqual(["Next morning", "In 5 minutes", "In seconds"]);
    expect(boxes()[0]).toBe("A load every minute or so, with an incremental update");
    pick("Next morning");
    expect(boxes()[0]).toBe("A daily batch job");
    pick("In seconds");
    expect(boxes()[0]).toBe("A stream processor, only for that reader");
    expect(boxes().slice(1)).toEqual(Array(5).fill("Not asked yet"));

    next();
    // The flipped answer does not stay: the board keeps our chain's answer.
    expect(boxes()[0]).toBe("A load every minute or so, with an incremental update");
    expect(changing()).toEqual(["sales"]);
    pick("Never changes");
    expect(boxes()[1]).toBe("Add each sale once; skip a resend");

    next();
    pick("No, keep it");
    expect(boxes()[2]).toBe("Each region with its valid-from and valid-to date");
    next();
    pick("Seconds late");
    expect(boxes()[3]).toBe("A day closes soon after midnight");
    next();
    pick("100 times");
    expect(boxes()[4]).toBe("Redo the sizing before you draw");
    next();
    pick("A glance");
    expect(boxes()[5]).toBe("Warn and show it");

    next();
    expect(changing()).toEqual([]);
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
    expect(boxes()).toEqual([
      "A load every minute or so, with an incremental update",
      "One row per sale; an older version never wins",
      "Only the current region",
      "A closed day can still change",
      "About 46 a second: no part picked for volume",
      "Compare with till day totals; a person holds any gap",
    ]);
  });

  // 400 x 1,000 = 400,000; / 86,400 = 4.63; / 43,200 = 9.26; x 5 = 46.3; x 1,000 B = 400 MB; x 1,095 = 438 GB.
  it("computes the coffee chain's numbers", () => {
    render(
      <>
        <Assumed />
        <Volume />
      </>,
    );
    expect(rows("What we assume").map((r) => r[1])).toEqual(["400", "1,000", "12 hours", "1,000 bytes", "5 times the open-hours average"]);
    expect(rows("What follows from it").map((r) => r[1])).toEqual(["400,000", "about 4.6", "about 9.3", "about 46", "400 MB a day; about 438 GB"]);
  });

  // 60 + 60 + 60 + 60 = 240 of 300. 40,000,000 / 86,400 = 462.96; x 1,000 B = 40 GB.
  it("adds the five-minute budget and the 100 times case", () => {
    render(
      <>
        <Budget />
        <HundredTimes />
      </>,
    );
    expect(rows("A 5 minute budget (assumed)").map((r) => r[1])).toEqual(["60 s", "60 s", "up to 60 s", "60 s", "240 s"]);
    for (const said of ["60 s spare", "40,000,000 sales a day", "about 463 a second", "about 4,630 at the busiest second", "no skipped runs", "40 GB a day"]) expect(shown(), said).toContain(said);
  });

  it("gives five follow-ups, each with a strong and a weak answer", () => {
    render(<FollowUps />);
    const table = rows("What the interviewer asks next");
    expect(table).toHaveLength(5);
    expect(table.every((r) => r.length === 3 && r.every(Boolean))).toBe(true);
  });

  // 200 x 600 = 120,000; / 86,400 = 1.39; / 57,600 = 2.08. x 100 = 12,000,000; / 86,400 = 138.9.
  it.each([
    [1, ["daily visits", "a scan be removed", "changes plan"]],
    [2, ["120,000", "1.4", "2.1"]],
    [3, ["progress marker", "read again", "twice", "breaks", "unique across all desks", "one row per scan id", "one load runs at a time"]],
    [4, ["nothing received since 09:00", "not zero visitors", "09:00 to 17:00", "scan time", "scan id"]],
    [5, ["12,000,000", "139", "keys"]],
  ] as const)("works practice answer %i", (only, said) => {
    render(<PracticeAnswer only={only} />);
    for (const value of said) expect(shown(), value).toContain(value);
  });

  it("keeps each mechanism and its condition in the text", () => {
    const flow = section("flow");
    for (const said of [
      "received time",
      "unique ingest id",
      "append-only stream",
      "highest version, then earliest received time, then smallest ingest id",
      "only when the transaction commits",
      "repeat cannot add a second sale",
      "older version cannot replace a newer one",
      "committed since",
      "depend on which row is used",
      "Snowflake's MERGE by default",
    ]) expect(flow, said).toContain(said);
    const prod = section("prod");
    for (const said of [
      "one instance of a scheduled task",
      "not a person running the MERGE by hand",
      "one person at a time",
      "nothing received",
      "same till id, sale number and version",
      "more than one distinct content",
      "suspend itself",
      "age of the last successful run",
      "14 days by default",
      "log.retention.hours",
      "168",
      "check that the raw table still holds",
      "explicit transaction",
      "roll it back",
      "create the append-only stream now",
      "add nothing twice",
      "or its stream is stale",
      "A total of 0 is a real zero",
      "unknown",
      "marked incomplete",
      "run history",
      "temporarily extends",
      "never moves a sale",
    ]) expect(prod, said).toContain(said);
    const need = section("need");
    for (const said of ["Apache Flink", "watermark", "minimum target lag is 60 seconds", "not a guarantee", "passed the end of a window", "never moves a sale"]) expect(need, said).toContain(said);
  });

  it("keeps tool names out until a need asks for them, and prints no code or link", () => {
    const before = page().split("<Reveal")[0];
    expect(before.length).toBeGreaterThan(500);
    expect(before).not.toMatch(/Snowflake|Flink|Kafka|MERGE/);
    expect(page()).not.toContain("```");
    expect(page()).not.toMatch(/\]\(/);
    expect(page().match(/<Reveal question="\d\./g)!).toHaveLength(5);
    const practice = page().split('data-section="practice"')[1];
    expect(practice).not.toMatch(/\babove\b|walkthrough|simulat|coffee|as you saw/i);
    for (const said of ["gym chain", "200 gyms", "600 scans", "16 hours", "1 to 500", "09:00", "17:00", "before 18:00", "100 times more gyms", "append commits", "in a separate step"]) expect(practice, said).toContain(said);
  });

  it("shows the two ideas and the production board", () => {
    // The first screen sends the reader to the walkthrough, and the phone list keeps what each answer draws.
    expect(parts().lede).toContain("choose Interactive, press Next");
    render(<>{parts().boards}</>);
    expect(shown().match(/so: /g)).toHaveLength(6);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Six questions", "Four moves", "In production"]);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    expect(arch[SLUG].nodes.length).toBeGreaterThan(0);
    for (const node of arch[SLUG].nodes) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    }
  });

  it("draws each writer of the sheet's board table", () => {
    const topic = arch[SLUG];
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    expect(into("api")).toEqual(["tills"]);
    expect(into("raw")).toEqual(["api"]);
    expect(into("task")).toEqual(["raw"]);
    expect(into("sales")).toEqual(["task"]);
    expect(into("reportapi")).toEqual(["sales"]);
    expect(into("web")).toEqual(["reportapi"]);
    expect(into("totals")).toEqual(["api"]);
    expect(into("recon")).toEqual(["sales", "totals"]);
    expect(into("alert")).toEqual(["recon"]);
    // The age of the last load is an input of alerting; no arrow can reach it without crossing one.
    expect(topic.nodes.find((n) => n.id === "alert")!.job).toContain("task's run history");
  });

  it.each([false, true])("crosses no arrow with another, narrow=%s", (narrow) => {
    const runs = placeTiers(arch[SLUG], narrow).edges.flatMap(({ edge, points }) => points.slice(1).map((b, i) => ({ name: `${edge.from}>${edge.to}`, a: points[i], b })));
    expect(runs.length).toBeGreaterThan(0);
    const between = (v: number, p: number, q: number) => v > Math.min(p, q) && v < Math.max(p, q);
    const crossed = runs.flatMap((h) =>
      runs
        .filter((v) => v.name !== h.name && h.a[1] === h.b[1] && v.a[0] === v.b[0] && between(v.a[0], h.a[0], h.b[0]) && between(h.a[1], v.a[1], v.b[1]))
        .map((v) => `${h.name} x ${v.name}`),
    );
    expect(crossed).toEqual([]);
  });
});

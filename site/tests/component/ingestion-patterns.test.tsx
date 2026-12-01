// H5 page parts: what the reader sees, against values worked out by hand from content/claims/h5.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/ingestion-patterns";
import { ApiTime, ChooseDatabase, ChooseHanded, Failures, FileSizes, FollowUps, LogHeld, TenOClock } from "@/components/stages/ingestion-patterns/data";
import { MOMENTS } from "@/components/stages/ingestion-patterns/scenes";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "ingestion-patterns";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const body = () => document.body.textContent!;
const items = (name: string) => [...screen.getByRole("list", { name }).querySelectorAll("li")].map((li) => li.textContent);
const mdx = () => readFileSync(join(process.cwd(), "src/content/concepts/ingestion-patterns.mdx"), "utf-8");

describe("ingestion patterns", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("walks the six methods and shows what each copy holds at 10:00", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="h5" trace={trace}>
        <StepControls playerId="h5" />
        {stage}
      </PlayerProvider>,
    );
    const at = (name: string) => container.querySelector(`[data-${name}]`)!.textContent!;
    // Before the first step: only the 09:00 pickup has happened.
    expect([at("r7"), at("r8")]).toEqual(["4.00", "not copied yet"]);
    const seen: string[] = [];
    for (let i = 0; i < 6; i++) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      seen.push(`${at("method")} | ${at("r7")} | ${at("r8")} | ${at("saw")}`);
    }
    expect(seen).toEqual([
      "Full extract | gone | 2.50 | no",
      "Polling on updated_at | 4.00, wrongly kept | 2.50 | no",
      "Snowflake standard stream | gone | 2.50 | no",
      "PostgreSQL logical decoding | gone | 2.50 | yes",
      "Nightly file or API | gone | 2.50 | no",
      "Events | gone | 2.50 | yes",
    ]);
    expect(body()).toMatch(/simulated/);
    // An unpublished delete is the events trap.
    expect(at("note")).toContain("delete is never published, r7 stays at 3.00");
    expect(MOMENTS[1].title).toBe("Polling keeps a deleted ride");
  });

  it("lists the same ten o'clock for a reader who does not step", () => {
    render(<TenOClock />);
    expect(items("What each method knows at 10:00")).toEqual([
      "Full extract, copy replaced: r7 gone, r8 at 2.50. Never saw 3.00.",
      "Polling, hard delete: r7 still at 4.00, which is wrong. r8 at 2.50. Never saw 3.00.",
      "Snowflake standard stream: A delete of the 4.00 row and an insert of r8. Never saw 3.00.",
      "PostgreSQL logical decoding: r7 updated to 3.00 and then deleted, r8 inserted. Saw 3.00.",
      "File or API, full snapshot replaces the copy: r7 is not in it, r8 is. No 3.00.",
      "Events, all three delivered in order: r7 updated and deleted, r8 created. Saw 3.00.",
    ]);
    expect(body()).toMatch(/simulated/);
  });

  it("gives every method what it misses, repeats, restarts from and asks of the source, with the page that teaches it", () => {
    render(<><ChooseDatabase /><ChooseHanded /></>);
    const restart = (label: string) =>
      [...screen.getByRole("list", { name: label }).querySelectorAll("li")].map((li) => {
        const terms = [...li.querySelectorAll("dt")].map((dt) => dt.textContent!.trim());
        expect(terms).toEqual(["can miss:", "can repeat:", "restart at:", "source team:"]);
        // next/link drops the trailing slash outside the build.
        const slug = li.querySelector("a")!.getAttribute("href")!.split("/")[2];
        expect(pages.map((p) => p.slug), slug).toContain(slug);
        return [li.querySelector("a")!.textContent, slug, li.querySelectorAll("dd")[2].textContent];
      });
    expect(restart("Collecting from a database")).toEqual([
      ["Full extract", "full-and-incremental-loads", "none, or a staging cursor"],
      ["Polling", "full-and-incremental-loads", "the watermark"],
      ["CDC", "cdc-wal-debezium", "stream or log position"],
    ]);
    expect(restart("Data handed to you")).toEqual([
      ["Files", "readiness-markers-and-triggers", "record of files loaded"],
      ["APIs", "circuit-breaker", "cursor, page token or offset"],
      ["Events", "windowed-deduplication", "the offset"],
    ]);
  });

  it("lists five breakages with notice and repair, and five follow-ups", () => {
    const asked = () => [...document.querySelectorAll("[data-reveal] details")].map((d) => ({ question: d.querySelector("summary span")!.textContent!, answer: d.textContent! }));
    render(<Failures />);
    const failures = asked();
    expect(failures.map((f) => f.question)).toEqual([
      "Polling misses hard deletes",
      "CDC reader down, log grows",
      "Corrected file keeps its name",
      "Offset paging skips rows",
      "Consumer down past retention",
    ]);
    for (const f of failures) expect(f.answer, f.question!).toMatch(/You notice: .+Repair: .+/);
    expect(failures[0].answer).toContain("complete, consistent snapshot");
    expect(failures[1].answer).toContain("lost unless a log or archive you kept has them");
    cleanup();
    render(<FollowUps />);
    expect(asked()).toHaveLength(5);
    for (const f of asked()) expect(f.answer, f.question!).toMatch(/Strong: .+Weak: .+/);
  });

  it("computes the sizing from the stated assumptions", () => {
    // 2 MB/s x 3,600 = 7.2 GB an hour; x 60 hours = 432 GB.
    render(<LogHeld />);
    expect(body()).toMatch(/Estimated, assuming 2 MB of log a second/);
    expect(body()).toContain("7.2 GB an hour");
    expect(body()).toContain("432 GB over 60 hours");
    cleanup();
    // 10,000 MB / 60 = 167 MB a minute; ten times that is 1,667 MB.
    render(<FileSizes />);
    expect(body()).toMatch(/Estimated, assuming 10 GB of compressed files an hour/);
    expect(body()).toContain("about 167 MB");
    expect(body()).toContain("about 1.7 GB");
    cleanup();
    // 3,000,000 / 1,000 = 3,000 requests; / 5 = 600 s; x10 = 100 min; x100 = 1,000 min.
    render(<ApiTime />);
    expect(body()).toMatch(/Estimated, assuming 3,000,000 records/);
    expect(body()).toContain("3,000 requests");
    expect(body()).toContain("at least 10 minutes");
    expect(body()).toContain("100 minutes");
    expect(body()).toContain("16 hours 40 minutes");
  });

  it("states the settings and limits with their product, and no safety promise", () => {
    const text = mdx();
    for (const words of [
      "`max_slot_wal_keep_size` is -1",
      "`log.retention.hours` is 168",
      "last 14 days",
      "64 days",
      "`LOAD_UNCERTAIN_FILES`",
      "`FORCE`",
      "100 to 250 MB",
      "HTTP 429",
      "`Retry-After`",
      "101st to 103rd",
      "replica identity",
    ]) expect(text, words).toContain(words);
    expect(text).not.toMatch(/rerun.?safe|no data loss|never lose|guarantees no|safe to rerun/i);
    // "Exactly once" appears only as one of Kafka's three delivery kinds.
    expect(text.match(/exactly once/gi)).toHaveLength(1);
    expect(text).toMatch(/at most once[^.]*at least once[^.]*exactly once/);
    // TX-2 and PQ-9: nothing internal.
    expect(text).not.toMatch(/scripts\/|\.py\b|as you saw|the run above/i);
    // HI-4: seven h2 at most, Practice included.
    expect(text.match(/^## /gm)).toHaveLength(7);
  });

  it("keeps the conditions each repair and result depends on", () => {
    const text = mdx();
    for (const words of [
      // An older read must not finish last.
      "Run one load of a copy at a time",
      "an older run cannot undo a newer one",
      // Inputs of the 10:00 answers.
      "starting point already holds `r7` at 4.00",
      // A correction applies only if newer, together with its record.
      "apply it only if its version is newer",
      "the same path and filename",
      // Outbox consumer: one transaction, confirm after.
      "make the change in one transaction",
      // Recovery needs a source that can give the state.
      "A Kafka topic does not give you that snapshot",
      "With neither, report what cannot be rebuilt",
      "choose **Interactive**, then press **next**",
      "pg16-exported-snapshot-handoff",
      "pg16-slot-resend-after-crash",
    ]) expect(text, words).toContain(words);
    render(<FollowUps />);
    expect(body()).toContain("proves the state at one moment only");
  });

  it("draws the ride's story and a production board where every source has a reader", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    for (const words of ["09:00", "09:10", "09:20", "09:30", "10:00"]) expect(panel(), words).toContain(words);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    const { nodes, edges } = arch[SLUG];
    expect(nodes).toHaveLength(12);
    for (const node of nodes) expect(screen.getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    const out = (id: string) => edges.filter((e) => e.from === id).map((e) => e.to).sort();
    expect(out("db")).toEqual(["cdc", "jobs"]);
    expect(out("jobs")).toEqual(["kafka", "wh"]);
    expect(out("sensors")).toEqual(["kafka"]);
    expect(out("kafka")).toEqual(["loader"]);
    expect(out("partner")).toEqual(["pull"]);
    expect(out("files")).toEqual(["pipe"]);
    // Every reader writes the warehouse; the dashboard API reads it.
    expect(edges.filter((e) => e.to === "wh").map((e) => e.from).sort()).toEqual(["cdc", "jobs", "loader", "pipe", "pull"]);
    expect(out("wh")).toEqual(["dash"]);
  });
});

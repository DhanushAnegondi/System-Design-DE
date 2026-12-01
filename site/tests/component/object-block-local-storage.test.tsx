// H3 page parts: what the reader sees, against values worked out by hand from content/claims/h3.md.
// Docs only: nothing is run, so the numbers are arithmetic from assumed inputs and the frames are documented behaviour.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PhaseList } from "@/components/proto/readouts/phase-list";
import parts from "@/components/stages/object-block-local-storage";
import { Breaks, Reach, SizeRead, SizeRequests, Survives } from "@/components/stages/object-block-local-storage/data";
import { SIZES } from "@/components/stages/object-block-local-storage/rules";
import { DEEP_DIVE } from "@/components/page/sources-deep-dive";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider, useStep } from "@/player/provider";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "object-block-local-storage";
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

describe("object, block and local storage", () => {
  it("is registered as a docs concept that cites only listed cards, with at most 10 deep dive links", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect([entry.kind, entry.evidence]).toEqual(["concept", "docs"]);
    const used = [...page().matchAll(/<Cite id="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
    expect(used.length).toBeGreaterThan(30);
    for (const id of used) expect(entry.cards, id).toContain(id);
    expect(DEEP_DIVE[SLUG]).toHaveLength(10);
    for (const [card] of DEEP_DIVE[SLUG]) expect(entry.cards, card).toContain(card);
  });

  it("computes the sheet's numbers from the assumed inputs", () => {
    expect(SIZES).toEqual({
      readMiB: 512_000, // 500 GiB x 1,024
      baseSeconds: 4_096, // 512,000 / 125
      baseMinutes: 68, // 4,096 / 60 = 68.3
      fastSeconds: 256, // 512,000 / 2,000
      fastMinutes: 4, // 256 / 60 = 4.3
      events: 6_000,
      batchedPuts: 6, // 6,000 / 1,000
      fillMs: 167, // 1,000 events at 6,000 a second
    });
    render(
      <>
        <SizeRead />
        <SizeRequests />
      </>,
    );
    expect(rows("Reading 500 GiB once from one Amazon EBS gp3 volume, estimated").map((x) => x[1])).toEqual(["about 4,096 s (68 minutes)", "about 256 s (4 minutes)"]);
    expect(rows("Writing 6,000 ride events a second to Amazon S3, estimated").map((x) => x[1])).toEqual(["6,000", "6"]);
  });

  it("marks each of the three stores kept, gone or depending on a setting, after reboot, stop and terminate", () => {
    const made = parts();
    const { container } = render(
      <PlayerProvider id="t" trace={made.trace}>
        {made.stage}
        <PhaseList />
        <Said />
      </PlayerProvider>,
    );
    const state = () => [...container.querySelectorAll("[data-store]")].map((s) => s.querySelector("[data-state]")!.textContent);
    const why = (i: number) => container.querySelectorAll("[data-store]")[i].querySelector("[data-why]")!.textContent!;
    expect(made.trace.phases.map((p) => p.label)).toEqual(["Reboot", "Stop", "Terminate"]);
    expect(made.trace.steps.map((s) => s.phase)).toEqual(made.trace.phases.map((p) => p.id));
    for (const step of made.trace.steps) expect(step.caption.length, step.id).toBeLessThanOrEqual(120);
    expect([...container.querySelectorAll("[data-store]")].map((s) => s.getAttribute("data-store"))).toEqual(["Amazon S3", "Amazon EBS volume", "EC2 instance store"]);
    expect(state()).toEqual(["pick an event", "pick an event", "pick an event"]);

    const choose = (name: string) => fireEvent.click(within(screen.getByRole("list", { name: "Phases" })).getByRole("button", { name }));
    // Out of order: a choice must not depend on stepping to it.
    choose("Terminate");
    expect(state()).toEqual(["kept", "depends on a setting", "gone"]);
    expect(why(1)).toContain("DeleteOnTermination");
    expect(why(1)).toContain("command-line");
    choose("Reboot");
    expect(state()).toEqual(["kept", "kept", "kept"]);
    expect(why(2)).toContain("persists");
    choose("Stop");
    expect(state()).toEqual(["kept", "kept", "gone"]);
    expect(why(2)).toContain("hibernate");
    expect(container.textContent).not.toMatch(/Availability Zone/);
  });

  it("says what to try above the view switch and draws the three places first", () => {
    const made = parts();
    render(<>{made.lede}</>);
    expect(document.body.textContent).toContain("Try it: choose Interactive, then press Stop");
    cleanup();
    render(<>{made.boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Three places", "In production"]);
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
    expect(topic.nodes).toHaveLength(10);
    expect(topic.edges).toHaveLength(11);
    expect(into("api")).toEqual(["app"]);
    expect(into("rides")).toEqual(["api"]);
    expect(into("topic")).toEqual(["api"]);
    expect(into("landing")).toEqual(["topic"]);
    expect(into("bucket")).toEqual(["backup", "landing", "spark"]);
    expect(into("spark")).toEqual(["bucket"]);
    expect(into("scratch")).toEqual(["spark"]);
    expect(into("backup")).toEqual(["rides"]);
    expect(into("report")).toEqual(["bucket"]);
    const icon = (id: string) => topic.nodes.find((n) => n.id === id)!.icon;
    expect(["rides", "bucket", "spark"].map(icon)).toEqual(["postgres", "s3", "spark"]);
    expect(topic.scale).toContain("one managed database and one bucket");
  });

  it("marks the EBS volume with the AWS product mark and names Amazon EBS on the database node", () => {
    const made = parts();
    const stage = render(
      <PlayerProvider id="t" trace={made.trace}>
        {made.stage}
      </PlayerProvider>,
    ).container;
    const mark = (name: string) => stage.querySelector(`[data-store="${name}"] [data-icon]`)!.getAttribute("data-icon");
    expect([mark("Amazon EBS volume"), mark("EC2 instance store")]).toEqual(["ebs", "store"]);
    cleanup();
    const board = render(<>{made.boards}</>).container;
    // The board draws a wide and a phone layout; each carries the mark.
    expect(board.querySelectorAll('[data-icon="ebs"]').length).toBeGreaterThan(0);
    expect(arch[SLUG].nodes.find((n) => n.id === "rides")!.name).toBe("PostgreSQL on Amazon EBS");
  });

  it("shows the choice and the four breaks in tables of at most five rows", () => {
    render(
      <>
        <Reach />
        <Survives />
        <Breaks />
      </>,
    );
    expect(rows("Who reaches each store, and what we put there")).toHaveLength(2);
    const survives = rows("What each store survives");
    expect(survives.map((x) => x[0])).toEqual(["Stop", "Terminate", "Plan for losing the AZ", "Bad overwrite or delete"]);
    expect(survives[0].slice(1)).toEqual(["stays", "stays", "gone"]);
    expect(survives[1].slice(1)).toEqual(["stays", "depends on DeleteOnTermination", "gone"]);
    expect(survives[2][1]).toContain("designed");
    const broken = rows("What breaks, how you notice and how you repair it");
    expect(broken.map((x) => x[0])).toEqual(["Server stopped", "Volume deleted", "Two writers, one key", "Plain database snapshot"]);
    for (const row of broken) expect(row.every((cell) => cell.length > 3), row[0]).toBe(true);
  });

  it("states each rule with its product and condition", () => {
    const text = plain();
    for (const said of [
      "switches off", "bucket", "key", "same Availability Zone", "local hard drive", "physically", "reboot", "hibernat", "DeleteOnTermination", "deleted by default", "cannot move", "database", "scratch",
      "spark.local.dir", "/tmp", "replicates volume data across multiple servers in an Availability Zone", "across all the Availability Zones", "a multi-AZ volume adds a synchronous copy", "does not back up", "incremental", "three Availability Zones", "One Zone-IA", "99.999999999%", "99.99% availability", "99.999% durability", "99.8% to 99.9%",
      "atomic", "strong read-after-write", "across keys", "copying", "latest timestamp", "If-None-Match", "412", "delete marker", "409", "Different bytes", "version ID", "5 GB", "50 TB",
      "3,500", "11,000", "partitioned prefix", "503 Slow Down", "3,000 IOPS", "125 MiB/s", "80,000 IOPS", "2,000 MiB/s", "160 GiB", "8,000", "16 GiB",
      "io1 or io2", "XFS and EXT4", "not a shared folder", "written to the volume", "cached by applications", "write-ahead log", "simultaneous", "restore",
      "manifest", "If-Match", "ETag", "Checks you can run",
    ]) expect(text, said).toContain(said);
    // plain() strips the star, so the header is checked as written.
    expect(page()).toContain("`If-None-Match: *`");
    expect(page()).not.toContain("```");
    expect(page()).not.toMatch(/\bquiet|\breal\b|—|not a run|not captured|we did not run/i);
  });

  it("gives self-contained practice with the sheet's answers and five follow-ups", () => {
    const text = plain();
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
    expect(page().match(/<Reveal question="Follow-up:/g)).toHaveLength(5);
    for (const said of ["15 minutes", "After the reboot", "After the stop", "02:00", "09:00", "seven hours", "latest timestamp", "412", "Same bytes", "Different bytes", "Key gone", "2,000", "3,500", "batch"]) expect(text, said).toContain(said);
  });
});

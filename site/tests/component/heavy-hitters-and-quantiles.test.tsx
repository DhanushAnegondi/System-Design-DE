import { readFileSync } from "node:fs";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DEEP_DIVE } from "@/components/page/sources-deep-dive";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/heavy-hitters-and-quantiles";
import { STEPS } from "@/components/stages/heavy-hitters-and-quantiles/scenes";
import { Boundary, DigestErrors, DuckDB, DuckSQL, ExactOrSketch, FrequencyError, Lists, PythonCode, Sizing, Summaries, Tail } from "@/components/stages/heavy-hitters-and-quantiles/data";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import curriculum from "@/generated/curriculum.json";
import { stripSqlComments } from "@/lib/sql";
import { PlayerProvider } from "@/player/provider";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

vi.mock("server-only", () => ({}));

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const slug = "heavy-hitters-and-quantiles";
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf-8");
const page = () => read(`../../src/content/concepts/${slug}.mdx`);

it("registers the topic, cards and reciprocal HyperLogLog link", () => {
  const entry = pages.find((item) => item.slug === slug)!;
  expect(entry.kind).toBe("concept");
  expect(curriculum.topics.find((item) => item.slug === slug)).toMatchObject({
    id: "P33", track: "patterns", group: "Value", status: "draft",
  });
  const cited = [...page().matchAll(/<Cite id="([^"]+)"/g)].flatMap((match) => match[1].split(" "));
  expect(entry.cards.slice(0, cited.length)).toEqual(cited);
  expect(cited).toHaveLength(11);
  expect(DEEP_DIVE[slug]).toHaveLength(9);
  expect(entry.related).toContain("hyperloglog-distinct-counts");
  expect(read("../../src/content/concepts/hyperloglog-distinct-counts.mdx")).toContain(`/concepts/${slug}/`);
  expect(page().match(/<Reveal question=/g)).toHaveLength(5);
});

it("walks through the grid, skewed ranking and digest merge", () => {
  const { trace, stage } = parts();
  const { container } = render(
    <PlayerProvider id="p33" trace={trace}>
      <StepControls playerId="p33" />
      {stage}
    </PlayerProvider>,
  );
  const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
  const shown = (selector: string) => [...container.querySelectorAll(selector)].map((e) => e.textContent);
  expect(shown("[data-cell]")).toEqual(Array(32).fill("0"));
  next();
  expect([...container.querySelectorAll("[data-cell]")].flatMap((e, i) => e.textContent === "1" ? [i] : [])).toEqual([3, 13, 23, 27]);
  next();
  expect(shown("[data-cell][data-active=true]")).toEqual(["2", "2", "3", "3"]);
  next();
  expect(shown("[data-rain]")).toEqual(["min(5, 8, 7, 10) = 5 · exact 4"]);
  next();
  expect(shown("[data-exact]")).toEqual(["#sun · 4", "#rain · 4", "#park · 4"]);
  expect(shown("[data-heap]")).toEqual(["#rain · 5", "#park · 5", "#sun · 4"]);
  expect(STEPS[3].text).toBe("#sun, #rain, #park each appeared 4 times, and the heap holds all three. Collisions read #rain and #park as 5, which breaks a real tie.");
  next();
  expect(shown("[data-centroid]")).toHaveLength(10);
  next();
  expect(shown("[data-centroid]").slice(10)).toEqual(["68.16", "88.24", "134.08", "377.77", "675.50", "721.91"]);
  next();
  expect([...container.querySelectorAll("[data-latency]")].map((e) => e.getAttribute("data-latency")))
    .toEqual(["635.68", "628.88", "436.205"]);
  expect(trace.steps.map(({ phase }) => phase)).toEqual(["count", "count", "count", "rank", "latency", "latency", "latency"]);
});

function rows(caption: string) {
  const table = screen.getByRole("table", { name: caption });
  return [...table.querySelectorAll("tbody tr")].map((tr) =>
    [...tr.querySelectorAll("td")].map((td) => td.textContent?.trim()));
}

it("shows the measured rank misses, p99s, engine result and payload sizes", () => {
  const { container } = render(<><Boundary /><DigestErrors /><Tail /><Sizing /><DuckDB /><FrequencyError /><Lists /><ExactOrSketch /><Summaries /></>);
  const text = container.textContent;
  expect(text).toContain("Scored by this grid, 20 of the true top 20 come out in the top 20.");
  expect(text).toContain("the union holds 21 candidates and only 19 of the true top 20. #tag0022 is inside partition A's exact top 20, yet A's 20-slot heap let collision-inflated keys take its place, so it never reaches the merge. With 40 names per partition it holds 44 candidates and all 20.");
  expect(text).toContain("need 32,224 bytes of 8-byte IDs and counts, about 3 count-min tables");
  expect(text).toContain("would be 48 MB per group");
  expect(text).toContain("takes 24 MB at 8 bytes a sample");
  expect(text).toContain("from 30,000 to 3,000 events widens the grid to 2,719 columns and 108,760 bytes");
  expect(rows("Mergeable quantile summaries").map((row) => row[0])).toEqual(["Fixed buckets", "t-digest", "KLL", "DDSketch"]);
  expect(rows("At the top-20 boundary")).toEqual([
    ["#tag0019", "460", "552", "19 → out"],
    ["#tag0022", "453", "598", "20 → out"],
    ["#tag0021", "420", "791", "22 → 19"],
  ]);
  expect(rows("Merged digests, signed errors")).toEqual([
    ["50 / 40", "81.97", "+0.13", "+0.1547"],
    ["99 / 40", "635.68", "−116.47", "−0.4413"],
    ["50 / 160", "81.97", "+0.02", "+0.0253"],
    ["99 / 160", "635.68", "−6.80", "−0.1147"],
    ["99.9 / 160", "699.12", "+1.03", "+0.0053"],
  ]);
  expect(rows("Global p99 from two partitions").map((row) => row[1])).toEqual(["635.68", "628.88", "436.205", "290.354", "522.48"]);
  expect(rows("Payload per group and minute").map((row) => row[1])).toEqual(["10,880", "348,160", "2,048", "1,536", "56"]);
  expect(screen.getByText("DuckDB 2.0.1 returns 20 of 20 exact top keys and an approximate p99 of 635.31 ms.")).toBeTruthy();
});

it("prints the Python and both DuckDB queries from their source files", () => {
  const { container } = render(<><PythonCode /><DuckSQL /></>);
  const code = [...container.querySelectorAll("pre code")].map((node) =>
    [...node.querySelectorAll(":scope > span")].map((span) => span.textContent).join("\n"));
  const python = read("../../../src/sdde/stream_summaries.py").split("# code: start\n")[1].split("# code: end")[0].trimEnd();
  const sql = read("../../../sql/patterns/p33/cards.sql").split(/^-- step: \w+\n/m).slice(1);
  expect(code).toEqual([python, ...sql.map((statement) => stripSqlComments(statement.trim()))]);
});

it("connects the production flow from partitions to the metrics API", () => {
  const topic = arch[slug];
  expect(archFaults(topic)).toEqual([]);
  expect(iconFaults(topic)).toEqual([]);
  expect(topic.edges.map(({ from, to }) => [from, to])).toEqual([
    ["events", "workers"], ["workers", "merge"], ["merge", "metrics"],
  ]);
  render(<>{parts().boards}</>);
  expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Local p99s", "Merge summaries", "In production"]);
});

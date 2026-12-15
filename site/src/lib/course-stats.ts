// The home page's stat line, counted from the built pages at build time, so it never goes stale.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pages } from "@/content/registry";
import curriculum from "@/generated/curriculum.json";

const CONTENT = join(process.cwd(), "src/content");
// C3 is the step controls: a page that lists it has a step-by-step walkthrough of a running system.
const WALKTHROUGH = "C3";

/** Practice questions: the Reveal prompts inside a page's practice section. */
export function practiceQuestions(mdx: string) {
  return [...mdx.matchAll(/<section data-section="practice">([\s\S]*?)<\/section>/g)].reduce(
    (sum, [, section]) => sum + (section.match(/<Reveal\b/g)?.length ?? 0),
    0,
  );
}

export function courseStats() {
  const practice = ["concepts", "questions"]
    .flatMap((dir) => readdirSync(join(CONTENT, dir)).filter((f) => f.endsWith(".mdx")).map((f) => join(CONTENT, dir, f)))
    .reduce((sum, file) => sum + practiceQuestions(readFileSync(file, "utf8")), 0);
  return {
    topics: pages.length,
    walkthroughs: pages.filter((p) => p.components.includes(WALKTHROUGH)).length,
    practice,
  };
}

/** Built topics per curriculum track. */
export function trackCounts(): Record<string, number> {
  const built = new Set(pages.map((p) => p.slug));
  const counts: Record<string, number> = {};
  for (const t of curriculum.topics) if (built.has(t.slug)) counts[t.track] = (counts[t.track] ?? 0) + 1;
  return counts;
}

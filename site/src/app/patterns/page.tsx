import type { Metadata } from "next";
import { TopicIcon } from "@/components/icons/topic-icon";
import { TopicList, type TopicSection } from "@/components/preview/topic-list";
import { pages } from "@/content/registry";
import curriculum from "@/generated/curriculum.json";
import { pagePath } from "@/lib/register";

export const metadata: Metadata = { title: "Design patterns" };

// Existing topics that already teach a pattern (docs/plan/14 section 3): listed under a family, never rewritten.
const TAUGHT: Record<string, string> = {
  "cdc-wal-debezium": "Ingestion",
  "errors-and-replay": "Errors",
  "spark-structured-streaming": "Errors",
  "flink-state-checkpoints": "Errors",
  "pipeline-tests-write-audit-publish": "Quality",
  "data-contracts": "Quality",
  "pipeline-observability-lineage": "Observability",
  "small-files-and-compaction": "Storage",
  "medallion-lakehouse": "Storage",
  "star-snowflake-obt-vault": "Storage",
};

// Neighbouring families under one heading; a family with none keeps its own (DL-25).
const GROUPS: Record<string, string> = {
  Errors: "When things go wrong",
  Idempotency: "When things go wrong",
  Value: "Processing and jobs",
  Flow: "Processing and jobs",
  Security: "Storing and protecting",
  Storage: "Storing and protecting",
  Quality: "Checking and watching",
  Observability: "Checking and watching",
};

const plain = (text: string) => text.replaceAll("`", "");
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const topics: { track: string; slug: string; title: string; promise: string; group?: string }[] = curriculum.topics;
const families = [...new Set(topics.flatMap((t) => (t.track === "patterns" && t.group ? [t.group] : [])))];

const sections: TopicSection[] = families.map((family) => {
  const mine = topics.filter((t) => (t.track === "patterns" ? t.group : TAUGHT[t.slug]) === family);
  return {
    id: family.toLowerCase(),
    title: family,
    group: GROUPS[family],
    built: mine.flatMap((topic) => {
      const page = pages.find((p) => p.slug === topic.slug);
      if (!page) return [];
      return [{ slug: page.slug, title: plain(page.title), summary: plain(page.summary), href: pagePath(page), tool: page.tool, icon: <TopicIcon slug={page.slug} size={20} /> }];
    }),
    planned: mine
      .filter((topic) => !pages.some((p) => p.slug === topic.slug))
      .map((topic) => ({ slug: topic.slug, title: plain(topic.title), summary: `${capital(plain(topic.promise))}.`, icon: <TopicIcon slug={topic.slug} size={20} /> })),
  };
});

export default function Patterns() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="text-h1 text-balance">Design patterns</h1>
      <p className="mt-2 text-body text-muted-foreground">
        Find a pattern by the problem it solves. Patterns with a link already have a page: point at or tap one to preview it.
      </p>
      <TopicList sections={sections} />
    </main>
  );
}

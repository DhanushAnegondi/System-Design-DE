// The concept and question templates (10 section 3). A topic supplies its own parts from
// components/stages/<slug>/index.tsx, its text from content/<kind>s/<slug>.mdx and its route from
// app/<concepts|questions>/<slug>/page.tsx. One file per route, so a page ships only its own topic's client code.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { MDXComponents } from "mdx/types";
import type { Metadata } from "next";
import type { ComponentType, ReactNode } from "react";
import { citeFor } from "@/components/page/cite";
import { TopicCrumbs } from "@/components/page/crumbs";
import { Contents, INCIDENT_NAMES, SECTION_NAMES } from "@/components/page/contents";
import { HowMade, type Derived } from "@/components/page/how-made";
import { Lesson, type Walk } from "@/components/page/lesson";
import { DeepDive } from "@/components/page/sources-list";
import { TrackNav } from "@/components/page/track-nav";
import curriculum from "@/generated/curriculum.json";
import { pages, type PageEntry } from "@/content/registry";
import type { Trace } from "@/player/types";

// W13: only these pages, built before batch 13, have "How this was made". The build runs in site/.
const MADE = new Set(readFileSync(join(process.cwd(), "..", "content/made-pages.txt"), "utf8").split(/\s+/));

export type TopicParts = {
  /** The trace "How this was made" describes; a concept page also steps it. */
  trace: Trace;
  /** The script behind numbers the capture itself does not hold. */
  derived?: Derived;
  /** What the topic's MDX names, besides Cite. */
  components?: MDXComponents;
  /** Concept: the sentence under the title. */
  lede?: ReactNode;
  /** Concept, required: the walkthrough's name and its empty state. */
  walk?: Walk;
  /** Concept: the object the player steps. */
  stage?: ReactNode;
  /** Concept: the static boards, shown first, with the stage as the second view. */
  boards?: ReactNode;
  /** Question template: what stands between the title and the chips. */
  top?: ReactNode;
  /** Question template: after "How this was made". */
  note?: ReactNode;
};

/** What the template takes: a question page not listed above needs no trace. */
export type PageParts = Omit<TopicParts, "trace"> & { trace?: Trace };

type Props = { entry: PageEntry; Text: ComponentType<{ components?: MDXComponents }>; parts: PageParts };

export function TopicPage({ entry, Text, parts }: Props) {
  const { trace, derived, components, lede, walk, stage, boards, top, note } = parts;
  // Checked against this page's own list; the global <Cite> takes the first page that lists the card.
  const text = <Text components={{ ...components, Cite: citeFor(entry) }} />;
  // SP-2: previous and next close the lesson (Practice); how it was made and the sources are furniture after it.
  const next = <TrackNav slug={entry.slug} />;
  // data-section ids are what scripts/check_site.py asserts (10 section 3).
  let made = null;
  if (MADE.has(entry.slug)) {
    if (!trace) throw new Error(`${entry.slug}: "How this was made" needs a trace`);
    made = (
      <section data-section="made">
        <HowMade trace={trace} evidence={entry.evidence} derived={derived} />
      </section>
    );
  }
  const sources = (
    <section data-section="sources">
      <DeepDive slug={entry.slug} />
    </section>
  );
  // SP-1: one meta line in the title block, with the time box on a question (PA-1).
  // A troubleshooting page also states its time box (PA-1), when its entry has one.
  const meta =
    entry.kind === "question"
      ? `Type: ${entry.prompt_type}. Pattern: ${entry.pattern}. Format: ${entry.format}, ${entry.minutes} minutes.`
      : entry.kind === "troubleshooting" && entry.minutes
        ? `Type: ${entry.kind}. Format: Incident walk-through, ${entry.minutes} minutes.`
        : `Type: ${entry.kind}.`;

  if (entry.kind === "concept") {
    if (!walk || !trace) throw new Error(`${entry.slug}: a concept page needs walk and a trace`);
    return (
      <main data-tool={entry.tool} className="min-w-0">
        <Lesson trace={trace} walk={walk} stage={stage} boards={boards}>
          <header data-section="head" className="flex flex-col gap-1">
            <TopicCrumbs slug={entry.slug} title={entry.title} />
            <h1 className="text-h1 text-balance">{entry.title}</h1>
            <p className="text-body">{lede}</p>
            <p className="text-body text-muted-foreground">{meta}</p>
          </header>
        </Lesson>

        <article className="mx-auto w-full max-w-2xl px-4 pb-16 wrap-anywhere sm:px-6 [&_code]:text-[0.9em] [&_h2]:mt-12 [&_h2]:text-h2 [&_section>h3]:mt-8 [&_section>h3]:text-name [&_p]:mt-4 [&_p_a]:underline [&_p_a]:underline-offset-4 [&_li_a]:underline [&_li_a]:underline-offset-4 [&_ul]:mt-4 [&_ul]:list-disc [&_ul]:pl-6">
          <Contents />
          {text}
          {next}
          {made}
          {sources}
        </article>
      </main>
    );
  }

  return (
    <main data-tool={entry.tool} className="min-w-0">
      <article className="px-4 py-4 pb-16 max-sm:pt-2 wrap-anywhere sm:px-6 [&>:not([data-wide])]:mx-auto [&>:not([data-wide])]:max-w-2xl [&_code]:text-[0.9em] [&_h2]:text-h2 [&>h2]:mt-12 [&>section>h2]:mt-12 [&>p]:mt-4 [&>section>p]:mt-4 [&>ul]:mt-4 [&>ul]:list-disc [&>ul]:pl-6 [&>section>ul]:mt-4 [&>section>ul]:list-disc [&>section>ul]:pl-6 [&_details_ul]:list-disc [&_details_ul]:pl-6">
        {/* mb-2: the same 8 px crumb gap the concept header gets from its gap-1 plus the crumb's mb-1. */}
        <header data-section="prompt" className="[&>nav]:mb-2">
          <TopicCrumbs slug={entry.slug} title={entry.title} />
          <h1 className="text-h1 text-balance">{entry.title}</h1>
          <p className="mt-2 text-body text-muted-foreground">{meta}</p>
        </header>
        {top}

        <Contents names={entry.kind === "troubleshooting" ? INCIDENT_NAMES : SECTION_NAMES} />

        {text}
        {next}

        {made}
        {note}
        {sources}
      </article>
    </main>
  );
}

/** The metadata and default export of one topic's page file. */
export function topicRoute(slug: string, Text: Props["Text"], parts: (entry: PageEntry) => PageParts) {
  const entry = pages.find((p) => p.slug === slug);
  if (!entry) throw new Error(`no registry entry ${slug}`);
  // The tab names the topic as the menu does: a question's h1 is its whole prompt, too long for a tab or a search result.
  const name = curriculum.topics.find((t) => t.slug === slug)?.title.replaceAll("`", "") ?? entry.title;
  const metadata: Metadata = { title: name, description: entry.summary };
  const Page = () => <TopicPage entry={entry} Text={Text} parts={parts(entry)} />;
  return { metadata, Page };
}

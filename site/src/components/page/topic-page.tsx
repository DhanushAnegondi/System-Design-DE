// The concept and question templates (10 section 3). A topic supplies its own parts from
// components/stages/<slug>/index.tsx, its text from content/<kind>s/<slug>.mdx and its route from
// app/<concepts|questions>/<slug>/page.tsx. One file per route, so a page ships only its own topic's client code.
import type { MDXComponents } from "mdx/types";
import type { Metadata } from "next";
import type { ComponentType, ReactNode } from "react";
import { citeFor } from "@/components/page/cite";
import { TopicCrumbs } from "@/components/page/crumbs";
import { Contents, INCIDENT_NAMES, SECTION_NAMES } from "@/components/page/contents";
import { Lesson, type Walk } from "@/components/page/lesson";
import { DeepDive } from "@/components/page/sources-list";
import { TrackNav } from "@/components/page/track-nav";
import curriculum from "@/generated/curriculum.json";
import { pages, type PageEntry } from "@/content/registry";
import { pack } from "@/lib/pack";
import { forClient } from "@/lib/trace/client";
import type { Trace } from "@/player/types";

export type TopicParts = {
  /** The trace a concept page steps. */
  trace: Trace;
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
};

/** What the template takes: a question page not listed above needs no trace. */
export type PageParts = Omit<TopicParts, "trace"> & { trace?: Trace };

/** `name` is the curriculum title: the h1 of a question page, whose entry title is the prompt. */
type Props = { entry: PageEntry; name: string; Text: ComponentType<{ components?: MDXComponents }>; parts: PageParts };

export function TopicPage({ entry, name, Text, parts }: Props) {
  const { trace, components, lede, walk, stage, boards, top } = parts;
  // Checked against this page's own list; the global <Cite> takes the first page that lists the card.
  const text = <Text components={{ ...components, Cite: citeFor(entry) }} />;
  // SP-2: previous and next close the lesson (Practice); the sources are furniture after it.
  const next = <TrackNav slug={entry.slug} />;
  const sources = (
    <section data-section="sources">
      <DeepDive slug={entry.slug} />
    </section>
  );
  // data-enter: the page's one entrance at first paint, the header's children then the block under it (globals.css).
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
        <Lesson trace={pack(forClient(trace))} walk={walk} stage={stage} boards={boards}>
          <header data-section="head" data-enter className="flex flex-col gap-1">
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
          {sources}
        </article>
      </main>
    );
  }

  return (
    <main data-tool={entry.tool} className="min-w-0">
      <article className="px-4 py-4 pb-16 max-sm:pt-2 wrap-anywhere sm:px-6 [&>:not([data-wide])]:mx-auto [&>:not([data-wide])]:max-w-2xl [&_code]:text-[0.9em] [&_h2]:text-h2 [&>h2]:mt-12 [&>section>h2]:mt-12 [&>p]:mt-4 [&>section>p]:mt-4 [&>ul]:mt-4 [&>ul]:list-disc [&>ul]:pl-6 [&>section>ul]:mt-4 [&>section>ul]:list-disc [&>section>ul]:pl-6 [&_details_ul]:list-disc [&_details_ul]:pl-6">
        {/* mb-2: the same 8 px crumb gap the concept header gets from its gap-1 plus the crumb's mb-1. */}
        {/* A page with a wide block (`top`) lines the title block up with that block's left edge, like its toggle and Try it line. */}
        <header data-section="prompt" data-enter className={`[&>nav]:mb-2${top ? " mx-0!" : ""}`}>
          <TopicCrumbs slug={entry.slug} title={entry.title} />
          <h1 className="text-h1 text-balance">{name}</h1>
          <p className="mt-2 text-body">{entry.title}</p>
          <p className="mt-2 text-body text-muted-foreground">{meta}</p>
        </header>
        {top}

        <Contents names={entry.kind === "troubleshooting" ? INCIDENT_NAMES : SECTION_NAMES} />

        {text}
        {next}
        {sources}
      </article>
    </main>
  );
}

/** The metadata and default export of one topic's page file. */
export function topicRoute(slug: string, Text: Props["Text"], parts: (entry: PageEntry) => PageParts) {
  const entry = pages.find((p) => p.slug === slug);
  if (!entry) throw new Error(`no registry entry ${slug}`);
  // The tab and a question's h1 name the topic as the menu does; the prompt is the lead paragraph under it.
  const name = curriculum.topics.find((t) => t.slug === slug)?.title.replaceAll("`", "") ?? entry.title;
  const metadata: Metadata = { title: name, description: entry.summary };
  const Page = () => <TopicPage entry={entry} name={name} Text={Text} parts={parts(entry)} />;
  return { metadata, Page };
}

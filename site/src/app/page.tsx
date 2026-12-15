import type { CSSProperties } from "react";
import Link from "next/link";
import { CourseMap } from "@/components/home/course-map";
import { CourseStats } from "@/components/home/course-stats";
import { StartButton } from "@/components/nav/start-button";
import { TopicIcon } from "@/components/icons/topic-icon";
import { TopicList, type TopicSection } from "@/components/preview/topic-list";
import { pages } from "@/content/registry";
import curriculum from "@/generated/curriculum.json";
import { buttonVariants } from "@/components/ui/button";
import { courseStats, trackCounts } from "@/lib/course-stats";
import { mapAssemble, mapLanding } from "@/lib/motion";
import { pagePath } from "@/lib/register";

// One list by curriculum track (content/curriculum.yaml): built topics with a preview, planned ones quiet.
const plain = (title: string) => title.replaceAll("`", "");

// What the reader is doing in each stretch of the list (DL-25).
const GROUPS: Record<string, string> = {
  storage: "Store, load and model",
  ingestion: "Store, load and model",
  modeling: "Store, load and model",
  streaming: "Run it for real",
  quality: "Run it for real",
  platform: "Run it for real",
  method: "Practise for the interview",
  questions: "Practise for the interview",
};

const sections: TopicSection[] = curriculum.sections.map((section) => {
  const topics = curriculum.topics.filter((topic) => topic.track === section.id);
  return {
    id: section.id,
    title: section.title,
    group: GROUPS[section.id],
    promise: section.promise,
    built: topics.flatMap((topic) => {
      const page = pages.find((p) => p.slug === topic.slug);
      if (!page) return [];
      return [{ slug: page.slug, title: plain(topic.title), summary: plain(page.summary), href: pagePath(page), tool: page.tool, icon: <TopicIcon slug={page.slug} size={20} /> }];
    }),
    planned: topics.filter((topic) => !pages.some((p) => p.slug === topic.slug)).map((topic) => ({ slug: topic.slug, title: plain(topic.title) })),
  };
});

// built titles are the curriculum titles (the menu and crumb name), never a question's whole prompt.
const order = sections.flatMap((s) => s.built.map((t) => ({ href: t.href, title: t.title })));

const interview = pages.find((p) => p.slug === "interview-method");
const stats = courseStats();
const counts = trackCounts();

// The first screen (DS 7.1, amended 2026-12-14): the promise and the two paths on the left, the course map on the right.
// At 390 the map is a strip under the promise, with the paths still on the first screen.
export default function Home() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <section
        aria-labelledby="home-title"
        className="grid items-center gap-x-8 lg:grid-cols-[minmax(15rem,1fr)_minmax(27.5rem,1.35fr)]"
        style={{ "--map-packet-at": `${mapAssemble.packetAt}ms`, "--map-land-at": `${mapLanding}ms` } as CSSProperties}
      >
        <div className="flex min-w-0 flex-col">
          <h1 id="home-title" className="text-h1 text-balance">System design for data engineers</h1>
          <p className="mt-2 text-body text-muted-foreground">
            Watch data systems run step by step, from the source to the table a dashboard reads, then answer design questions at stated scale.
          </p>
          <CourseMap variant="strip" counts={counts} className="mt-4 max-w-xl lg:hidden" />
          <div className="mt-4 flex flex-wrap gap-2 lg:mt-6">
            <StartButton pages={order} />
            {interview && (
              <Link prefetch={false} href={pagePath(interview)} className={buttonVariants({ variant: "outline", size: "lg", className: "border-mid!" })}>
                Prepare for an interview
              </Link>
            )}
          </div>
          <CourseStats
            stats={[
              { label: "topics", value: stats.topics },
              { label: "walkthroughs", value: stats.walkthroughs },
              { label: "practice questions", value: stats.practice },
            ]}
          />
        </div>
        <CourseMap variant="wide" counts={counts} className="hidden lg:block" />
      </section>
      <TopicList sections={sections} />
    </main>
  );
}

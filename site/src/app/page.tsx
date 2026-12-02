import { StartButton } from "@/components/nav/start-button";
import { TopicIcon } from "@/components/icons/topic-icon";
import { TopicList, type TopicSection } from "@/components/preview/topic-list";
import { pages } from "@/content/registry";
import curriculum from "@/generated/curriculum.json";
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

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="text-h1 text-balance">System design for data engineers</h1>
      <p className="mt-2 text-body text-muted-foreground">
        Step through how data systems behave and answer design questions at stated scale: {pages.length} topics, each with a stepper.
      </p>
      <StartButton pages={order} />
      <TopicList sections={sections} />
    </main>
  );
}

// Server component: reduces the curriculum and the page registry to what the menu draws.
import type { Section } from "@/components/nav/branched-menu";
import { SiteMenu } from "@/components/page/site-menu";
import { pages } from "@/content/registry";
import curriculum from "@/generated/curriculum.json";
import { pagePath } from "@/lib/register";

const built = new Map(pages.map((page) => [page.slug, pagePath(page)]));
const topics: { track: string; slug: string; title: string; group?: string }[] = curriculum.topics;
const sections: Section[] = curriculum.sections.map(({ id, title }) => ({
  id,
  title,
  topics: topics
    .filter((topic) => topic.track === id)
    .map(({ slug, title, group }) => ({ slug, title: title.replaceAll("`", ""), group, href: built.get(slug) })),
}));

// Built pages in curriculum order: the header's progress and "next up".
const readable = sections.flatMap((s) => s.topics.flatMap((t) => (t.href ? [{ href: t.href, title: t.title }] : [])));

export function SiteBar() {
  return <SiteMenu sections={sections} pages={readable} />;
}

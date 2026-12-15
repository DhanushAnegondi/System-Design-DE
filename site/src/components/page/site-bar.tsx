// Server component: reduces the curriculum and the page registry to what the menu draws.
import { topicIconRef } from "@/components/icons/topic-icon";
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
    .map(({ slug, title, group }) => {
      // A line glyph is named by its topic, so only a product mark needs saying.
      const icon = topicIconRef(slug);
      // Absent keys, not undefined ones: the page's data writes "$undefined" for each of those.
      return { slug, title: title.replaceAll("`", ""), ...(group && { group }), href: built.get(slug), ...(icon !== slug && { icon }) };
    }),
}));

export function SiteBar() {
  return <SiteMenu sections={sections} />;
}

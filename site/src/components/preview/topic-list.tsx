// The home page's topic list: the types and the build-time check. Server side, so the preview data it
// checks stays out of the page's first JavaScript; the list itself is topic-list-view.tsx.
import type { ReactNode } from "react";
import { arch } from "@/content/arch";
import { TopicListView } from "./topic-list-view";

export type BuiltTopic = { slug: string; title: string; summary: string; href: string; tool: string; icon: ReactNode };
export type PlannedTopic = { slug: string; title: string; summary?: string; icon?: ReactNode };
// `group`: a heading over neighbouring sections, so a long list has few top-level headings.
export type TopicSection = { id: string; title: string; group?: string; promise?: string; built: BuiltTopic[]; planned: PlannedTopic[] };

export function TopicList({ sections }: { sections: TopicSection[] }) {
  // Server rendered, so a missing entry fails the build instead of breaking on the first hover.
  const missing = sections.flatMap((s) => s.built).find((t) => !arch[t.slug]);
  if (missing) throw new Error(`no preview entry in content/arch for ${missing.slug}`);
  return <TopicListView sections={sections} />;
}

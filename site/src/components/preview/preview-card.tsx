// What a preview draws, kept in its own module so the topic list can load it late.
import { arch } from "@/content/arch";
import { TopicPreview } from "./topic-preview";

export default function PreviewCard({ slug, title }: { slug: string; title: string }) {
  return <TopicPreview key={slug} topic={arch[slug]} title={title} />;
}

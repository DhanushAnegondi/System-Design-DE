import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/concurrency-limits";
import Text from "@/content/concepts/concurrency-limits.mdx";

const { metadata, Page } = topicRoute("concurrency-limits", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

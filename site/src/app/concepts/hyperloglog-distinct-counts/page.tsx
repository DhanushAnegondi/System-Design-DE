import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/hyperloglog-distinct-counts";
import Text from "@/content/concepts/hyperloglog-distinct-counts.mdx";

const { metadata, Page } = topicRoute("hyperloglog-distinct-counts", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

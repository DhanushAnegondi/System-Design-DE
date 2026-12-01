import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/partitioning-and-bucketing";
import Text from "@/content/concepts/partitioning-and-bucketing.mdx";

const { metadata, Page } = topicRoute("partitioning-and-bucketing", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

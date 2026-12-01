import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/late-data-into-closed-partitions";
import Text from "@/content/concepts/late-data-into-closed-partitions.mdx";

const { metadata, Page } = topicRoute("late-data-into-closed-partitions", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

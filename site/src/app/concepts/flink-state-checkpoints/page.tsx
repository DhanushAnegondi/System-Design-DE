import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/flink-state-checkpoints";
import Text from "@/content/concepts/flink-state-checkpoints.mdx";

const { metadata, Page } = topicRoute("flink-state-checkpoints", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

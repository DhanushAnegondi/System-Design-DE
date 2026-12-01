import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/kafka-partition-sizing";
import Text from "@/content/concepts/kafka-partition-sizing.mdx";

const { metadata, Page } = topicRoute("kafka-partition-sizing", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

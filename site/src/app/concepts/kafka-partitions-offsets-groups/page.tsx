import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/kafka-partitions-offsets-groups";
import Text from "@/content/concepts/kafka-partitions-offsets-groups.mdx";
const { metadata, Page } = topicRoute("kafka-partitions-offsets-groups", Text, parts);
export { metadata };
export default function Centred() { return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>; }

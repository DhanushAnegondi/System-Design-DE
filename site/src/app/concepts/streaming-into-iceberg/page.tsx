import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/streaming-into-iceberg";
import Text from "@/content/concepts/streaming-into-iceberg.mdx";

const { metadata, Page } = topicRoute("streaming-into-iceberg", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

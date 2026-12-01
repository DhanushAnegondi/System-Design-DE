import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/cdc-wal-debezium";
import Text from "@/content/concepts/cdc-wal-debezium.mdx";

const { metadata, Page } = topicRoute("cdc-wal-debezium", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-6xl"><Page /></div>;
}

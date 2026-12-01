import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/batch-stream-or-replay";
import Text from "@/content/concepts/batch-stream-or-replay.mdx";

const { metadata, Page } = topicRoute("batch-stream-or-replay", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

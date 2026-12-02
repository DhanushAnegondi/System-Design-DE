import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/stalled-flow-sla-and-lag";
import Text from "@/content/concepts/stalled-flow-sla-and-lag.mdx";

const { metadata, Page } = topicRoute("stalled-flow-sla-and-lag", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

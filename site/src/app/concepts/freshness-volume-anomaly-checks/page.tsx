import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/freshness-volume-anomaly-checks";
import Text from "@/content/concepts/freshness-volume-anomaly-checks.mdx";

const { metadata, Page } = topicRoute("freshness-volume-anomaly-checks", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

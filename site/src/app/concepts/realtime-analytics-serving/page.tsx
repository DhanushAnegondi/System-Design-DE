import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/realtime-analytics-serving";
import Text from "@/content/concepts/realtime-analytics-serving.mdx";

const { metadata, Page } = topicRoute("realtime-analytics-serving", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

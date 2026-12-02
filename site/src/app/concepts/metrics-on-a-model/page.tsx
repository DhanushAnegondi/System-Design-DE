import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/metrics-on-a-model";
import Text from "@/content/concepts/metrics-on-a-model.mdx";

const { metadata, Page } = topicRoute("metrics-on-a-model", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

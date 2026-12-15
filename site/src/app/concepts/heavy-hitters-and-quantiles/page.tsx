import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/heavy-hitters-and-quantiles";
import Text from "@/content/concepts/heavy-hitters-and-quantiles.mdx";

const { metadata, Page } = topicRoute("heavy-hitters-and-quantiles", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

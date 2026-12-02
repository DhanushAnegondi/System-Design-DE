import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/quality-dimension-checks";
import Text from "@/content/concepts/quality-dimension-checks.mdx";

const { metadata, Page } = topicRoute("quality-dimension-checks", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

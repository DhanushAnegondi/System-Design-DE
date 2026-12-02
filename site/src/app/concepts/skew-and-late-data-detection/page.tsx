import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/skew-and-late-data-detection";
import Text from "@/content/concepts/skew-and-late-data-detection.mdx";

const { metadata, Page } = topicRoute("skew-and-late-data-detection", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

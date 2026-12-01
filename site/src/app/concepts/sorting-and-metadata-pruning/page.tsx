import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/sorting-and-metadata-pruning";
import Text from "@/content/concepts/sorting-and-metadata-pruning.mdx";

const { metadata, Page } = topicRoute("sorting-and-metadata-pruning", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

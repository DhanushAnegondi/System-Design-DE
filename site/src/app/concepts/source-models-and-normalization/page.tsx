import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/source-models-and-normalization";
import Text from "@/content/concepts/source-models-and-normalization.mdx";

const { metadata, Page } = topicRoute("source-models-and-normalization", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

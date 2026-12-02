import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/physical-layout-for-models";
import Text from "@/content/concepts/physical-layout-for-models.mdx";

const { metadata, Page } = topicRoute("physical-layout-for-models", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

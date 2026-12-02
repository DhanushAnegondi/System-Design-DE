import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/row-vs-columnar-formats";
import Text from "@/content/concepts/row-vs-columnar-formats.mdx";

const { metadata, Page } = topicRoute("row-vs-columnar-formats", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

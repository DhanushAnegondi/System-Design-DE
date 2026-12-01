import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/query-engines-over-the-lake";
import Text from "@/content/concepts/query-engines-over-the-lake.mdx";

const { metadata, Page } = topicRoute("query-engines-over-the-lake", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

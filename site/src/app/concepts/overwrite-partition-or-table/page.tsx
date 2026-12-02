import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/overwrite-partition-or-table";
import Text from "@/content/concepts/overwrite-partition-or-table.mdx";

const { metadata, Page } = topicRoute("overwrite-partition-or-table", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

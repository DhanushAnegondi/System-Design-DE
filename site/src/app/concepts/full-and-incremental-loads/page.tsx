import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/full-and-incremental-loads";
import Text from "@/content/concepts/full-and-incremental-loads.mdx";

const { metadata, Page } = topicRoute("full-and-incremental-loads", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/merge-and-stateful-merge";
import Text from "@/content/concepts/merge-and-stateful-merge.mdx";

const { metadata, Page } = topicRoute("merge-and-stateful-merge", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/pipeline-tests-write-audit-publish";
import Text from "@/content/concepts/pipeline-tests-write-audit-publish.mdx";

const { metadata, Page } = topicRoute("pipeline-tests-write-audit-publish", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

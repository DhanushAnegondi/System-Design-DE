import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/governance-access-retention";
import Text from "@/content/concepts/governance-access-retention.mdx";

const { metadata, Page } = topicRoute("governance-access-retention", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

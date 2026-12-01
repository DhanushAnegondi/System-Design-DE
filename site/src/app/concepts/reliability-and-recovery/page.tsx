import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/reliability-and-recovery";
import Text from "@/content/concepts/reliability-and-recovery.mdx";

const { metadata, Page } = topicRoute("reliability-and-recovery", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

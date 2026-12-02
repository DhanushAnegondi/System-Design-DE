import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/fan-in";
import Text from "@/content/concepts/fan-in.mdx";

const { metadata, Page } = topicRoute("fan-in", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

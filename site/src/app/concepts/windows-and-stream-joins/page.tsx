import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/windows-and-stream-joins";
import Text from "@/content/concepts/windows-and-stream-joins.mdx";

const { metadata, Page } = topicRoute("windows-and-stream-joins", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

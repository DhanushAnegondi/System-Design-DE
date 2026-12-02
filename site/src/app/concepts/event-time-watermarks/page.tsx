import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/event-time-watermarks";
import Text from "@/content/concepts/event-time-watermarks.mdx";

const { metadata, Page } = topicRoute("event-time-watermarks", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

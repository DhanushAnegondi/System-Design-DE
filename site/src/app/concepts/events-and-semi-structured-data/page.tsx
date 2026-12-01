import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/events-and-semi-structured-data";
import Text from "@/content/concepts/events-and-semi-structured-data.mdx";

const { metadata, Page } = topicRoute("events-and-semi-structured-data", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

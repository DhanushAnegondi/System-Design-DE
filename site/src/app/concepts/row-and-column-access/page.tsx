import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/row-and-column-access";
import Text from "@/content/concepts/row-and-column-access.mdx";

const { metadata, Page } = topicRoute("row-and-column-access", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

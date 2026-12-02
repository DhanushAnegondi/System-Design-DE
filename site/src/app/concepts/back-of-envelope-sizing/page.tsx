import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/back-of-envelope-sizing";
import Text from "@/content/concepts/back-of-envelope-sizing.mdx";

const { metadata, Page } = topicRoute("back-of-envelope-sizing", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

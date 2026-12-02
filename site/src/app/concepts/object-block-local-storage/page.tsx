import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/object-block-local-storage";
import Text from "@/content/concepts/object-block-local-storage.mdx";

const { metadata, Page } = topicRoute("object-block-local-storage", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

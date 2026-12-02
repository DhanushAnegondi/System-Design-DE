import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/secrets-and-keyless-connections";
import Text from "@/content/concepts/secrets-and-keyless-connections.mdx";

const { metadata, Page } = topicRoute("secrets-and-keyless-connections", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

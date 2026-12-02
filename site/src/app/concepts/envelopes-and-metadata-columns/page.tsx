import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/envelopes-and-metadata-columns";
import Text from "@/content/concepts/envelopes-and-metadata-columns.mdx";

const { metadata, Page } = topicRoute("envelopes-and-metadata-columns", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/job-sequencing-and-isolation";
import Text from "@/content/concepts/job-sequencing-and-isolation.mdx";

const { metadata, Page } = topicRoute("job-sequencing-and-isolation", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

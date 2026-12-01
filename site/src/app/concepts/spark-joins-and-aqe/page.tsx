import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/spark-joins-and-aqe";
import Text from "@/content/concepts/spark-joins-and-aqe.mdx";

const { metadata, Page } = topicRoute("spark-joins-and-aqe", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/iceberg-partition-evolution";
import Text from "@/content/concepts/iceberg-partition-evolution.mdx";

const { metadata, Page } = topicRoute("iceberg-partition-evolution", Text, parts);
export { metadata };

export default function Centred() {
  return (
    <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]">
      <Page />
    </div>
  );
}

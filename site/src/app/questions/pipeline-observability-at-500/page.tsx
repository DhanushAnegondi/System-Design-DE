import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/pipeline-observability-at-500";
import Text from "@/content/questions/pipeline-observability-at-500.mdx";

const { metadata, Page } = topicRoute("pipeline-observability-at-500", Text, parts);
export { metadata };
export default Page;

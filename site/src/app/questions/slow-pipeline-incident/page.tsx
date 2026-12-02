import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/slow-pipeline-incident";
import Text from "@/content/questions/slow-pipeline-incident.mdx";

const { metadata, Page } = topicRoute("slow-pipeline-incident", Text, parts);
export { metadata };
export default Page;

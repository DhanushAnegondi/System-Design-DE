import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/revenue-table-quality-gate";
import Text from "@/content/questions/revenue-table-quality-gate.mdx";

const { metadata, Page } = topicRoute("revenue-table-quality-gate", Text, parts);
export { metadata };
export default Page;

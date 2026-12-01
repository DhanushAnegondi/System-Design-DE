import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/warehouse-migration-cutover";
import Text from "@/content/questions/warehouse-migration-cutover.mdx";

const { metadata, Page } = topicRoute("warehouse-migration-cutover", Text, parts);
export { metadata };
export default Page;

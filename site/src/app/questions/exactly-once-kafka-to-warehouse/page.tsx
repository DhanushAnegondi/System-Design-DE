import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/exactly-once-kafka-to-warehouse";
import Text from "@/content/questions/exactly-once-kafka-to-warehouse.mdx";

const { metadata, Page } = topicRoute("exactly-once-kafka-to-warehouse", Text, parts);
export { metadata };
export default Page;

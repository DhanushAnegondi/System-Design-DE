import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/idempotent-hourly-orders-load";
import Text from "@/content/questions/idempotent-hourly-orders-load.mdx";

const { metadata, Page } = topicRoute("idempotent-hourly-orders-load", Text, parts);
export { metadata };
export default Page;

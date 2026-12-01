import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/food-delivery-metrics";
import Text from "@/content/questions/food-delivery-metrics.mdx";

const { metadata, Page } = topicRoute("food-delivery-metrics", Text, parts);
export { metadata };
export default Page;

import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/product-analytics-model";
import Text from "@/content/questions/product-analytics-model.mdx";

const { metadata, Page } = topicRoute("product-analytics-model", Text, parts);
export { metadata };
export default Page;

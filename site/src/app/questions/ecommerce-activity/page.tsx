import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/ecommerce-activity";
import Text from "@/content/questions/ecommerce-activity.mdx";

const { metadata, Page } = topicRoute("ecommerce-activity", Text, parts);
export { metadata };
export default Page;

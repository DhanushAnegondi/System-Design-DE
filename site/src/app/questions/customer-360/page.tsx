import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/customer-360";
import Text from "@/content/questions/customer-360.mdx";

const { metadata, Page } = topicRoute("customer-360", Text, parts);
export { metadata };
export default Page;

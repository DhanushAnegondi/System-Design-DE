import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/ad-click-aggregation";
import Text from "@/content/questions/ad-click-aggregation.mdx";

const { metadata, Page } = topicRoute("ad-click-aggregation", Text, parts);
export { metadata };
export default Page;

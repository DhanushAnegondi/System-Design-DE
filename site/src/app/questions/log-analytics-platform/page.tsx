import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/log-analytics-platform";
import Text from "@/content/questions/log-analytics-platform.mdx";

const { metadata, Page } = topicRoute("log-analytics-platform", Text, parts);
export { metadata };
export default Page;

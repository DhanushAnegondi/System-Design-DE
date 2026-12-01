import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/late-clickstream-events";
import Text from "@/content/questions/late-clickstream-events.mdx";

const { metadata, Page } = topicRoute("late-clickstream-events", Text, parts);
export { metadata };
export default Page;

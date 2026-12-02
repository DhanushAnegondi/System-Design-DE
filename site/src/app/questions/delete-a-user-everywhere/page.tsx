import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/delete-a-user-everywhere";
import Text from "@/content/questions/delete-a-user-everywhere.mdx";

const { metadata, Page } = topicRoute("delete-a-user-everywhere", Text, parts);
export { metadata };
export default Page;

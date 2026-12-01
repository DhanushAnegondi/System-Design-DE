import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/data-platform-for-new-company";
import Text from "@/content/questions/data-platform-for-new-company.mdx";

const { metadata, Page } = topicRoute("data-platform-for-new-company", Text, parts);
export { metadata };
export default Page;

import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/upstream-schema-change";
import Text from "@/content/questions/upstream-schema-change.mdx";

const { metadata, Page } = topicRoute("upstream-schema-change", Text, parts);
export { metadata };
export default Page;

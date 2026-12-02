import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/replicate-oltp-to-lake";
import Text from "@/content/questions/replicate-oltp-to-lake.mdx";

const { metadata, Page } = topicRoute("replicate-oltp-to-lake", Text, parts);
export { metadata };
export default Page;

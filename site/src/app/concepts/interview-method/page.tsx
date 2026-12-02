import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/interview-method";
import Text from "@/content/concepts/interview-method.mdx";

const { metadata, Page } = topicRoute("interview-method", Text, parts);
export { metadata };
export default Page;

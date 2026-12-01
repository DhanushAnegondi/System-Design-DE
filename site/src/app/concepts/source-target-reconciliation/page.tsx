import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/source-target-reconciliation";
import Text from "@/content/concepts/source-target-reconciliation.mdx";

const { metadata, Page } = topicRoute("source-target-reconciliation", Text, parts);
export { metadata };
export default Page;

import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/keys-and-conformed-dimensions";
import Text from "@/content/concepts/keys-and-conformed-dimensions.mdx";

const { metadata, Page } = topicRoute("keys-and-conformed-dimensions", Text, parts);
export { metadata };
export default Page;

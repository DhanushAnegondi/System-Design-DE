import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/payment-fraud-signals";
import Text from "@/content/questions/payment-fraud-signals.mdx";

const { metadata, Page } = topicRoute("payment-fraud-signals", Text, parts);
export { metadata };
export default Page;

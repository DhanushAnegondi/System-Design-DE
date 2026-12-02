import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/warehouse-bill-doubled";
import Text from "@/content/questions/warehouse-bill-doubled.mdx";

const { metadata, Page } = topicRoute("warehouse-bill-doubled", Text, parts);
export { metadata };
export default Page;

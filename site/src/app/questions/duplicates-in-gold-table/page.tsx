import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/duplicates-in-gold-table";
import Text from "@/content/questions/duplicates-in-gold-table.mdx";

const { metadata, Page } = topicRoute("duplicates-in-gold-table", Text, parts);
export { metadata };
export default Page;

import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/two-year-backfill";
import Text from "@/content/questions/two-year-backfill.mdx";

const { metadata, Page } = topicRoute("two-year-backfill", Text, parts);
export { metadata };
export default Page;

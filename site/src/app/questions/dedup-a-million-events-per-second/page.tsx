import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/dedup-a-million-events-per-second";
import Text from "@/content/questions/dedup-a-million-events-per-second.mdx";

const { metadata, Page } = topicRoute("dedup-a-million-events-per-second", Text, parts);
export { metadata };
export default Page;

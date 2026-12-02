import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/iot-telemetry";
import Text from "@/content/questions/iot-telemetry.mdx";

const { metadata, Page } = topicRoute("iot-telemetry", Text, parts);
export { metadata };
export default Page;

import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/encryption-and-envelope-keys";
import Text from "@/content/concepts/encryption-and-envelope-keys.mdx";

const { metadata, Page } = topicRoute("encryption-and-envelope-keys", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

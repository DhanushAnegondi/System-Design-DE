import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/star-snowflake-obt-vault";
import Text from "@/content/concepts/star-snowflake-obt-vault.mdx";

const { metadata, Page } = topicRoute("star-snowflake-obt-vault", Text, parts);
export { metadata };
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-[1032px]"><Page /></div>;
}

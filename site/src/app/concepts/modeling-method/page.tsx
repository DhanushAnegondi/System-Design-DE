import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/modeling-method";
import Text from "@/content/concepts/modeling-method.mdx";

const { metadata, Page } = topicRoute("modeling-method", Text, parts);
export { metadata };
// The schema and query panels are wider than the text column.
export default function Centred() {
  return <div className="min-w-0 [&_main>section]:mx-auto [&_main>section]:w-full [&_main>section]:max-w-6xl [&_article]:max-w-5xl [&_article>section]:mt-12 [&_article>section>p]:max-w-2xl [&_article>p]:max-w-2xl"><Page /></div>;
}

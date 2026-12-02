// The "In production" entry that ends a topic's board deck. Not a client module: stages call it on the server.
import { arch } from "@/content/arch";
import { ProductionBoard } from "./production-board";

export const productionEntry = (slug: string, caption: string) => ({
  id: "production",
  label: "In production",
  caption,
  content: <ProductionBoard topic={arch[slug]} />,
});

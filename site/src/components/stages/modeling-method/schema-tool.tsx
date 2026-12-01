import { bikeShareSchema } from "@/components/schema/bike-share";
import { SchemaExplorer } from "@/components/schema/schema-explorer";

export default function SchemaTool() {
  return <SchemaExplorer model={bikeShareSchema} />;
}

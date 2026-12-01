import { bikeShareQueries } from "@/components/query-lab/bike-share";
import { QueryLab } from "@/components/query-lab/query-lab";

export default function QueryTool() {
  return <QueryLab model={bikeShareQueries} />;
}

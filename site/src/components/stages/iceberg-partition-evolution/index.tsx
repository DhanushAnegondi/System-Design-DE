import { BoardDeck } from "@/components/boards";
import { Estimate } from "@/components/page/estimate";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { ArchitectureView } from "@/diagrams/architecture/render";
import type { ArchitectureData } from "@/diagrams/architecture/types";
import { GENERATED } from "@/lib/trace/load";
import { loadListed } from "@/lib/trace/manifest";
import { partitionBoards } from "./boards";
import { PlacementFlow, PlacementStage } from "./placement";
import { delta, iceberg, kafka, sceneTrace, spark, type Buckets } from "./scenes";

const slug = "iceberg-partition-evolution";

// A static comparison, not a pipeline: what each system uses to pick a destination (data/<slug>/stage.yaml).
function Systems({ data }: { data: ArchitectureData }) {
  const label = "What Spark, Kafka, Iceberg and Delta Lake use to choose a destination";
  return (
    <div className="mt-4 min-w-0">
      <div className="sm:hidden">
        <ArchitectureView data={data} vertical label={label} />
      </div>
      <div className="hidden sm:block">
        <ArchitectureView data={data} label={label} />
      </div>
    </div>
  );
}

export default function parts(): TopicParts {
  const buckets = loadListed(GENERATED, `buckets/${slug}.json`, (json) => json as Buckets);
  const systems = loadListed(GENERATED, `stage/${slug}.json`, (json) => json as ArchitectureData);
  const scene = iceberg(buckets);

  return {
    trace: sceneTrace(scene),
    derived: { script: buckets.script, command: buckets.command },
    lede: "Compare how four systems partition data, then see how key choice and partition count affect where rows land.",
    walk: { label: "Rows landing in partitions", empty: scene.frames[0].text, fit: true },
    stage: <PlacementStage scene={scene} />,
    boards: <BoardDeck label="Partitioning boards" boards={[...partitionBoards(systems.nodes, buckets), productionEntry("iceberg-partition-evolution", "The services around a partitioned Iceberg table, including the engine that changes its spec.")]} />,
    components: {
      Systems: () => <Systems data={systems} />,
      Sizing: () => <Estimate topic={slug} />,
      KafkaFlow: () => <PlacementFlow scene={kafka} />,
      SparkFlow: () => <PlacementFlow scene={spark} />,
      DeltaFlow: () => <PlacementFlow scene={delta} />,
    },
  };
}

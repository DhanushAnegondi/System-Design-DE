"use client";

import { StepControls } from "@/components/proto/controls/step-controls";
import { trace } from "@/components/stages/kafka-partitions-offsets-groups/scenes";
import { KafkaStage } from "@/components/stages/kafka-partitions-offsets-groups/stage";
import { PlayerProvider, usePlayerKeys } from "@/player/provider";

function Demo() {
  const onKeyDown = usePlayerKeys();
  return (
    <section aria-label="Kafka group walkthrough" onKeyDown={onKeyDown}>
      <StepControls playerId="kafka-board-stage" />
      <div id="kafka-board-stage"><KafkaStage /></div>
    </section>
  );
}

export function InteractiveKafka() {
  return <PlayerProvider trace={trace} id="kafka"><Demo /></PlayerProvider>;
}

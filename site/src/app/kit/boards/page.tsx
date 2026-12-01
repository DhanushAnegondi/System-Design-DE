import { notFound } from "next/navigation";
import { BoardDeck, BoardView } from "@/components/boards";
import { kafkaBoards } from "@/components/stages/kafka-partitions-offsets-groups/boards";
import { InteractiveKafka } from "./interactive";

export default function BoardsSpecimen() {
  if (process.env.NODE_ENV !== "development" && process.env.INCLUDE_LAB !== "1") notFound();
  return (
    <main className="mx-auto w-full max-w-[1032px] px-4 pb-8">
      <BoardView
        staticView={<BoardDeck label="Kafka boards" boards={kafkaBoards} />}
        interactiveView={<InteractiveKafka />}
      />
    </main>
  );
}

import { notFound } from "next/navigation";
import { ProductionBoard } from "@/components/preview/production-board";
import { sample } from "./sample";

export default function ArchTiersSpecimen() {
  if (process.env.NODE_ENV !== "development" && process.env.INCLUDE_LAB !== "1") notFound();
  return (
    <main className="mx-auto w-full max-w-[1004px] px-4 pb-8">
      <h1 className="text-h2">Tiers architecture board</h1>
      <ProductionBoard topic={sample} />
    </main>
  );
}

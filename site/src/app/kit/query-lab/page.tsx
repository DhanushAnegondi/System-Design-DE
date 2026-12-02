import { notFound } from "next/navigation";

export default async function QueryLabPage() {
  if (process.env.NODE_ENV !== "development") notFound();

  const { QueryLab } = await import("@/components/query-lab/query-lab");
  const { bikeShareQueries } = await import("@/components/query-lab/bike-share");

  return (
    <main className="mx-auto w-full max-w-280 px-4 pt-8 pb-12 sm:px-8">
      <h1 className="mb-6 text-3xl font-semibold">Query lab</h1>
      <QueryLab model={bikeShareQueries} />
    </main>
  );
}

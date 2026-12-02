import { notFound } from "next/navigation";

export default async function SchemaExplorerLab() {
  if (process.env.NODE_ENV !== "development") notFound();

  const { SchemaExplorer } = await import("@/components/schema/schema-explorer");
  const { bikeShareSchema } = await import("@/components/schema/bike-share");

  return (
    <main className="mx-auto w-full max-w-280 px-4 pt-8 pb-12 sm:px-8">
      <h1 className="mb-2 text-3xl font-semibold">Schema explorer</h1>
      <p className="mb-6 text-muted-foreground">Pick a table to inspect its grain, columns and foreign keys.</p>
      <SchemaExplorer model={bikeShareSchema} />
    </main>
  );
}

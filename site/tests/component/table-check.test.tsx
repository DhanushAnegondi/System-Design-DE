import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TableCheck } from "@/components/page/table-check";

// An alert query that returns no rows is the healthy state.
vi.mock("@/lib/trace/load", () => ({ GENERATED: "" }));
vi.mock("@/lib/trace/manifest", () => ({
  loadListed: () => ({ row_drops: { file: "x.sql", sql: "SELECT 1", columns: ["operation", "change"], rows: [] } }),
}));

afterEach(cleanup);

describe("TableCheck", () => {
  it("keeps the columns and says so when the query returned no rows", () => {
    render(<TableCheck check="row_drops" caption="Row drops" />);
    expect(screen.getAllByRole("columnheader").map((c) => c.textContent)).toEqual(["operation", "change"]);
    expect(screen.getByText("no rows returned")).toBeTruthy();
  });
});

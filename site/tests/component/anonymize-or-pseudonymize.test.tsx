// P22 page parts: what the reader sees, against values worked out by hand from the fixed input of
// content/claims/p22.md (23 riders of zone z1: 12, 9 and 2 by age; 1,000 candidate emails; minimum group 5).
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/anonymize-or-pseudonymize";
import { CellSizes, ConvertRows, ManyTrips, MixedVersions, ReleaseQuery, ZoneCells } from "@/components/stages/anonymize-or-pseudonymize/data";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "anonymize-or-pseudonymize";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

function rows(caption: string) {
  const table = screen.getByRole("table", { name: caption });
  return [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));
}

function stage() {
  const { trace, stage: drawing } = parts();
  const { container } = render(
    <PlayerProvider id="p22" trace={trace}>
      <StepControls playerId="p22" />
      {drawing}
    </PlayerProvider>,
  );
  const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
  return {
    in: (zone: "file" | "outsider" | "report") => [...container.querySelectorAll(`[data-zone="${zone}"]`)].map((n) => n.textContent),
    next,
    to: (step: number) => Array.from({ length: step }).forEach(next),
  };
}

describe("anonymize or pseudonymize", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("matches every plain hash, then none of the keyed ones, then all of them again with the key", () => {
    const s = stage();
    expect(s.in("file")).toEqual(["asha@example.com", "z1, born 2000"]);
    s.next();
    expect(s.in("file")).toEqual(["hash ea4e36a8...", "z1, born 2000"]);
    expect(s.in("outsider")).toEqual(["1,000 emails"]);
    s.next();
    expect(s.in("outsider")).toContain("23 of 23 found");
    s.next();
    expect(s.in("file")).toEqual(["token 126d7fc1...", "z1, born 2000"]);
    expect(s.in("outsider")).toContain("0 of 23 found");
    s.next();
    expect(s.in("outsider")).toEqual(["1,000 emails", "the key", "23 of 23 found"]);
  });

  it("releases no group under 5: ten-year bands show 2, merged bands show 12 and 11", () => {
    const s = stage();
    s.to(5);
    expect(s.in("report")).toEqual(["20-29: 12", "30-39: 9", "40-49: 2, too few"]);
    s.next();
    expect(s.in("report")).toEqual(["20-29: 12", "30-49: 11", "total: 23"]);
  });

  it("never leaves the email in the analyst's file after the first step", () => {
    const s = stage();
    for (let step = 1; step <= 6; step++) {
      s.next();
      expect(s.in("file").length, `step ${step}`).toBeGreaterThan(0);
      expect(s.in("file").join(" "), `step ${step}`).not.toContain("@");
    }
  });

  it("estimates riders per group for three designs", () => {
    render(<CellSizes />);
    // 200 x 60 x 3 = 36,000; 200 x 6 x 3 = 3,600; 20 x 6 x 3 = 360. 100,000 divided by each.
    expect(rows("Estimated riders per group")).toEqual([
      ["exact", "200 zones, 60 birth years, 3 genders", "36,000", "2.8"],
      ["banded", "200 zones, 6 age bands, 3 genders", "3,600", "27.8"],
      ["coarse", "20 districts, 6 age bands, 3 genders", "360", "277.8"],
    ]);
    expect(document.body.textContent).toContain("Estimated, assuming 100,000 riders spread evenly");
  });

  it("shows which z1 groups can be released", () => {
    render(<ZoneCells />);
    expect(rows("Zone z1 by age")).toEqual([
      ["20-29", "12", "20-29: 12"],
      ["30-39", "9", "30-49: 11"],
      ["40-49", "2", "30-49: 11"],
    ]);
    // 23 - 12 - 9 = 2.
    expect(document.body.textContent).toContain("23 - 12 - 9 = 2");
  });

  it("counts riders, not rows, and shows the double count of a key change", () => {
    render(
      <>
        <ManyTrips />
        <MixedVersions />
      </>,
    );
    expect(document.body.textContent).toContain("2 riders with 10 trips");
    expect(document.body.textContent).toContain("3 riders count as 6");
  });

  it("holds a release that spans two key versions, in the one statement that counts", () => {
    const { container } = render(<ReleaseQuery />);
    const sql = container.querySelector("pre")!.textContent!;
    expect(sql).toContain("count(DISTINCT key_version)");
    expect(sql).toContain("count(DISTINCT token) >= 5");
    expect(sql.match(/;/g)).toHaveLength(1);
  });

  // An erasure deletes by token. A conversion that renames the token mid-erasure can hide a row from it.
  it("converts rows under the loaders' shared lock, so no erasure runs in the middle", () => {
    const { container } = render(<ConvertRows />);
    const sql = container.querySelector("pre")!.textContent!;
    expect(sql).toMatch(/BEGIN ISOLATION LEVEL READ COMMITTED;[\s\S]*pg_advisory_xact_lock_shared\(:lock\);[\s\S]*UPDATE trips[\s\S]*COMMIT;/);
  });

  it("opens on the two promises and the production board", () => {
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Keep a way back", "Remove detail", "In production"]);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    for (const part of ["Account database", "Export job", "Raw files", "Secret store", "Tokenizing job", "Analytics tables", "Erasure API", "Release job", "Release table", "Report API", "Alert job"]) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${part},`) }).length, part).toBeGreaterThan(0);
    }
  });

  it("gives every job on the production board the inputs its decision needs", () => {
    const topic = arch[SLUG];
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(topic.nodes.length).toBe(11);
    expect(topic.tiers).toBeTruthy();
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    expect(into("export")).toEqual(["accounts"]);
    expect(into("loader")).toEqual(["raw", "secrets", "tables"]);
    expect(into("tables")).toEqual(["erasure", "loader"]);
    expect(into("erasure")).toEqual(["secrets"]);
    expect(into("release")).toEqual(["tables"]);
    expect(into("releasetable")).toEqual(["release"]);
    expect(into("reportapi")).toEqual(["releasetable"]);
    expect(into("alert")).toEqual(["releasetable", "tables"]);
  });
});

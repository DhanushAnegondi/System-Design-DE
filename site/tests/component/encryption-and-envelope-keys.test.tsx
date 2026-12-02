// P21 page parts: what the reader sees, against values worked out by hand from content/claims/p21.md.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BrandIcon } from "@/components/icons/brand-icon";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/encryption-and-envelope-keys";
import { KeyCalls, SseCalls } from "@/components/stages/encryption-and-envelope-keys/data";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";
import { archFaults } from "../rules/arch";
import { expectedIcon } from "../rules/icons";

const SLUG = "encryption-and-envelope-keys";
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
    <PlayerProvider id="p21" trace={trace}>
      <StepControls playerId="p21" />
      {drawing}
    </PlayerProvider>,
  );
  const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
  return {
    in: (zone: "kms" | "job" | "storage") => [...container.querySelectorAll(`[data-zone="${zone}"]`)].map((n) => n.textContent).sort(),
    said: () => container.querySelector("svg[role=img]")!.getAttribute("aria-label"),
    next,
    to: (step: number) => Array.from({ length: step }).forEach(next),
    choose: (name: string) => fireEvent.click(screen.getByRole("radio", { name })),
  };
}

const STORED = ["data key, wrapped", "file, encrypted"];

describe("encryption and envelope keys", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("writes a file: two copies of a data key, encrypt, forget the plain one, store the pair", () => {
    const s = stage();
    expect([s.in("kms"), s.in("job"), s.in("storage")]).toEqual([["wrapping key"], ["file, readable"], []]);
    s.next();
    expect(s.in("job")).toEqual(["data key, plain", "data key, wrapped", "file, readable"]);
    s.next();
    expect(s.in("job")).toEqual(["data key, plain", "data key, wrapped", "file, encrypted"]);
    s.next();
    expect(s.in("job")).toEqual(STORED);
    expect(s.in("storage")).toEqual([]);
    s.next();
    expect(s.in("job")).toEqual([]);
    expect(s.in("storage")).toEqual(STORED);
  });

  it("reads it back: only the wrapped key goes to KMS, and an allowed partner opens the file", () => {
    const s = stage();
    s.to(5);
    expect(s.in("job")).toEqual(STORED);
    s.next();
    expect(s.in("kms")).toEqual(["data key, wrapped", "wrapping key"]);
    expect(s.in("job")).toEqual(["file, encrypted"]);
    s.next();
    expect(s.in("job")).toEqual(["data key, plain", "file, encrypted"]);
    s.next();
    expect(s.in("job")).toEqual(["file, readable"]);
    expect(s.in("storage")).toEqual(STORED);
  });

  it("keeps the file closed for a partner whose permission was withdrawn", () => {
    const s = stage();
    s.choose("Withdrawn");
    s.to(7);
    expect(s.in("kms")).toEqual(["refused", "wrapping key"]);
    expect(s.in("job")).toEqual(["file, encrypted"]);
    expect(s.said()).toContain("refused");
    s.next();
    expect(s.in("job")).toEqual(["file, encrypted"]);
    expect(s.in("storage")).toEqual(STORED);
  });

  it.each(["Allowed", "Withdrawn"])("never puts a readable file or a plain key in storage, and the wrapping key never leaves KMS (%s)", (permission) => {
    const s = stage();
    s.choose(permission);
    for (let step = 0; step <= 8; step++) {
      expect(s.in("kms"), `step ${step}`).toContain("wrapping key");
      expect([...s.in("job"), ...s.in("storage")], `step ${step}`).not.toContain("wrapping key");
      expect(s.in("storage"), `step ${step}`).not.toContain("file, readable");
      expect(s.in("storage"), `step ${step}`).not.toContain("data key, plain");
      if (step < 8) s.next();
    }
  });

  it("estimates the key calls of a key per record against a key per file", () => {
    render(<KeyCalls />);
    expect(document.body.textContent).toContain("Estimated, assuming");
    // 5,000,000 / 3,600 = 1,388.9 a second; 200 files are 200 calls.
    expect(rows("KMS calls when our own code encrypts")).toEqual([
      ["a data key per record", "about 1,389 a second", "about 13,889 a second"],
      ["a data key per zone file", "200 a night", "2,000 a night"],
      ["partner opens each file once", "200 a night", "2,000 a night"],
    ]);
  });

  it("estimates SSE-KMS calls above the lowest default quota", () => {
    render(<SseCalls />);
    // 3,000 writes + 3,000 x 3 reads = 12,000.
    expect(document.body.textContent).toContain("3,000 + 9,000 = 12,000 calls a second");
    expect(document.body.textContent).toContain("above the 10,000");
  });

  it("opens on the two paths of a file and the production board", () => {
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Write a file", "Read a file", "In production"]);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    for (const part of ["Rider app", "Ride API", "Ride database", "Export job", "AWS KMS", "Amazon S3", "Key inventory table", "Partner job", "Audit log files", "Alerting"]) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${part},`) }).length, part).toBeGreaterThan(0);
    }
  });

  it("gives every input its reader and every store its writer on the production board", () => {
    const topic = arch[SLUG];
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(topic.nodes.length).toBe(10);
    expect(topic.tiers).toBeTruthy();
    expect(archFaults(topic)).toEqual([]);
    expect(into("export")).toEqual(["postgres"]);
    expect(into("kms")).toEqual(["export", "partner"]);
    expect(into("s3")).toEqual(["export"]);
    expect(into("inventory")).toEqual(["export"]);
    expect(into("partner")).toEqual(["s3"]);
    expect(into("auditlog")).toEqual(["kms"]);
    expect(into("alerting")).toEqual(["auditlog"]);
  });

  // One folded block of the page, so a condition that leaves its own repair fails here.
  const fold = (label: string) =>
    readFileSync(resolve(__dirname, `../../src/content/concepts/${SLUG}.mdx`), "utf8").split(`<Reveal label="${label}">`)[1].split("</Reveal>")[0];

  it("loads a rewritten object once: receipt and rows commit together, or the write is safe to repeat", () => {
    const repair = fold("Show the repair: you rewrote stored objects and the loaders ran again");
    expect(repair).toContain("The receipt and the file's rows commit in one transaction");
    expect(repair).toContain("loads rows only if that added it");
    expect(repair).toContain("one row per object name and ride id");
  });

  it("lets readers decrypt with the new key before any writer moves to it", () => {
    const order = fold("Show the order for retiring a wrapping key");
    expect(order).toContain("Allow readers to decrypt with the new key");
    expect(order.indexOf("Allow readers")).toBeLessThan(order.indexOf("point every writer at it"));
  });

  it("shows AWS KMS with its own mark", () => {
    expect(expectedIcon({ name: "AWS KMS", role: "key service" })).toBe("kms");
    const { container } = render(<BrandIcon name="kms" />);
    expect(container.querySelector('img[data-icon="kms"]')).toBeTruthy();
  });
});

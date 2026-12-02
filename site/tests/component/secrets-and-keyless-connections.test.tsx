// P24 page parts: what the reader sees, against values worked out by hand from content/claims/p24.md.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/secrets-and-keyless-connections";
import { CredentialChoice, ScaleMath } from "@/components/stages/secrets-and-keyless-connections/data";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "secrets-and-keyless-connections";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

function stage() {
  const { trace, stage: drawing } = parts();
  const { container } = render(
    <PlayerProvider id="p24" trace={trace}>
      <StepControls playerId="p24" />
      {drawing}
    </PlayerProvider>,
  );
  const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
  const row = (id: string) => container.querySelector(`[data-row="${id}"]`)?.textContent ?? "";
  return {
    row,
    next,
    to: (step: number) => Array.from({ length: step }).forEach(next),
    choose: (name: string) => fireEvent.click(screen.getByRole("radio", { name })),
  };
}

const page = () => readFileSync(resolve(__dirname, `../../src/content/concepts/${SLUG}.mdx`), "utf8");
// One folded block of the page, so a condition that leaves its own repair fails here.
const fold = (label: string) => page().split(`<Reveal label="${label}">`)[1].split("</Reveal>")[0];
const inOrder = (text: string, ...marks: string[]) => {
  const at = marks.map((m) => text.indexOf(m));
  at.forEach((i, n) => expect(i, marks[n]).toBeGreaterThan(-1));
  expect(at).toEqual([...at].sort((a, b) => a - b));
};

describe("secrets and keyless access", () => {
  it("is registered as a concept page from the docs", () => {
    expect(pages.find((p) => p.slug === SLUG)).toMatchObject({ kind: "concept", evidence: "docs" });
  });

  it("single user: refuses a new connection between the database change and the label move, then accepts", () => {
    const s = stage();
    expect([s.row("database"), s.row("current"), s.row("new")]).toEqual(["app user: pw1", "current: app, pw1", "new connection: accepted"]);
    s.next();
    expect([s.row("pending"), s.row("new")]).toEqual(["pending: app, pw2", "new connection: accepted"]);
    s.next();
    expect([s.row("database"), s.row("current"), s.row("new"), s.row("open")]).toEqual(["app user: pw2", "current: app, pw1", "new connection: refused", "open connection: kept"]);
    s.to(2);
    expect([s.row("current"), s.row("previous"), s.row("new"), s.row("cached")]).toEqual(["current: app, pw2", "previous: app, pw1", "new connection: accepted", "cached app, pw1: refused"]);
  });

  it("stopped after step 2: stays refused until a person tests the pending value and moves the label", () => {
    const s = stage();
    s.choose("Stops after step 2");
    s.to(2);
    expect(s.row("new")).toBe("new connection: refused");
    expect(s.row("rotation")).toContain("stopped");
    s.next();
    expect(s.row("rotation")).toContain("by hand");
    expect(s.row("new")).toBe("new connection: refused");
    s.next();
    expect([s.row("current"), s.row("new")]).toEqual(["current: app, pw2", "new connection: accepted"]);
  });

  it.each(["Runs through", "Stops after step 2"])("alternating users: new and cached connections are accepted at every step (%s)", (run) => {
    const s = stage();
    s.choose("Alternating users");
    s.choose(run);
    for (let step = 0; step <= 4; step++) {
      expect([s.row("new"), s.row("cached")], `step ${step}`).toEqual(["new connection: accepted", "cached user A, pw1: accepted"]);
      expect(s.row("current"), `step ${step}`).toBe(step < 4 ? "current: user A, pw1" : "current: user B, pw2");
      if (step === 2) expect(s.row("database")).toBe("user A: pw1, user B: pw2");
      if (step < 4) s.next();
    }
  });

  it("works the scale numbers from the stated assumptions", () => {
    render(<ScaleMath />);
    const text = document.body.textContent!;
    expect(text).toContain("Estimated, assuming");
    // 1,000 x 20 = 20,000, twice 10,000; 1,000 / 3,600 = 0.28; 3 hours / 1 hour = 3.
    for (const part of ["20,000 reads a second", "2 times", "10,000", "0.28 reads a second", "1,000 reads", "at least 3 sessions"]) expect(text, part).toContain(part);
  });

  it("offers one credential for each kind of other side, five rows at most", () => {
    render(<CredentialChoice />);
    const table = screen.getByRole("table", { name: "Which credential" });
    expect([...table.querySelectorAll("tbody tr")].map((tr) => tr.querySelectorAll("td")[1].textContent)).toEqual([
      "platform identity",
      "federation",
      "IAM database token",
      "secret manager, with rotation",
      "key pair in the secret manager",
    ]);
  });

  it("opens on the rotation and cut-off paths and the production board", () => {
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Rotate a password", "Cut off a login", "In production"]);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    for (const node of arch[SLUG].nodes) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    }
  });

  it("gives every write on the production board its real writer", () => {
    const topic = arch[SLUG];
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(topic.nodes.length).toBe(10);
    expect(topic.tiers).toBeTruthy();
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    expect(into("secrets")).toEqual(["check", "engineer", "rotation"]);
    expect(into("db")).toEqual(["check", "loader", "rotation"]);
    expect(into("s3")).toEqual(["loader"]);
    expect(into("loader")).toEqual(["ci", "partner", "secrets"]);
    expect(into("signin")).toEqual(["ci"]);
  });

  it("repairs a stopped rotation by testing before it clears, and covers neither working", () => {
    const repair = fold("Show the repair order for a stopped rotation");
    inOrder(repair, "wait until no rotation is running", "Test the pending password", "It works: move the current label", "clear the pending label and rotate again", "Neither works");
    inOrder(repair.slice(repair.indexOf("Neither works")), "isolate the login", "fresh known password", "write it to the secret", "clear the stale pending label", "new connection");
  });

  it("cuts off a leaked login: block sign-in before ending its sessions", () => {
    inOrder(fold("Show the order for cutting off a leaked database login"), "schedule off", "second login", "Stop the leaked login signing in", "pg_terminate_backend", "confirm none is left", "Close the path");
  });

  it("makes a retry safe at each crash point, for two retries, a changed payload and an empty day", () => {
    const retry = fold("Show each crash, two retries and an empty day");
    for (const part of ["before the file is written", "before the database commit", "before the pull is marked complete", "Two retries at once", "different data", "No payments"]) expect(retry, part).toContain(part);
  });

  it("lets two loads finish by inserting past a conflict, then comparing in a new statement", () => {
    const flat = (text: string) => text.replace(/\s+/g, " ");
    inOrder(flat(page().split("### A failed load is run again")[1].split("<Reveal")[0]), "Read Committed", "ON CONFLICT DO NOTHING", "new statement", "roll back");
    const [same, differ] = flat(fold("Show each crash, two retries and an empty day")).split("Two loads that disagree");
    inOrder(same, "Two retries at once", "waits", "both finish");
    inOrder(differ, "waits", "skips the id", "rolls back its whole file");
  });

  it("states one writer for a hand repair, and what waiting costs after a leak", () => {
    expect(fold("Show the repair order for a stopped rotation")).toContain("no other person or program writes this secret");
    inOrder(fold("Show the order for cutting off a leaked database login"), "Waiting leaves the leaked password working", "disable the login");
  });

  it("counts the read quota against the one account that asks", () => {
    render(<ScaleMath />);
    const text = document.body.textContent!;
    for (const part of ["in one AWS account and Region", "that account's quota", "not adjustable", "may be reached first"]) expect(text, part).toContain(part);
  });

  it("lists every cited card for the page, or the page does not render", () => {
    const listed: string[] = pages.find((p) => p.slug === SLUG)!.cards;
    const cited = [...page().matchAll(/<Cite id="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
    expect(cited.filter((id) => !listed.includes(id))).toEqual([]);
  });

  it("prints no code a reader could copy", () => {
    expect(page()).not.toMatch(/```|<CodeCard|<pre/);
  });

  it("asks five practice questions, each naming the database credential", () => {
    const questions = [...page().split('data-section="practice"')[1].matchAll(/<Reveal question="([^"]+)"/g)].map((m) => m[1]);
    expect(questions.length).toBe(5);
    for (const q of questions) expect(q).toMatch(/single-user secret|alternating users|IAM database token|database credential/i);
  });
});

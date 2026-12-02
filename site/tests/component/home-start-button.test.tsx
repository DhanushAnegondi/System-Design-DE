// StartButton falls back to Start when the stored visit cannot be used.
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StartButton } from "@/components/nav/start-button";

const pages = [{ href: "/a", title: "Alpha" }, { href: "/b", title: "Beta" }];

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("StartButton fallbacks", () => {
  it("shows Start for a stored slug that is not a built page", () => {
    localStorage.setItem("sdde.visited", JSON.stringify(["/gone"]));
    render(<StartButton pages={pages} />);
    expect(screen.getByRole("link").textContent).toBe("Start with Alpha");
  });

  it("shows Start when localStorage throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    render(<StartButton pages={pages} />);
    expect(screen.getByRole("link").textContent).toBe("Start with Alpha");
  });

  it("continues with the last built page stored", () => {
    localStorage.setItem("sdde.visited", JSON.stringify(["/a", "/b", "/gone"]));
    render(<StartButton pages={pages} />);
    expect(screen.getByRole("link").textContent).toBe("Continue with Beta");
  });
});

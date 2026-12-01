// @ts-expect-error jsdom ships no types and @types/jsdom is not installed.
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import RootLayout from "@/app/layout";
import { ThemeScript } from "@/components/page/theme-script";

// next/font only works inside the Next compiler.
vi.mock("next/font/google", () => {
  const font = () => ({ style: { fontFamily: "stub" } });
  return { Bricolage_Grotesque: font, DM_Mono: font };
});

type Browser = { stored?: string; prefersDark?: boolean; storageThrows?: boolean };

// Parses the server markup in a fresh page, so the emitted script string runs as in a browser.
function themeAfterLoad({ stored, prefersDark = false, storageThrows = false }: Browser) {
  const markup = renderToStaticMarkup(createElement(ThemeScript));
  let ran = false;
  const { window } = new JSDOM(`<!doctype html><html data-theme="unset"><head>${markup}</head></html>`, {
    url: "https://example.test/",
    runScripts: "dangerously",
    beforeParse(w: typeof globalThis) {
      if (stored !== undefined) w.localStorage.setItem("theme", stored);
      if (storageThrows) {
        Object.defineProperty(w, "localStorage", {
          get() {
            ran = true;
            throw new Error("SecurityError");
          },
        });
      }
      Object.defineProperty(w, "matchMedia", {
        value: (media: string) => ({ media, matches: prefersDark && media.includes("dark") }),
      });
    },
  });
  if (storageThrows) expect(ran).toBe(true);
  return window.document.documentElement.getAttribute("data-theme");
}

describe("theme script", () => {
  it("defaults to light with nothing stored", () => {
    expect(themeAfterLoad({})).toBe("light");
  });

  it("applies a stored dark choice", () => {
    expect(themeAfterLoad({ stored: "dark" })).toBe("dark");
  });

  it("keeps a stored light choice on a dark system", () => {
    expect(themeAfterLoad({ stored: "light", prefersDark: true })).toBe("light");
  });

  it("ignores a dark system preference until dark is approved", () => {
    expect(themeAfterLoad({ prefersDark: true })).toBe("light");
  });

  it("falls back to light on a stored value that is not a theme", () => {
    expect(themeAfterLoad({ stored: "sepia" })).toBe("light");
  });

  it("gives light when localStorage throws", () => {
    expect(themeAfterLoad({ storageThrows: true })).toBe("light");
  });
});

describe("root layout", () => {
  const html = () => renderToStaticMarkup(RootLayout({ children: null } as LayoutProps<"/">));

  it("server-renders light and the explainer register", () => {
    const document = new DOMParser().parseFromString(html(), "text/html");
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(document.documentElement.getAttribute("data-register")).toBe("explainer");
  });

  it("runs the theme script in head, before any content paints", () => {
    const document = new DOMParser().parseFromString(html(), "text/html");
    expect(document.head.innerHTML).toContain(renderToStaticMarkup(createElement(ThemeScript)));
  });

  it("offers a skip link to the page content and a site bar linking home", () => {
    const document = new DOMParser().parseFromString(html(), "text/html");
    const skip = document.body.querySelector("a");
    expect(skip?.getAttribute("href")).toBe("#main");
    expect(document.getElementById("main")).not.toBeNull();
    expect(document.querySelector("header a")?.getAttribute("href")).toBe("/");
  });
});

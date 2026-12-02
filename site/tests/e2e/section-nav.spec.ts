import { expect, type Page, test } from "@playwright/test";

const capsule = (page: Page) => page.getByRole("banner").getByRole("navigation", { name: "Sections" });
const current = (page: Page) => capsule(page).locator("a[aria-current]");
// The highlight sits under the current item.
const highlightOff = (page: Page) =>
  capsule(page).evaluate((nav) => {
    const mark = nav.querySelector("[data-highlight]")!.getBoundingClientRect();
    const item = nav.querySelector("a[aria-current]")!.getBoundingClientRect();
    return Math.abs(mark.left - item.left) + Math.abs(mark.width - item.width);
  });

for (const width of [1440, 1024, 390]) {
  test(`capsule fits, with 24 px targets and no sideways scroll at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await expect(capsule(page).getByRole("link")).toHaveCount(4);
    const fit = await capsule(page).evaluate((nav) => {
      const links = [...nav.querySelectorAll("a")];
      const box = nav.getBoundingClientRect();
      return {
        small: links.filter((a) => a.getBoundingClientRect().height < 24 || a.getBoundingClientRect().width < 24).length,
        clipped: links.filter((a) => a.scrollWidth > a.clientWidth).length,
        inside: box.left >= 0 && box.right <= innerWidth,
        wide: document.documentElement.scrollWidth > innerWidth,
      };
    });
    expect(fit).toEqual({ small: 0, clipped: 0, inside: true, wide: false });
    // Nothing in the header overlaps the capsule.
    const overlaps = await page.locator("header").evaluate((header) => {
      const box = header.querySelector('nav[aria-label="Sections"]')!.getBoundingClientRect();
      return [...header.querySelectorAll("a, button")].filter((el) => {
        const r = el.getBoundingClientRect();
        return !el.closest('nav[aria-label="Sections"]') && r.width > 0 && r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top;
      }).length;
    });
    expect(overlaps).toBe(0);
  });

  test(`choosing an item scrolls there and moves the highlight at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await expect(current(page)).toHaveText("Learn");
    for (const [name, id] of [["Modeling", "modeling"], ["Interview", "method"], ["Learn", "storage"]]) {
      await capsule(page).getByRole("link", { name }).click();
      await expect(page).toHaveURL(new RegExp(`#section-${id}$`));
      await expect(current(page)).toHaveText(name);
      const header = await page.locator("header").evaluate((h) => ((h as HTMLElement).offsetHeight ? h : h.firstElementChild!).getBoundingClientRect().bottom);
      const heading = page.locator(`#section-${id} :is(h2, h3)`).first();
      await expect(heading).toBeInViewport();
      expect((await heading.boundingBox())!.y).toBeGreaterThanOrEqual(header);
      await expect.poll(() => highlightOff(page)).toBeLessThan(2);
    }
  });
}

test("scrolling the home page moves the current item", async ({ page }) => {
  await page.goto("/");
  await expect(current(page)).toHaveText("Learn");
  await page.locator("#section-modeling").evaluate((el) => el.scrollIntoView());
  await expect(current(page)).toHaveText("Modeling");
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await expect(current(page)).toHaveText("Patterns");
  await page.evaluate(() => scrollTo(0, 0));
  await expect(current(page)).toHaveText("Learn");
});

test("the current item follows navigation to a page, the hub and back to a home section", async ({ page }) => {
  await page.goto("/concepts/modeling-method/");
  await expect(current(page)).toHaveText("Modeling");
  await capsule(page).getByRole("link", { name: "Patterns" }).click();
  await expect(page).toHaveURL(/\/patterns\/$/);
  await expect(current(page)).toHaveText("Patterns");
  await capsule(page).getByRole("link", { name: "Interview" }).click();
  await expect(page).toHaveURL(/\/#section-method$/);
  await expect(page.locator("#section-method :is(h2, h3)").first()).toBeInViewport();
  await expect(current(page)).toHaveText("Interview");
});

test("keyboard focus is visible, and reduced motion and reduced transparency are honoured", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/patterns/");
  const link = capsule(page).getByRole("link", { name: "Learn" });
  await link.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  expect(await link.evaluate((a) => getComputedStyle(a).outlineStyle)).not.toBe("none");
  expect(await capsule(page).locator("[data-highlight]").evaluate((el) => getComputedStyle(el).transitionProperty)).toBe("none");
  const header = () => page.locator("header").evaluate((h) => getComputedStyle(h).backdropFilter);
  expect(await header()).toContain("blur");
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
  expect(await header()).toBe("none");
});

test("a modified click opens another tab and leaves the current item here", async ({ page, context }) => {
  await page.goto("/");
  await expect(current(page)).toHaveText("Learn");
  const [other] = await Promise.all([context.waitForEvent("page"), capsule(page).getByRole("link", { name: "Modeling" }).click({ modifiers: ["ControlOrMeta"] })]);
  await other.close();
  await expect(current(page)).toHaveText("Learn");
});

// HD-1, HD-2 (playbook/ux-laws.md): the capsule is centred on the site, the reading block hugs the right edge.
for (const width of [768, 1024, 1440]) {
  test(`sections sit in the middle and the reading block at the right at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/concepts/idempotency-keys/");
    await expect(page.getByRole("banner").getByText(/of \d+ read/)).toBeVisible();
    const at = await page.getByRole("banner").evaluate((header) => {
      const nav = header.querySelector('nav[aria-label="Sections"] > div')!.getBoundingClientRect();
      const reading = [...header.querySelectorAll("[data-reading-track], [data-reading-count], a")].filter((e) => !e.closest("nav") && e.getAttribute("href") !== "/").map((e) => e.getBoundingClientRect()).filter((r) => r.width);
      const page = document.documentElement.clientWidth;
      return { off: (nav.left + nav.right) / 2 - page / 2, gap: page - Math.max(...reading.map((r) => r.right)), blocks: reading.length, sideways: document.documentElement.scrollWidth - page };
    });
    expect(Math.abs(at.off), "capsule off centre").toBeLessThanOrEqual(1);
    expect(at.blocks).toBeGreaterThan(0);
    expect(Math.round(at.gap), "right padding").toBe(24);
    expect(at.sideways).toBe(0);
    await expect(page.getByRole("banner").getByRole("link", { name: /Next/ })).toBeVisible();
  });
}

// HD-3: "Next up" moves in once when it changes, and not at all for a reader who asks for less motion.
for (const [motion, name] of [["no-preference", "next-in"], ["reduce", "none"]] as const) {
  test(`next up animates as ${name} under ${motion}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: motion });
    await page.goto("/concepts/idempotency-keys/");
    const next = page.getByRole("banner").getByRole("link", { name: /Next/ }).locator("[data-next-title]");
    await expect(next).toBeVisible();
    expect(await next.evaluate((e) => getComputedStyle(e).animationName)).toBe(name);
    expect(await next.evaluate((e) => getComputedStyle(e).animationIterationCount)).toBe("1");
  });
}

// What a reader sees of the header glass: content softens through it, text stays readable, the phone header stays short.
// On a phone the glass is [data-site-bar]; the reading links below it scroll with the page (DL-SR2).
import { expect, type Page, test } from "@playwright/test";

const text = (bar: string) => ["a:not(:has(*))", "a span:not(:has(*))", "button", "div > span:not([aria-hidden])"].map((s) => `${bar} ${s}`).join(", ");

// Paint a solid block of one colour behind the header, hide the header's own glyphs, and read back the pixels.
async function behind(page: Page, colour: string) {
  await page.evaluate((fill) => {
    const block = document.getElementById("probe") ?? document.body.appendChild(document.createElement("div"));
    block.id = "probe";
    block.style.cssText = `position:fixed;inset:0 0 auto 0;height:300px;z-index:20;background:${fill}`;
  }, colour);
}

async function samples(page: Page, bar: string) {
  const texts = await page.locator(text(bar)).evaluateAll((els) =>
    els
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ el, r }) => r.width > 1 && r.height > 1 && el.textContent!.trim())
      .map(({ el, r }) => ({ name: el.textContent!.trim(), color: getComputedStyle(el).color, x: r.x, y: r.y, width: r.width, height: r.height })),
  );
  const hide = await page.addStyleTag({ content: "header.glass-bar, header.glass-bar * { color: transparent !important; text-decoration: none !important; transition: none !important }" });
  const shot = (await page.screenshot()).toString("base64");
  await hide.evaluate((el: Element) => el.remove());
  return page.evaluate(
    async ({ shot, texts }) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob());
      const canvas = new OffscreenCanvas(image.width, image.height).getContext("2d", { willReadFrequently: true })!;
      canvas.drawImage(image, 0, 0);
      const dot = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true })!;
      const light = (p: Uint8ClampedArray) => {
        const [r, g, b] = [p[0], p[1], p[2]].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      return texts.map((t) => {
        // Middle of the box only: rounded corners are not behind any glyph.
        const data = canvas.getImageData(t.x + 4, t.y + t.height / 2 - 4, Math.max(t.width - 8, 1), 8).data;
        let worst = 21;
        for (let i = 0; i < data.length; i += 4) {
          const ground = data.slice(i, i + 3);
          dot.fillStyle = `rgb(${ground.join(",")})`;
          dot.fillRect(0, 0, 1, 1);
          dot.fillStyle = t.color;
          dot.fillRect(0, 0, 1, 1);
          const [a, b] = [light(dot.getImageData(0, 0, 1, 1).data), light(ground)];
          worst = Math.min(worst, (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05));
        }
        return { name: t.name, worst };
      });
    },
    { shot, texts },
  );
}

for (const width of [1440, 390]) {
  for (const [theme, worst, best] of [["light", "#000", "#fff"], ["dark", "#fff", "#000"]]) {
    test(`content shows through the header and its text stays readable, ${theme} at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/concepts/iceberg-one-commit/");
      await expect(page.getByRole("banner").getByText(/^1 of/)).toBeVisible();
      await page.goto("/concepts/modeling-method/");
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
      await expect(page.getByRole("banner").getByText(/of \d+ read/)).toBeVisible();
      const corner = async () => {
        const png = (await page.screenshot({ clip: { x: 2, y: 2, width: 1, height: 1 } })).toString("base64");
        return page.evaluate(async (data) => {
          const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
          const c = new OffscreenCanvas(1, 1).getContext("2d")!;
          c.drawImage(image, 0, 0);
          return c.getImageData(0, 0, 1, 1).data[0];
        }, png);
      };
      await behind(page, best);
      const plain = await corner();
      await behind(page, worst);
      expect(Math.abs((await corner()) - plain)).toBeGreaterThanOrEqual(70);
      const phone = width < 640;
      const read = await samples(page, phone ? "[data-site-bar]" : "header.glass-bar");
      expect(read.length).toBeGreaterThanOrEqual(phone ? 6 : 7); // title, Menu, four sections; the reading links too from sm
      expect(read.filter((r) => r.worst < 4.5)).toEqual([]);
    });
  }
}

test("the phone header sticks 76 px or less and keeps every function", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/concepts/iceberg-one-commit/");
  await expect(page.getByRole("banner").getByText(/^1 of/)).toBeVisible();
  await page.goto("/concepts/modeling-method/");
  const header = page.getByRole("banner");
  await expect(header.getByText(/of \d+ read/)).toBeVisible();
  await expect(header.getByRole("link", { name: /Continue/ })).toBeVisible();
  await expect(header.getByRole("link", { name: /Next/ })).toBeVisible();
  await expect(header.getByRole("button", { name: "Menu" })).toBeVisible();
  expect(await header.locator("[data-site-bar]").evaluate((el) => (el as HTMLElement).offsetHeight)).toBeLessThanOrEqual(76);
  const short = await header.locator("a, button").evaluateAll((els) => els.filter((el) => el.getBoundingClientRect().height < 24).length);
  expect(short).toBe(0);
});

test("forced colours give a solid header", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/patterns/");
  expect(await page.locator("header.glass-bar").evaluate((h) => getComputedStyle(h).backdropFilter)).toBe("none");
});

// topic-sprite.svg is drawn from the icon map; `vitest run tests/unit/topic-sprite.test.tsx -u` redraws it.
import { Box } from "lucide-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { brandPaths } from "@/components/icons/brand-paths";
import { topicIconRef, topicIcons } from "@/components/icons/topic-icon";

const inner = (icon: Parameters<typeof createElement>[0]) => renderToStaticMarkup(createElement(icon)).replace(/^<svg[^>]*>|<\/svg>$/g, "");

it("holds every glyph and single-colour mark a topic draws", async () => {
  const symbols = new Map<string, string>([["generic", `<g id="generic">${inner(Box)}</g>`]]);
  for (const [slug, icon] of Object.entries(topicIcons)) {
    if (typeof icon !== "string") symbols.set(slug, `<g id="${slug}">${inner(icon)}</g>`);
    else if (icon in brandPaths) symbols.set(icon, `<path id="${icon}" fill-rule="evenodd" d="${brandPaths[icon as keyof typeof brandPaths][1]}"/>`);
    // Any other mark is its own file, which topicIconRef names.
    else expect(topicIconRef(slug)).toHaveProperty("src");
  }
  const sprite = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">\n${[...symbols.values()].join("\n")}\n</svg>\n`;
  await expect(sprite).toMatchFileSnapshot("../../src/components/icons/topic-sprite.svg");
});

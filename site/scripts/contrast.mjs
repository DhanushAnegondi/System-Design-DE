// WCAG 2.x contrast ratio. Usage: node scripts/contrast.mjs <#rrggbb> [<#rrggbb background, default #ffffff>]
import { pathToFileURL } from "node:url";

function luminance(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`not a #rrggbb colour: ${hex}`);
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  try {
    if (args.length < 1 || args.length > 2) throw new Error("usage: node scripts/contrast.mjs <#rrggbb> [<#rrggbb>]");
    console.log(contrast(args[0], args[1] ?? "#ffffff").toFixed(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}

import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// The site's text sizes (src/styles/theme.css --text-*): unregistered, twMerge reads them as colours and drops one.
const twMerge = extendTailwindMerge({
  extend: { classGroups: { "font-size": [{ text: ["body", "card-title", "display", "h1", "h2", "mono-md", "mono-sm", "mono-xs", "name"] }] } },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

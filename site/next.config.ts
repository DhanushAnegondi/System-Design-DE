import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import createMDX from "@next/mdx";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  // Parallel dev servers each need their own build directory. With a non-default value,
  // `next build` writes the export there instead of out/.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

// next dev adds its distDir to the tsconfig it reads and reformats the file, so a dev slot reads its own.
const slot = process.env.NEXT_DIST_DIR;
if (process.env.NODE_ENV === "development" && slot?.startsWith(".next-")) {
  const tsconfigPath = `tsconfig${slot}.json`;
  const path = join(process.cwd(), tsconfigPath);
  if (!existsSync(path)) writeFileSync(path, '{ "extends": "./tsconfig.json" }');
  nextConfig.typescript = { ...nextConfig.typescript, tsconfigPath };
}

// Turbopack takes plugins by name only, and the loader resolves them from the MDX file's folder,
// so the path is absolute.
const withMDX = createMDX({
  // remark-gfm: without it a pipe table in MDX reaches the page as raw text.
  options: { remarkPlugins: ["remark-gfm", join(process.cwd(), "mdx", "remark-collect-cites.mjs")] },
});

export default withMDX(nextConfig);

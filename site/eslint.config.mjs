import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    ".next-w*/**",
    ".next-slot*/**",
    ".production-build-*/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Written by npm run gen:types, site_data.py and gen:lab.
    "src/generated/**",
  ]),
]);

export default eslintConfig;

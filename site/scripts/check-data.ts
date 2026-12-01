// npm run check:data -- [data folder = src/generated] [trace schema = <data folder>/trace.schema.json]
// The site's own build-time parse, without a build. The npm script passes --conditions=react-server for "server-only".
import { registerHooks } from "node:module";

// Node runs the TypeScript itself but wants file extensions; the site's imports leave ".ts" off.
registerHooks({
  resolve(specifier, context, next) {
    const bare = specifier.startsWith(".") && context.parentURL?.endsWith(".ts") && !/\.\w+$/.test(specifier);
    return next(bare ? `${specifier}.ts` : specifier, context);
  },
});

async function main() {
  // Loaded after the hook is in place; the URL keeps tsc from asking for allowImportingTsExtensions.
  const load = async (file: string) => import(new URL(`../src/lib/${file}.ts`, import.meta.url).href);
  const { loadTraces, GENERATED }: typeof import("../src/lib/trace/load") = await load("trace/load");
  const { loadCards }: typeof import("../src/lib/sources/load") = await load("sources/load");
  const [dir = GENERATED, schemaPath] = process.argv.slice(2);
  const traces = loadTraces(dir, schemaPath);
  console.log(`check:data ok: ${traces.length} traces, ${loadCards(dir).length} cards in ${dir}`);
}

main().catch((error: Error) => {
  console.error(`check:data failed\n${error.message}`);
  process.exitCode = 1;
});

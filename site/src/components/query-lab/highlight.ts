// SQL highlighter of the worksheet, from the atlas (components/querylab/sql.ts). Shiki loads on first use only;
// the colours are --qs-* variables set in query-lab.css.
type Highlighter = { codeToHtml: (code: string, o: { lang: string; theme: string }) => string };
let promise: Promise<Highlighter> | null = null;

function get(): Promise<Highlighter> {
  promise ??= (async () => {
    const [core, engine, lang] = await Promise.all([import("shiki/core"), import("shiki/engine/javascript"), import("shiki/langs/sql.mjs")]);
    const theme = core.createCssVariablesTheme({ name: "site-css", variablePrefix: "--qs-", variableDefaults: {}, fontStyle: true });
    return core.createHighlighterCore({ themes: [theme], langs: [lang.default], engine: engine.createJavaScriptRegexEngine() });
  })();
  return promise;
}

/** Highlighted `<pre><code>` with one `.line` span per line. */
export const highlight = async (code: string) => (await get()).codeToHtml(code, { lang: "sql", theme: "site-css" });

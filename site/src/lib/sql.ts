// Quoted and dollar-quoted text is matched first, so a comment marker inside it survives.
// PostgreSQL E'...' strings also escape with a backslash, so they are tried before ordinary quotes.
const token = /((?<![\w$])[eE]'(?:\\[\s\S]|''|[^'\\])*'|'(?:[^']|'')*'|"(?:[^"]|"")*"|(\$(?:[A-Za-z_]\w*)?\$)[\s\S]*?\2)|--[^\n]*|\/\*/g;
const gone = "\u0000";

/** Where the block comment opened just before `from` ends. PostgreSQL block comments nest. */
function blockEnd(sql: string, from: number) {
  const marks = /\/\*|\*\//g;
  marks.lastIndex = from;
  let depth = 1;
  for (let m = marks.exec(sql); m; m = marks.exec(sql)) {
    depth += m[0] === "/*" ? 1 : -1;
    if (!depth) return marks.lastIndex;
  }
  return sql.length;
}

/** SQL as the site shows it. The committed files and captures keep their comments. */
export function stripSqlComments(sql: string) {
  let marked = "";
  let done = 0;
  // exec, not matchAll: the scan resumes after a whole comment, so a quote inside one is never read.
  token.lastIndex = 0;
  for (let m = token.exec(sql); m; m = token.exec(sql)) {
    if (m[1]) continue;
    marked += sql.slice(done, m.index) + gone;
    done = m[0] === "/*" ? blockEnd(sql, token.lastIndex) : token.lastIndex;
    token.lastIndex = done;
  }
  return (marked + sql.slice(done))
    .split("\n")
    .flatMap((line) => {
      if (!line.includes(gone)) return [line];
      // A comment between two words leaves a space. A line that held only a comment goes; blank lines stay.
      const kept = line.split(gone).reduce((a, b) => a + (/\S$/.test(a) && /^\S/.test(b) ? " " : "") + b).trimEnd();
      return kept ? [kept] : [];
    })
    .join("\n");
}

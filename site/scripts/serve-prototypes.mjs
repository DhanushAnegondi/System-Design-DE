// Read-only static server over components/prototypes/ so their computed styles can be read in a real page.
import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("../../components/prototypes", import.meta.url)));
const port = Number(process.env.PORT || 4320);
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".pdf": "application/pdf",
};

createServer((req, res) => {
  const fail = (status) => res.writeHead(status).end();
  if (req.method !== "GET" && req.method !== "HEAD") return fail(405);
  let file;
  try {
    file = join(root, decodeURIComponent(new URL(req.url, "http://localhost").pathname));
    if (!file.startsWith(root + sep) || !statSync(file).isFile()) return fail(404);
  } catch {
    return fail(404);
  }
  res.writeHead(200, { "content-type": types[extname(file).toLowerCase()] ?? "application/octet-stream" });
  if (req.method === "HEAD") return res.end();
  createReadStream(file).pipe(res);
}).listen(port, "127.0.0.1", () => console.log(`prototypes (read-only) on http://localhost:${port}/`));

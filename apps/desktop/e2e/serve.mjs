// Serves the static export with a content security policy close to the desktop app's
// (Tauri adds hashes for Next.js's inline scripts, so this does the same).
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";

const root = new URL("../out/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".txt": "text/plain" };
const { csp } = JSON.parse(await readFile(new URL("../src-tauri/tauri.conf.json", import.meta.url))).app.security;

createServer(async (request, response) => {
  const path = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
  try {
    const file = join(root, normalize(path === "/" ? "index.html" : path));
    if (!file.startsWith(normalize(root))) throw new Error("outside root");
    const body = await readFile(file);
    const headers = { "Content-Type": types[extname(file)] ?? "application/octet-stream" };
    if (extname(file) === ".html") {
      const hashes = [...body.toString().matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(
        ([, code]) => `'sha256-${createHash("sha256").update(code).digest("base64")}'`,
      );
      headers["Content-Security-Policy"] = `${csp}; script-src 'self' ${hashes.join(" ")}`;
    }
    response.writeHead(200, headers).end(body);
  } catch {
    response.writeHead(404).end();
  }
}).listen(Number(process.env.PORT ?? 1420));

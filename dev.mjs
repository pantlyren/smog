// Dev server: serves static files and reloads the page when a file changes.
// Uses only Node built-ins.
import { createServer } from "node:http";
import { readFile, watch } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const ROOT = import.meta.dirname;
const PORT = Number(process.env.PORT) || 8000;

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".xml": "application/xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
  ".glb": "model/gltf-binary",
  ".ktx2": "image/ktx2",
};

const RELOAD_SNIPPET =
  `<script>new EventSource("/__reload").onmessage = () => location.reload();</script>`;

const clients = new Set();

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);

  if (path === "/__reload") {
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
    res.write(": connected\n\n");
    clients.add(res);
    req.on("close", () => clients.delete(res));
    return;
  }

  const file = normalize(join(ROOT, path.endsWith("/") ? path + "index.html" : path));
  if (!file.startsWith(ROOT)) return void res.writeHead(403).end();

  try {
    let body = await readFile(file);
    const ext = extname(file);
    if (ext === ".html") body = body.toString().replace("</body>", RELOAD_SNIPPET + "</body>");
    res.writeHead(200, { "content-type": TYPES[ext] ?? "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(PORT, () => console.log(`dev server: http://localhost:${PORT}`));

// Watch the project, but skip node_modules. Debounce so one save is one reload.
let timer;
for await (const { filename } of watch(ROOT, { recursive: true })) {
  if (!filename || filename.startsWith("node_modules")) continue;
  clearTimeout(timer);
  timer = setTimeout(() => {
    console.log(`changed: ${filename}`);
    for (const c of clients) c.write("data: reload\n\n");
  }, 50);
}

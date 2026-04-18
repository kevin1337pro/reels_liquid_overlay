import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";

const port = Number(process.env.PORT) || 4173;
const rootDir = process.cwd();

const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon"
};

function resolvePath(urlPath) {
  const decoded = decodeURIComponent(urlPath.split("?")[0]);
  const target = decoded === "/" ? "/index.html" : decoded;
  const normalized = path.normalize(target).replace(/^[/\\]+/, "");
  const resolved = path.resolve(rootDir, normalized);
  return resolved.startsWith(rootDir) ? resolved : path.join(rootDir, "index.html");
}

function send(res, statusCode, data, contentType = "text/plain; charset=utf-8") {
  res.writeHead(statusCode, { "Content-Type": contentType });
  res.end(data);
}

const server = createServer(async (req, res) => {
  if (!req.url) {
    send(res, 400, "Bad Request");
    return;
  }

  try {
    let filePath = resolvePath(req.url);
    let fileStat = await stat(filePath).catch(() => null);

    if (fileStat?.isDirectory()) {
      filePath = path.join(filePath, "index.html");
      fileStat = await stat(filePath).catch(() => null);
    }

    if (!fileStat) {
      send(res, 404, "Not Found");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = mimeTypes[ext] || "application/octet-stream";
    const buffer = await readFile(filePath);
    send(res, 200, buffer, contentType);
  } catch (error) {
    send(res, 500, `Internal Server Error\n${error.message}`);
  }
});

server.listen(port, () => {
  console.log(`Liquid Reels Overlay dev server running on http://localhost:${port}`);
});

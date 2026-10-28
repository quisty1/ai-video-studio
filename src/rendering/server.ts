import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { safeFile } from "../core/files.js";

/** Only the source video and assets are exposed, on loopback behind a per-run token. */
export async function startMediaServer(input: string) {
  const token = randomUUID();
  const server = createServer(async (req, res) => {
    try {
      if (req.method !== "GET" && req.method !== "HEAD") {
        res.writeHead(405).end();
        return;
      }
      const pathname = decodeURIComponent(
        new URL(req.url ?? "", "http://localhost").pathname,
      );
      const prefix = `/${token}/`;
      if (!pathname.startsWith(prefix)) {
        res.writeHead(404).end();
        return;
      }
      const relative = pathname.slice(prefix.length);
      if (relative !== "video.mp4" && !relative.startsWith("assets/")) {
        res.writeHead(404).end();
        return;
      }
      if (
        relative.split(/[\\/]/).some((s) => s === ".." || s === ".") ||
        relative.includes("\\")
      ) {
        res.writeHead(404).end();
        return;
      }
      const file =
        relative === "video.mp4"
          ? await safeFile(input, relative)
          : await safeFile(path.join(input, "assets"), relative.slice(7));
      const info = await stat(file);
      if (!info.isFile()) throw new Error("Not a file");
      const types: Record<string, string> = {
        ".mp4": "video/mp4",
        ".mov": "video/quicktime",
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".webp": "image/webp",
        ".svg": "image/svg+xml",
      };
      res.setHeader(
        "Content-Type",
        types[path.extname(file).toLowerCase()] ?? "application/octet-stream",
      );
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Accept-Ranges", "bytes");
      let start = 0,
        end = info.size - 1;
      const range = req.headers.range;
      if (range) {
        const m = /^bytes=(\d*)-(\d*)$/.exec(range);
        if (!m || (!m[1] && !m[2])) {
          res.writeHead(416, { "Content-Range": `bytes */${info.size}` }).end();
          return;
        }
        if (!m[1]) start = Math.max(0, info.size - Number(m[2]));
        else {
          start = Number(m[1]);
          if (m[2]) end = Math.min(end, Number(m[2]));
        }
        if (
          start > end ||
          start >= info.size ||
          !Number.isSafeInteger(start) ||
          !Number.isSafeInteger(end)
        ) {
          res.writeHead(416, { "Content-Range": `bytes */${info.size}` }).end();
          return;
        }
        res.statusCode = 206;
        res.setHeader("Content-Range", `bytes ${start}-${end}/${info.size}`);
      }
      res.setHeader("Content-Length", end - start + 1);
      if (req.method === "HEAD") {
        res.end();
        return;
      }
      const stream = createReadStream(file, { start, end });
      stream.on("error", () => res.destroy());
      res.on("close", () => stream.destroy());
      stream.pipe(res);
    } catch {
      if (!res.headersSent) res.writeHead(404);
      res.end();
    }
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("No media server port");
  return {
    url: `http://127.0.0.1:${address.port}/${token}/`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
        server.closeAllConnections();
      }),
  };
}

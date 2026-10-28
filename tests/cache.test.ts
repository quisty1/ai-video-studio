import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm, mkdir, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { startMediaServer } from "../src/rendering/server.js";
import { sceneCacheKey } from "../src/rendering/cache.js";

test("local server serves exact ranges, HEAD and rejects traversal/symlink escapes", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "video-studio-"));
  await writeFile(path.join(dir, "video.mp4"), "0123456789");
  await mkdir(path.join(dir, "assets"));
  await symlink("/etc/hosts", path.join(dir, "assets", "leak"));
  const server = await startMediaServer(dir);
  try {
    const response = await fetch(server.url + "video.mp4", {
      headers: { Range: "bytes=2-5" },
    });
    assert.equal(response.status, 206);
    assert.equal(await response.text(), "2345");
    assert.equal(response.headers.get("content-range"), "bytes 2-5/10");
    const suffix = await fetch(server.url + "video.mp4", {
      headers: { Range: "bytes=-2" },
    });
    assert.equal(await suffix.text(), "89");
    assert.equal(
      (
        await fetch(server.url + "video.mp4", {
          headers: { Range: "bytes=99-100" },
        })
      ).status,
      416,
    );
    assert.equal(
      (await fetch(server.url + "video.mp4", { method: "HEAD" })).headers.get(
        "content-length",
      ),
      "10",
    );
    assert.equal((await fetch(server.url + "assets/leak")).status, 404);
    assert.equal((await fetch(server.url + "script.txt")).status, 404);
    await writeFile(path.join(dir, "script.txt"), "PRIVATE SCRIPT");
    assert.equal(
      (await fetch(server.url + "assets/%2e%2e%2fscript.txt")).status,
      404,
    );
  } finally {
    await server.close();
    await rm(dir, { recursive: true, force: true });
  }
});
test("render cache changes with source, visuals, style and profile", () => {
  const x = {
    scene: { id: "a", heading: "Hello" },
    videoHash: "v",
    assetsHash: "a",
    codeHash: "c",
    style: { accent: "green" },
    export: { fps: 30 },
    preview: false,
  };
  const key = sceneCacheKey(x);
  assert.equal(sceneCacheKey({ ...x }), key);
  for (const changed of [
    { videoHash: "new" },
    { scene: { id: "a", heading: "Changed" } },
    { style: { accent: "blue" } },
    { preview: true },
    { codeHash: "changed" },
  ])
    assert.notEqual(sceneCacheKey({ ...x, ...changed }), key);
});

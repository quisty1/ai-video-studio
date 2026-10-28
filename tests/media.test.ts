import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, readFile, rm, access } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { extractAudio } from "../src/pipeline/media.js";

test("failed audio extraction never overwrites a previously complete cached file", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "studio-audio-"));
  const target = path.join(dir, "audio.wav");
  try {
    await writeFile(target, "COMPLETE");
    await assert.rejects(() =>
      extractAudio(path.join(dir, "missing.mp4"), target),
    );
    assert.equal(await readFile(target, "utf8"), "COMPLETE");
    await assert.rejects(() => access(target + ".partial.wav"));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

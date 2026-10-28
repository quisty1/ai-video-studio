import path from "node:path";
import assert from "node:assert/strict";
import {
  ROOT,
  loadConfig,
  readJson,
  json,
  withLessonLock,
} from "../src/core/files.js";
import { creativeSchema, type Analysis } from "../src/core/schema.js";
import { compilePlan } from "../src/pipeline/storyboard.js";
import { renderLesson } from "../src/rendering/render.js";

await withLessonLock("smoke-test", async () => {
  const config = await loadConfig();
  const out = path.join(ROOT, "output/smoke-test");
  const a = await readJson<Analysis>(path.join(out, "analysis.json"));
  const p = creativeSchema.parse(
    await readJson(path.join(out, "creative-plan.json")),
  );
  p.scenes[0]!.heading = "Интерфейс из компонентов";
  try {
    const changed = await renderLesson(compilePlan(p, a, config), config);
    assert.equal(changed.stats.rendered, 1);
    assert.equal(changed.stats.cached, 6);
    await json(path.join(out, "cache-check.json"), {
      passed: true,
      changedSceneRender: changed.stats,
      at: new Date().toISOString(),
    });
  } finally {
    const original = creativeSchema.parse(
      await readJson(path.join(out, "creative-plan.json")),
    );
    await renderLesson(compilePlan(original, a, config), config);
  }
});

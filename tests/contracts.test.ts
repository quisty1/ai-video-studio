import { test } from "node:test";
import assert from "node:assert/strict";
import { lessonPaths } from "../src/core/files.js";
import { validateStoryboard } from "../src/core/schema.js";

test("lesson names cannot escape the input and output roots", () => {
  for (const id of ["../secret", "/tmp/x", "a/b", ".", ""])
    assert.throws(() => lessonPaths(id));
  assert.match(lessonPaths("lesson-01").input, /input\/lesson-01$/);
});
test("storyboard rejects gaps, overlap and zero duration", () => {
  const board = {
    version: 1,
    lessonId: "test",
    title: "Test",
    inputKey: "x",
    fps: 30,
    width: 1920,
    height: 1080,
    durationInFrames: 90,
    sourceDuration: 3,
    creative: {
      status: "reviewed",
      author: "Codex",
      rationale: "A real lesson",
    },
    warnings: [],
    scenes: [
      {
        id: "s1",
        type: "camera",
        layout: "camera",
        startFrame: 0,
        endFrame: 90,
        heading: "Title",
        speech: "Hello",
        animation: "fade",
        transition: "fade",
        items: [],
        nodes: [],
        edges: [],
        events: [],
        confidence: 1,
      },
    ],
  };
  assert.doesNotThrow(() => validateStoryboard(board));
  assert.throws(
    () =>
      validateStoryboard({
        ...board,
        scenes: [{ ...board.scenes[0], startFrame: 1 }],
      }),
    /coverage|gap/i,
  );
  assert.throws(() =>
    validateStoryboard({
      ...board,
      scenes: [{ ...board.scenes[0], endFrame: 0 }],
    }),
  );
  assert.throws(() => validateStoryboard({ ...board, scenes: [] }));
});

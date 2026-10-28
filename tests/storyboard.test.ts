import { test } from "node:test";
import assert from "node:assert/strict";
import { compilePlan } from "../src/pipeline/storyboard.js";
import {
  configSchema,
  creativeSchema,
  type Analysis,
} from "../src/core/schema.js";
import { readFileSync } from "node:fs";
const config = configSchema.parse(
  JSON.parse(readFileSync("config/studio.json", "utf8")),
);
const analysis: Analysis = {
  version: 1,
  lessonId: "test",
  inputKey: "key",
  videoHash: "v",
  scriptHash: "s",
  media: {
    duration: 6,
    width: 1920,
    height: 1080,
    fps: 30,
    audioCodec: "aac",
    audioDuration: 6,
    audioStart: 0,
    videoStart: 0,
    sampleRate: 48000,
    channels: 1,
  },
  words: [
    { text: "Hello", start: 0.5, end: 1, probability: 1 },
    { text: "page", start: 3, end: 4, probability: 1 },
  ],
  blocks: [
    {
      id: "b001",
      text: "Hello page",
      start: 0.5,
      end: 4,
      confidence: 1,
      matchedWords: 2,
      wordStart: 0,
      wordEnd: 2,
    },
  ],
  warnings: [],
};
const plan = () =>
  creativeSchema.parse({
    version: 1,
    inputKey: "key",
    title: "Test",
    creative: { status: "reviewed", author: "Codex", rationale: "Explanation" },
    scenes: [
      {
        id: "intro",
        type: "intro",
        layout: "full",
        heading: "Hello",
        anchor: { blockId: "b001", quote: "Hello" },
      },
      {
        id: "page",
        type: "text",
        layout: "right",
        heading: "Page",
        anchor: { blockId: "b001", quote: "page" },
      },
    ],
  });
test("phrase anchors compile to gapless global frames, preserving pre-roll", () => {
  const board = compilePlan(plan(), analysis, config);
  assert.deepEqual(
    board.scenes.map((s) => [s.startFrame, s.endFrame]),
    [
      [0, 15],
      [15, 90],
      [90, 180],
    ],
  );
  assert.equal(board.scenes[0]!.type, "camera");
  assert.equal(board.durationInFrames, 180);
});
test("unreviewed or stale creative plans cannot render", () => {
  const p = plan();
  p.creative.status = "draft";
  assert.throws(() => compilePlan(p, analysis, config), /review/i);
  p.creative.status = "reviewed";
  p.inputKey = "old";
  assert.throws(() => compilePlan(p, analysis, config), /stale|changed/i);
});
test("unknown phrase safely falls back to camera with a recorded warning", () => {
  const p = plan();
  p.scenes = p.scenes.slice(0, 1);
  p.scenes[0]!.anchor.quote = "missing";
  const b = compilePlan(p, analysis, config);
  assert.equal(b.scenes[0]!.type, "camera");
  assert.ok(b.warnings.some((w) => /anchor/i.test(w)));
});
test("out of order creative anchors fail instead of reordering speech", () => {
  const p = plan();
  [p.scenes[0]!.anchor, p.scenes[1]!.anchor] = [
    p.scenes[1]!.anchor,
    p.scenes[0]!.anchor,
  ];
  assert.throws(() => compilePlan(p, analysis, config), /order/i);
});

test("actual speech blocks can anchor additions absent from the script", () => {
  const p = plan();
  p.scenes = p.scenes.slice(0, 1);
  p.scenes[0]!.anchor = { blockId: "r001", quote: "page", occurrence: 0 };
  const b = compilePlan(
    p,
    { ...analysis, speechBlocks: [{ ...analysis.blocks[0]!, id: "r001" }] },
    config,
  );
  assert.equal(b.scenes.at(-1)!.startFrame, 90);
});

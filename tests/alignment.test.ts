import { test } from "node:test";
import assert from "node:assert/strict";
import {
  alignScript,
  findCue,
  parseWhisper,
} from "../src/transcription/alignment.js";

const words = "Hello components form a page Now components update the page"
  .split(" ")
  .map((text, i) => ({ text, start: i, end: i + 0.8, probability: 0.95 }));
test("repeated phrases match later paragraphs monotonically", () => {
  const blocks = alignScript(
    "Hello components form a page.\n\nNow components update the page.",
    words,
    11,
  );
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0]!.start, 0);
  assert.equal(blocks[1]!.start, 5);
  assert.ok(blocks.every((b) => b.confidence > 0.8));
  assert.equal(findCue(words, "components", 1)?.start, 6);
});
test("unspoken paragraphs remain uncertain, without fabricated precise matches", () => {
  const blocks = alignScript(
    "Hello components form a page.\n\nEntirely missing banana story.\n\nNow components update the page.",
    words,
    11,
  );
  assert.equal(blocks[1]!.confidence, 0);
  assert.equal(blocks[1]!.matchedWords, 0);
  assert.equal(findCue(words, "unspoken banana"), null);
});
test("Russian normalization matches punctuation and ё", () => {
  const words = [
    { text: "Всё,", start: 1, end: 2, probability: 1 },
    { text: "работает.", start: 2, end: 3, probability: 1 },
  ];
  assert.equal(alignScript("Все работает!", words, 4)[0]!.confidence, 1);
});
test("whisper segments retain estimated timing provenance and skip special tokens", () => {
  const words = parseWhisper(
    {
      transcription: [
        {
          offsets: { from: 1000, to: 3000 },
          text: " Hello world",
          tokens: [
            { text: "[_BEG_]", offsets: { from: 0, to: 0 } },
            { text: " Hello", p: 0.9, offsets: { from: 1000, to: 1900 } },
            { text: " world", p: 0.8, offsets: { from: 1900, to: 3000 } },
          ],
        },
      ],
    },
    4,
  );
  assert.equal(words.length, 2);
  assert.equal(words[0]!.start, 1);
  assert.equal(words[1]!.end, 3);
});

import path from "node:path";
import { mkdir, access } from "node:fs/promises";
import assert from "node:assert/strict";
import {
  ROOT,
  atomic,
  json,
  loadConfig,
  withLessonLock,
} from "../src/core/files.js";
import { run } from "../src/core/process.js";
import { prepare } from "../src/pipeline/prepare.js";

const id = "speech-ru-test";
const input = path.join(ROOT, "input", id);
const cache = path.join(ROOT, ".cache", id);
await mkdir(input, { recursive: true });
await mkdir(cache, { recursive: true });
const script =
  "Сегодня мы собираем страницу из небольших компонентов.\n\nЗаголовок объясняет тему. Карточка объединяет информацию. Кнопка запускает действие.\n\nСначала создайте компонент. Затем добавьте его на страницу. В конце проверьте результат.";
await atomic(path.join(input, "script.txt"), script);
try {
  await access(path.join(input, "video.mp4"));
} catch {
  await run("say", [
    "-v",
    "Milena",
    "-r",
    "160",
    "-f",
    path.join(input, "script.txt"),
    "-o",
    path.join(cache, "speech.aiff"),
  ]);
  await run("ffmpeg", [
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-i",
    "testsrc2=size=640x360:rate=30",
    "-i",
    path.join(cache, "speech.aiff"),
    "-shortest",
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
    "-crf",
    "28",
    "-c:a",
    "aac",
    path.join(input, "video.mp4"),
  ]);
}
await withLessonLock(id, async () => {
  const config = await loadConfig();
  config.transcription.language = "ru";
  const a = await prepare(id, config);
  assert.equal(a.blocks.length, 3);
  assert.ok(a.blocks.every((b) => b.confidence > 0.7));
  await json(path.join(ROOT, "output", id, "asr-check.json"), {
    passed: true,
    words: a.words.length,
    blocks: a.blocks.map((b) => ({
      id: b.id,
      confidence: b.confidence,
      start: b.start,
      end: b.end,
    })),
    text: a.words.map((w) => w.text).join(" "),
  });
  await atomic(
    path.join(ROOT, "docs/russian-ASR-check.md"),
    `# Проверка русской речи\n\n${new Date().toISOString()}\n\nЛокальная синтетическая речь macOS Milena; не запись пользователя.\nWhisper base, ru, Metal. Длительность ${a.media.duration.toFixed(3)} с; ${a.words.length} слов.\nДоли сопоставленных слов блоков: ${a.blocks.map((b) => b.confidence.toFixed(2)).join(", ")}.\n\nРаспознано:\n${a.words.map((w) => w.text).join(" ")}\n`,
  );
  console.log("Русская речь: ASR и автоматическое сопоставление проверены.");
});

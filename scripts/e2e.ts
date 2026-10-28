import path from "node:path";
import assert from "node:assert/strict";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  ROOT,
  loadConfig,
  json,
  atomic,
  withLessonLock,
} from "../src/core/files.js";
import { creativeSchema } from "../src/core/schema.js";
import { prepare } from "../src/pipeline/prepare.js";
import { compilePlan } from "../src/pipeline/storyboard.js";
import { renderLesson } from "../src/rendering/render.js";
import { createFixture } from "./create-fixture.js";

await createFixture();
await withLessonLock("smoke-test", async () => {
  const config = await loadConfig();
  const a = await prepare("smoke-test", config);
  assert.equal(a.blocks.length, 7);
  assert.ok(
    a.blocks.every((b) => b.confidence >= 0.7),
    "Real ASR must match the known fixture",
  );
  // The code shown in the video is executed here, not falsely labelled as a working example.
  const code =
    'function Button() {\n  return React.createElement("button", null, "Start");\n}\nconst element = Button();';
  assert.equal(
    renderToStaticMarkup(vm.runInNewContext(code + "\nelement;", { React })),
    "<button>Start</button>",
  );
  const plan = creativeSchema.parse({
    version: 1,
    inputKey: a.inputKey,
    title: "Компоненты: от блоков к интерфейсу",
    creative: {
      status: "reviewed",
      author: "Codex — authored integration fixture",
      rationale:
        "The spoken fixture introduces components, their roles, a live color demonstration, executed code, ordered steps and a comparison. Graphics use Russian beginner-friendly labels. Test pattern occupies reserved camera regions and does not represent a real presenter.",
    },
    scenes: [
      {
        id: "intro",
        type: "intro",
        layout: "right",
        heading: "Интерфейс\nиз простых частей",
        body: "У каждого компонента — своя задача.",
        animation: "rise",
        anchor: { blockId: "b001", quote: "Welcome to our lesson" },
      },
      {
        id: "blocks",
        type: "diagram",
        layout: "full",
        heading: "Три блока — одна страница",
        nodes: [
          { id: "header", label: "Заголовок" },
          { id: "card", label: "Карточка" },
          { id: "button", label: "Кнопка" },
        ],
        edges: [
          { from: "header", to: "card" },
          { from: "card", to: "button" },
        ],
        animation: "draw",
        anchor: { blockId: "b002", quote: "Think of three blocks" },
        events: [
          { cue: "A header", target: 0, action: "reveal" },
          { cue: "A card", target: 1, action: "reveal" },
          { cue: "A button", target: 2, action: "reveal" },
        ],
      },
      {
        id: "color",
        type: "demo",
        layout: "left",
        heading: "Меняем цвет.\nСохраняем смысл.",
        body: "Работающая анимация CSS-цвета; иллюстрация, а не запись приложения.",
        demo: "color",
        animation: "fade",
        anchor: { blockId: "b003", quote: "Now look at this example" },
      },
      {
        id: "code",
        type: "code",
        layout: "full",
        heading: "Функция создаёт описание кнопки",
        code: {
          language: "javascript",
          source: code,
          label: "button.js · данные для UI",
          verified: true,
        },
        anchor: { blockId: "b004", quote: "Here is the code" },
        events: [
          { cue: "small function", target: 0, action: "highlight" },
          { cue: "returns a button element", target: 1, action: "highlight" },
        ],
      },
      {
        id: "steps",
        type: "steps",
        layout: "right",
        heading: "От идеи к результату",
        animation: "rise",
        items: [
          { label: "Создать компонент" },
          { label: "Добавить на страницу" },
          { label: "Проверить результат" },
        ],
        anchor: { blockId: "b005", quote: "Follow these steps" },
        events: [
          { cue: "First create", target: 0, action: "reveal" },
          { cue: "Then add", target: 1, action: "reveal" },
          { cue: "Finally check", target: 2, action: "reveal" },
        ],
      },
      {
        id: "compare",
        type: "comparison",
        layout: "full",
        heading: "Размер определяет удобство",
        items: [
          {
            label: "Одна длинная страница",
            detail: "Труднее менять отдельные части.",
          },
          {
            label: "Небольшие компоненты",
            detail: "Проще обновлять и использовать снова.",
          },
        ],
        animation: "scale",
        anchor: { blockId: "b006", quote: "Compare the two approaches" },
      },
      {
        id: "summary",
        type: "summary",
        layout: "split",
        heading: "Главное о компонентах",
        items: [
          { label: "Маленькие строительные блоки" },
          { label: "Вместе — понятный интерфейс" },
        ],
        animation: "fade",
        anchor: { blockId: "b007", quote: "Remember the main idea" },
      },
    ],
  });
  const out = path.join(ROOT, "output/smoke-test");
  await json(path.join(out, "creative-plan.json"), plan);
  const board = compilePlan(plan, a, config);
  await json(path.join(out, "storyboard.json"), board);
  assert.ok(
    board.scenes.every((s) => s.type !== "camera"),
    "All known fixture anchors must resolve",
  );
  const result = await renderLesson(
    board,
    config,
    process.argv.includes("--preview"),
  );
  assert.equal(
    result.quality.video.frames,
    Math.ceil(a.media.duration * config.export.fps),
  );
  assert.equal(result.quality.audio.sampleExact, true);
  await atomic(
    path.join(ROOT, "docs/verification-latest.md"),
    `# Сквозная проверка\n\n${new Date().toISOString()}\n\nИсточник — синтетическая речь macOS Samantha и FFmpeg testsrc2, ${a.media.duration.toFixed(3)} с.\nРеальный локальный Whisper: ${a.words.length} слов, ${a.blocks.length} блоков; уверенность сопоставления: ${a.blocks.map((b) => b.confidence.toFixed(2)).join(", ")}.\n\nНастоящий Remotion render: ${board.scenes.length} типов сцен, ${result.quality.video.width}×${result.quality.video.height}, ${result.quality.video.fps} FPS, ${result.quality.video.frames} кадров.\nДекодирование MP4 успешно. PCM идентичен исходному: ${result.quality.audio.sampleExact}.\nКэш: ${result.stats.cached}, отрендерено: ${result.stats.rendered}. Время: ${result.stats.seconds.toFixed(1)} с.\n\nПолная проверка с настоящей камерой, русскоязычной записью и уроком на 20 минут пока не выполнена.\n`,
  );
});

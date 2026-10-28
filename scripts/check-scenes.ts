import path from "node:path";
import { mkdir } from "node:fs/promises";
import { bundle } from "@remotion/bundler";
import {
  openBrowser,
  selectComposition,
  renderStill,
} from "@remotion/renderer";
import { ROOT, loadConfig, readJson, json } from "../src/core/files.js";
import {
  sceneTypes,
  validateStoryboard,
  sceneContent,
  type Storyboard,
} from "../src/core/schema.js";
import { startMediaServer } from "../src/rendering/server.js";
import { run } from "../src/core/process.js";

const config = await loadConfig();
const original = await readJson<Storyboard>(
  path.join(ROOT, "output/smoke-test/storyboard.json"),
);
const input = path.join(ROOT, "input/smoke-test");
await mkdir(path.join(input, "assets"), { recursive: true });
await run("ffmpeg", [
  "-hide_banner",
  "-loglevel",
  "error",
  "-y",
  "-f",
  "lavfi",
  "-i",
  "color=c=0x78b7ff:s=640x360",
  "-frames:v",
  "1",
  path.join(input, "assets/check.png"),
]);
const scenes = sceneTypes.map((type, i) => ({
  ...sceneContent.parse({
    id: `check-${type}`,
    type,
    layout: type === "camera" ? "camera" : type === "split" ? "split" : "full",
    heading:
      type === "steps"
        ? "Шесть действий без переполнения"
        : `Проверка сцены: ${type}`,
    body: "Крупный текст, спокойная анимация и единый стиль курса.",
    items:
      type === "steps"
        ? Array.from({ length: 6 }, (_, j) => ({
            label: `Действие ${j + 1}`,
            detail: "Понятное пояснение",
          }))
        : [
            { label: "До изменений", detail: "Описание первого подхода" },
            { label: "После изменений", detail: "Описание второго подхода" },
          ],
    nodes: Array.from({ length: 6 }, (_, j) => ({
      id: `n${j}`,
      label: `Блок ${j + 1}`,
    })),
    edges: [
      { from: "n0", to: "n1" },
      { from: "n1", to: "n2" },
      { from: "n2", to: "n5" },
    ],
    code: {
      language: "javascript",
      source: "const value = 2 + 2;\nconsole.log(value);",
      label: "Проверенный пример",
      verified: true,
    },
    media: {
      path: "assets/check.png",
      kind: "image",
      caption: "Созданная локально тестовая заливка",
    },
    demo: "components",
  }),
  startFrame: i * 90,
  endFrame: (i + 1) * 90,
  speech: "Test",
  confidence: 1,
  events: [],
}));
const board = validateStoryboard({
  ...original,
  scenes,
  durationInFrames: scenes.length * 90,
  sourceDuration: scenes.length * 3,
});
const server = await startMediaServer(input);
let browser: Awaited<ReturnType<typeof openBrowser>> | undefined;
const out = path.join(ROOT, "output/library-checks");
await mkdir(out, { recursive: true });
try {
  browser = await openBrowser("chrome");
  const serveUrl = await bundle({
    entryPoint: path.join(ROOT, "src/remotion/index.tsx"),
  });
  const inputProps = {
    board,
    style: config.style,
    sourceUrl: server.url + "video.mp4",
    assetsBaseUrl: server.url,
    previewAudio: false,
  };
  const composition = await selectComposition({
    serveUrl,
    id: "Lesson",
    inputProps,
    puppeteerInstance: browser,
  });
  for (const scene of scenes) {
    console.log(`Проверка ${scene.type}`);
    await renderStill({
      serveUrl,
      composition,
      inputProps,
      puppeteerInstance: browser,
      frame: scene.startFrame + 60,
      output: path.join(out, `${scene.type}.png`),
      scale: 0.5,
    });
  }
  await json(path.join(out, "result.json"), {
    passed: true,
    types: sceneTypes,
    at: new Date().toISOString(),
  });
} finally {
  await browser?.close({ silent: true });
  await server.close();
}

import path from "node:path";
import { mkdir, rename, rm } from "node:fs/promises";
import { ROOT, hashFile } from "../src/core/files.js";
import { run } from "../src/core/process.js";
import { ensureBrowser } from "@remotion/renderer";

const model = path.join(ROOT, "models/ggml-base.bin");
const sha = "60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe";
console.log("Проверка локальных инструментов…");
for (const [bin, args] of [
  ["ffmpeg", ["-version"]],
  ["ffprobe", ["-version"]],
  ["whisper-cli", ["--help"]],
] as const) {
  try {
    await run(bin, [...args]);
    console.log(`${bin}: OK`);
  } catch {
    throw new Error(
      `Установите инструмент: brew install ffmpeg whisper-cpp (${bin})`,
    );
  }
}
await mkdir(path.dirname(model), { recursive: true });
let valid = false;
try {
  valid = (await hashFile(model)) === sha;
} catch {}
if (!valid) {
  console.log(
    "Загрузка локальной multilingual Whisper base (148 MB), SHA-256 проверяется…",
  );
  const tmp = `${model}.part`;
  try {
    await run(
      "curl",
      [
        "--fail",
        "--location",
        "--retry",
        "3",
        "--output",
        tmp,
        "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin",
      ],
      { log: true },
    );
    if ((await hashFile(tmp)) !== sha)
      throw new Error("Whisper model checksum mismatch");
    await rename(tmp, model);
  } finally {
    await rm(tmp, { force: true });
  }
}
await ensureBrowser();
console.log(
  "Модель и браузер Remotion готовы. Обработка уроков работает локально.",
);

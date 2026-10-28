import path from "node:path";
import { mkdir, access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { ROOT, atomic } from "../src/core/files.js";
import { run } from "../src/core/process.js";

export const fixtureScript = `Welcome to our lesson. Today we will build a page from simple components. Each component has a clear job.

Think of three blocks. A header introduces the page. A card groups related information. A button starts an action.

Now look at this example. The button changes color from blue to green. Its label stays the same.

Here is the code. A button is a small function. It returns a button element with the label, Start.

Follow these steps. First create a component. Then add it to the page. Finally check the result.

Compare the two approaches. One long page is difficult to change. Small reusable components are easier to maintain.

Remember the main idea. Components are small building blocks. Together they form a clear and useful interface. Thank you for watching.`;
export async function createFixture() {
  const input = path.join(ROOT, "input", "smoke-test"),
    cache = path.join(ROOT, ".cache", "fixture");
  await mkdir(input, { recursive: true });
  await mkdir(cache, { recursive: true });
  const video = path.join(input, "video.mp4");
  try {
    await access(video);
    console.log("Тестовый источник уже существует.");
    return;
  } catch {}
  await atomic(path.join(input, "script.txt"), fixtureScript);
  await atomic(path.join(cache, "speech.txt"), fixtureScript);
  console.log("Создание локальной синтетической речи macOS (только тест)…");
  await run("say", [
    "-v",
    "Samantha",
    "-r",
    "175",
    "-f",
    path.join(cache, "speech.txt"),
    "-o",
    path.join(cache, "speech.aiff"),
  ]);
  const audioInfo = JSON.parse(
    await run("ffprobe", [
      "-v",
      "error",
      "-show_format",
      "-of",
      "json",
      path.join(cache, "speech.aiff"),
    ]),
  );
  const duration = Number(audioInfo.format.duration);
  await run("ffmpeg", [
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-i",
    "testsrc2=size=1280x720:rate=30",
    "-i",
    path.join(cache, "speech.aiff"),
    "-t",
    String(duration),
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
    "-crf",
    "26",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    "-movflags",
    "+faststart",
    video,
  ]);
  console.log(
    `Синтетический источник: ${video} (${duration.toFixed(2)} с). Реального ведущего в тесте нет.`,
  );
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await createFixture();

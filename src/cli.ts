import path from "node:path";
import { mkdir, access, writeFile } from "node:fs/promises";
import { Command } from "commander";
import {
  ROOT,
  lessonPaths,
  loadConfig,
  readJson,
  json,
  atomic,
  withLessonLock,
} from "./core/files.js";
import { validateStoryboard } from "./core/schema.js";
import { prepare } from "./pipeline/prepare.js";
import { writeDraft, compileLesson } from "./pipeline/storyboard.js";
import { renderLesson } from "./rendering/render.js";
import { run } from "./core/process.js";

const cli = new Command()
  .name("studio")
  .description(
    "Локальная AI Video Studio: чистовое видео + сценарий → Codex → Remotion → MP4",
  )
  .version("1.0.0");
async function job(id: string, fn: () => Promise<unknown>): Promise<void> {
  await withLessonLock(id, async () => {
    try {
      return await fn();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const p = lessonPaths(id);
      await json(path.join(p.output, "last-error.json"), {
        at: new Date().toISOString(),
        message,
      });
      throw error;
    }
  });
}
cli
  .command("new <lesson>")
  .description("Создать папку урока без перезаписи материалов")
  .action(async (id: string) => {
    const p = lessonPaths(id);
    await mkdir(path.join(p.input, "assets"), { recursive: true });
    try {
      await writeFile(
        path.join(p.input, "script.txt"),
        "Ваш полный текст урока.\n",
        { flag: "wx" },
      );
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
    }
    console.log(
      `Положите чистовое video.mp4 и полный script.txt в ${p.input}\nЗатем напишите Codex: «Смонтируй ${id}».`,
    );
  });
cli
  .command("doctor")
  .description("Проверить локальные инструменты и модель")
  .action(async () => {
    const c = await loadConfig();
    for (const [bin, args] of [
      ["ffmpeg", ["-version"]],
      ["ffprobe", ["-version"]],
      [c.transcription.binary, ["--version"]],
    ] as [string, string[]][]) {
      await run(bin, args);
      console.log(`${bin}: OK`);
    }
    await access(path.resolve(ROOT, c.transcription.model));
    console.log("Whisper model: OK");
  });
cli
  .command("prepare <lesson>")
  .description("Проверка, локальное ASR, сопоставление, задание Codex")
  .action(async (id: string) =>
    job(id, async () => {
      const a = await prepare(id, await loadConfig());
      await writeDraft(a);
      console.log(
        `Далее Codex читает ${lessonPaths(id).output}/creative-brief.md и создаёт содержательный creative-plan.json.`,
      );
    }),
  );
cli
  .command("draft <lesson>")
  .option("--force", "Перезаписать существующий творческий план")
  .description("Создать безопасный черновик для Codex")
  .action(async (id: string, o: { force?: boolean }) =>
    job(id, async () => {
      await writeDraft(
        await readJson(path.join(lessonPaths(id).output, "analysis.json")),
        o.force,
      );
    }),
  );
cli
  .command("compile <lesson>")
  .description("Привязать подтверждённый план к единой шкале")
  .action(async (id: string) =>
    job(id, async () => {
      const b = await compileLesson(id, await loadConfig());
      console.log(
        `Storyboard: ${b.scenes.length} сцен, ${b.durationInFrames} кадров`,
      );
    }),
  );
cli
  .command("render <lesson>")
  .option("--preview", "Быстрый MP4 50% размера")
  .description("Компиляция плана и повторяемый рендер с кэшем сцен")
  .action(async (id: string, o: { preview?: boolean }) =>
    job(id, async () => {
      const c = await loadConfig();
      const b = await compileLesson(id, c);
      await renderLesson(b, c, o.preview);
    }),
  );
cli
  .command("build <lesson>")
  .option("--preview", "Быстрый MP4")
  .description(
    "Все технические этапы; новый урок требует творческой работы активного Codex",
  )
  .action(async (id: string, o: { preview?: boolean }) =>
    job(id, async () => {
      const c = await loadConfig();
      await writeDraft(await prepare(id, c));
      const b = await compileLesson(id, c);
      await renderLesson(b, c, o.preview);
    }),
  );
cli
  .command("validate <lesson>")
  .description("Проверить готовый storyboard без рендера")
  .action(async (id: string) => {
    const b = validateStoryboard(
      await readJson(path.join(lessonPaths(id).output, "storyboard.json")),
    );
    console.log(`${b.scenes.length} сцен; покрытие шкалы и данные корректны.`);
  });
cli
  .command("preview <lesson>")
  .description("Открыть отрендеренный MP4 в стандартном проигрывателе macOS")
  .action(async (id: string) => {
    const p = lessonPaths(id);
    let file = path.join(p.output, "preview.mp4");
    try {
      await access(file);
    } catch {
      file = path.join(p.output, "final.mp4");
    }
    await run("open", [file]);
  });
cli.parseAsync().catch((e) => {
  console.error(`\nОшибка: ${e.message}`);
  process.exitCode = 1;
});

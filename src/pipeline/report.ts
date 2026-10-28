import path from "node:path";
import { atomic, json, lessonPaths } from "../core/files.js";
import type { Storyboard } from "../core/schema.js";
import type { Quality } from "./verify.js";

export async function writeReport(
  board: Storyboard,
  quality: Quality,
  stats: { rendered: number; cached: number; seconds: number },
  preview: boolean,
) {
  const p = lessonPaths(board.lessonId);
  const name = preview ? "preview" : "final";
  await json(path.join(p.output, `${name}-quality.json`), {
    ...quality,
    stats,
    verifiedAt: new Date().toISOString(),
  });
  const text =
    `# ${board.title}\n\nСтатус: технические проверки пройдены. ${preview ? "Предпросмотр" : "Финальный экспорт"}.\n\n` +
    `- Файл: ${name}.mp4\n- Исходная длительность: ${board.sourceDuration.toFixed(3)} с\n- Экспорт: ${quality.video.duration.toFixed(3)} с, ${quality.video.width}×${quality.video.height}, ${board.fps} FPS\n- Сцен: ${board.scenes.length}; отрендерено: ${stats.rendered}; из кэша: ${stats.cached}\n- Время сборки и проверки: ${stats.seconds.toFixed(1)} с\n- Аудио: ${quality.audio.mode}; идентичность PCM: ${quality.audio.sampleExact}; минимальная корреляция: ${quality.audio.minCorrelation.toFixed(6)}\n\n` +
    `## Выполненные проверки\n${quality.checks.map((c) => "- " + c).join("\n")}\n\n` +
    `## Сцены\n| Сцена | Время, с | Тип | Компоновка | Сопоставление |\n|---|---|---|---|---|\n${board.scenes.map((s) => `| ${s.id} | ${(s.startFrame / board.fps).toFixed(2)}–${(s.endFrame / board.fps).toFixed(2)} | ${s.type} | ${s.layout} | ${(s.confidence * 100).toFixed(0)}% |`).join("\n")}\n\n` +
    `## Неопределённость и ограничения\n${quality.warnings.map((w) => "- " + w).join("\n")}\n\nASR и монотонное сопоставление не гарантируют точности слова до кадра. Проверка синхронизации подтверждает соответствие anchors распознанным словам и непрерывность аудио; фактическую точность ASR и педагогическое качество проверяет Codex по исходным материалам и контрольным кадрам.\n\nКамера использует contain: исходный кадр не обрезается. Графика размещается в отдельных областях. Автоматического распознавания лица нет.\n\nОткройте checkpoints/index.html и просмотрите MP4. Система не создаёт субтитры и не меняет порядок речи.\n`;
  await atomic(
    path.join(p.output, preview ? "preview-report.md" : "report.md"),
    text,
  );
}

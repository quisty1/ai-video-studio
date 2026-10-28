import path from "node:path";
import { readFile, mkdir, access } from "node:fs/promises";
import {
  ROOT,
  lessonPaths,
  safeFile,
  hashFile,
  digest,
  readJson,
  json,
  atomic,
  codeHash,
} from "../core/files.js";
import type { Analysis, StudioConfig, Word } from "../core/schema.js";
import { probe, extractAudio } from "./media.js";
import { transcribe } from "../transcription/whisper.js";
import { alignScript } from "../transcription/alignment.js";
import { validCache, sealCache } from "../rendering/cache.js";

export async function prepare(
  id: string,
  config: StudioConfig,
): Promise<Analysis> {
  const p = lessonPaths(id);
  await mkdir(p.output, { recursive: true });
  await mkdir(p.cache, { recursive: true });
  const source = await safeFile(p.input, "video.mp4");
  const scriptFile = await safeFile(p.input, "script.txt");
  const script = (await readFile(scriptFile, "utf8")).trim();
  if (!script) throw new Error("script.txt is empty");
  console.log("Проверка исходника и вычисление контрольных сумм…");
  const [videoHash, scriptHash, media, modelHash, analysisCode] =
    await Promise.all([
      hashFile(source),
      hashFile(scriptFile),
      probe(source),
      hashFile(path.resolve(ROOT, config.transcription.model)),
      codeHash(["src/transcription"]),
    ]);
  const whisperVersion = await import("../core/process.js").then((m) =>
    m.run(config.transcription.binary, ["--version"], { captureStderr: true }),
  );
  const asrKey = digest({
    videoHash,
    modelHash,
    transcription: config.transcription,
    analysisCode,
    whisperVersion,
  });
  const asrFile = path.join(p.cache, `speech-${asrKey}.json`);
  let words: Word[];
  try {
    words = await readJson<Word[]>(asrFile);
    console.log("Речь: кэш.");
  } catch {
    const wav = path.join(p.cache, `audio-${videoHash}.wav`);
    if (!(await validCache(wav, videoHash))) {
      await extractAudio(source, wav);
      await sealCache(wav, videoHash);
    }
    words = await transcribe(
      wav,
      path.join(p.cache, `whisper-${asrKey}`),
      media.duration,
      config,
    );
    await json(asrFile, words);
  }
  const inputKey = digest({
    videoHash,
    scriptHash,
    asrKey,
    fps: config.export.fps,
    analysisCode,
  });
  const blocks = alignScript(script, words, media.duration);
  // Independent speech windows let Codex explain actual additions not present in the script.
  const speechBlocks = [];
  for (let from = 0; from < words.length; from += 40) {
    const chunk = words.slice(from, from + 40);
    speechBlocks.push({
      id: `r${String(speechBlocks.length + 1).padStart(3, "0")}`,
      text: chunk.map((w) => w.text).join(" "),
      start: chunk[0]!.start,
      end: chunk.at(-1)!.end,
      wordStart: from,
      wordEnd: from + chunk.length,
      matchedWords: chunk.length,
      confidence: chunk.reduce((n, w) => n + w.probability, 0) / chunk.length,
    });
  }
  const warnings = [
    "Whisper timestamps are approximate; automatic word alignment is not forced alignment.",
  ];
  for (const b of blocks)
    if (b.confidence < config.alignment.minConfidence)
      warnings.push(
        `${b.id}: low alignment confidence ${(b.confidence * 100).toFixed(0)}%; use camera.`,
      );
  const analysis: Analysis = {
    version: 1,
    lessonId: id,
    inputKey,
    videoHash,
    scriptHash,
    media,
    words,
    blocks,
    speechBlocks,
    warnings,
  };
  await json(path.join(p.output, "analysis.json"), analysis);
  await atomic(
    path.join(p.output, "creative-brief.md"),
    `# ${id}: задание активному Codex\n\nПрочитай целиком input/${id}/script.txt, analysis.json (words + blocks) и AGENTS.md.\nСоздай/обнови creative-plan.json. Не вызывай API и не выдумывай фактический интерфейс.\nРечь и полный хронометраж сохраняются. Ненадёжная привязка → камера.\n\n## Блоки\n${blocks.map((b) => `\n### ${b.id} · ${b.start.toFixed(2)}–${b.end.toFixed(2)} с · ${(b.confidence * 100).toFixed(0)}%\n${b.text}`).join("\n")}\n\n## Замечания\n${warnings.map((w) => "- " + w).join("\n")}\n`,
  );
  await atomic(
    path.join(p.output, "speech-windows.md"),
    `# Фактическая речь — независимые окна\n\nИспользовать r-anchors, если произнесённое отсутствует в сценарии. Confidence этих окон — средняя вероятность ASR, не совпадение сценария.\n${speechBlocks.map((b) => `\n## ${b.id} · ${b.start.toFixed(2)}–${b.end.toFixed(2)} с\n${b.text}\n`).join("")}`,
  );
  return analysis;
}

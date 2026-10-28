import path from "node:path";
import { access } from "node:fs/promises";
import { ROOT, readJson } from "../core/files.js";
import { run } from "../core/process.js";
import type { StudioConfig, Word } from "../core/schema.js";
import { parseWhisper } from "./alignment.js";

export async function transcribe(
  wav: string,
  outputPrefix: string,
  duration: number,
  config: StudioConfig,
): Promise<Word[]> {
  const model = path.resolve(ROOT, config.transcription.model);
  try {
    await access(model);
  } catch {
    throw new Error(`Whisper model missing: ${model}. Run npm run setup.`);
  }
  console.log("Распознавание речи локально (whisper.cpp / Metal)…");
  await run(
    config.transcription.binary,
    [
      "-m",
      model,
      "-f",
      wav,
      "-l",
      config.transcription.language,
      "-t",
      String(config.transcription.threads),
      "-ojf",
      "-of",
      outputPrefix,
      "-ml",
      "1",
      "-sow",
      "-np",
    ],
    { log: false },
  );
  const words = parseWhisper(await readJson(`${outputPrefix}.json`), duration);
  if (words.length < 2)
    throw new Error(
      "Whisper found no usable speech. Inspect source audio; no fabricated transcript will be created.",
    );
  return words;
}

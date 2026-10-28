import path from "node:path";
import { readFile, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
import { run } from "../core/process.js";
import type { Storyboard, MediaInfo } from "../core/schema.js";

export type Quality = {
  passed: boolean;
  video: {
    codec: string;
    audioCodec: string;
    width: number;
    height: number;
    fps: number;
    frames: number;
    duration: number;
  };
  audio: {
    mode: "copy" | "encode";
    sampleExact: boolean;
    minCorrelation: number;
    sourceSamples: number;
    outputSamples: number;
    maxLagSamples: number;
  };
  checks: string[];
  warnings: string[];
};
async function pcm(file: string, target: string) {
  await run("ffmpeg", [
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-i",
    file,
    "-map",
    "0:a:0",
    "-vn",
    "-ac",
    "1",
    "-ar",
    "8000",
    "-f",
    "s16le",
    target,
  ]);
  return readFile(target);
}
export async function verifyExport(
  file: string,
  source: string,
  board: Storyboard,
  media: MediaInfo,
  cache: string,
  scale = 1,
): Promise<Quality> {
  console.log("Проверка полного декодирования MP4 и непрерывности звука…");
  const raw = JSON.parse(
    await run("ffprobe", [
      "-v",
      "error",
      "-show_streams",
      "-show_format",
      "-of",
      "json",
      file,
    ]),
  );
  const v = raw.streams.find(
    (s: { codec_type: string }) => s.codec_type === "video",
  );
  const a = raw.streams.find(
    (s: { codec_type: string }) => s.codec_type === "audio",
  );
  const fps = String(v?.avg_frame_rate ?? "0/1")
    .split("/")
    .map(Number);
  const frames = Number(v?.nb_frames ?? 0);
  const actual = {
    codec: String(v?.codec_name),
    audioCodec: String(a?.codec_name),
    width: Number(v?.width),
    height: Number(v?.height),
    fps: fps[0]! / fps[1]!,
    frames,
    duration: Number(raw.format.duration),
  };
  const expectedWidth = Math.round((board.width * scale) / 2) * 2,
    expectedHeight = Math.round((board.height * scale) / 2) * 2;
  if (
    actual.codec !== "h264" ||
    actual.audioCodec !== "aac" ||
    actual.width !== expectedWidth ||
    actual.height !== expectedHeight ||
    actual.fps !== board.fps ||
    frames !== board.durationInFrames
  )
    throw new Error(`Export metadata mismatch: ${JSON.stringify(actual)}`);
  if (Math.abs(actual.duration - media.duration) > 1 / board.fps + 0.06)
    throw new Error(
      `Output duration mismatch: ${actual.duration} vs ${media.duration}`,
    );
  await run("ffmpeg", [
    "-hide_banner",
    "-loglevel",
    "error",
    "-xerror",
    "-i",
    file,
    "-map",
    "0:v:0",
    "-map",
    "0:a:0",
    "-f",
    "null",
    "-",
  ]);
  const sourcePcm = path.join(cache, "verify-source.pcm"),
    outPcm = path.join(cache, "verify-output.pcm");
  try {
    const [original, output] = await Promise.all([
      pcm(source, sourcePcm),
      pcm(file, outPcm),
    ]);
    const sourceSamples = original.length / 2,
      outputSamples = output.length / 2;
    if (Math.abs(sourceSamples - outputSamples) > 800)
      throw new Error("Audio sample count differs by >100ms");
    const hash = (b: Buffer) => createHash("sha256").update(b).digest("hex");
    const sampleExact = hash(original) === hash(output);
    const mode = media.audioCodec === "aac" ? "copy" : "encode";
    let minCorrelation = 1;
    let speechWindows = 0;
    // Every two seconds across the entire recording, at zero lag: cuts, gaps and shifts fail.
    for (
      let offset = 0;
      offset < Math.min(sourceSamples, outputSamples);
      offset += 16000
    ) {
      const end = Math.min(offset + 16000, sourceSamples, outputSamples);
      let xx = 0,
        yy = 0,
        xy = 0;
      for (let i = offset; i < end; i++) {
        const x = original.readInt16LE(i * 2),
          y = output.readInt16LE(i * 2);
        xx += x * x;
        yy += y * y;
        xy += x * y;
      }
      if (xx / (end - offset) > 2500) {
        speechWindows++;
        minCorrelation = Math.min(minCorrelation, xy / Math.sqrt(xx * yy || 1));
      }
    }
    if (speechWindows === 0)
      throw new Error(
        "Audio contains no reliably audible speech; inspect source volume",
      );
    if (mode === "copy" && !sampleExact)
      throw new Error(
        "AAC copy changed decoded samples; audio continuity gate failed",
      );
    if (minCorrelation < 0.985)
      throw new Error(
        `Audio continuity failed: minimum zero-lag correlation ${minCorrelation.toFixed(5)}`,
      );
    return {
      passed: true,
      video: actual,
      audio: {
        mode,
        sampleExact,
        minCorrelation,
        sourceSamples,
        outputSamples,
        maxLagSamples: 0,
      },
      checks: [
        "H.264/AAC, dimensions and frame rate",
        "Exact expected video frame count",
        "Duration within one frame plus AAC padding",
        "Entire MP4 decoded without errors",
        `${speechWindows} audio windows checked across complete recording`,
        sampleExact
          ? "Decoded audio SHA-256 is identical to source"
          : "Technical AAC encoding: zero-lag PCM correlation verified",
        "Storyboard has full coverage; text fitted and bounded during render",
      ],
      warnings: [
        ...board.warnings,
        ...(mode === "encode"
          ? ["Source required AAC encoding; voice processing was not applied."]
          : []),
      ],
    };
  } finally {
    await Promise.all([
      rm(sourcePcm, { force: true }),
      rm(outPcm, { force: true }),
    ]);
  }
}

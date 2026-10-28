import { run } from "../core/process.js";
import type { MediaInfo } from "../core/schema.js";
import { rename, rm } from "node:fs/promises";
export async function probe(file: string): Promise<MediaInfo> {
  const data = JSON.parse(
    await run("ffprobe", [
      "-v",
      "error",
      "-show_format",
      "-show_streams",
      "-of",
      "json",
      file,
    ]),
  );
  const v = data.streams.find(
    (s: { codec_type: string; disposition?: { attached_pic: number } }) =>
      s.codec_type === "video" && !s.disposition?.attached_pic,
  );
  const a = data.streams.find(
    (s: { codec_type: string }) => s.codec_type === "audio",
  );
  if (!v || !a)
    throw new Error("Input must contain readable video and audio tracks");
  const duration = Number(v.duration ?? data.format.duration);
  const audioDuration = Number(a.duration ?? data.format.duration);
  const [n, d] = String(v.avg_frame_rate).split("/").map(Number);
  const fps = n! / d!;
  if (
    !Number.isFinite(duration) ||
    duration <= 0 ||
    !Number.isFinite(fps) ||
    fps <= 0
  )
    throw new Error("Invalid source duration or frame rate");
  const audioStart = Number(a.start_time ?? 0);
  const videoStart = Number(v.start_time ?? 0);
  if (Math.abs(audioStart - videoStart) > 0.05)
    throw new Error(
      "Audio/video track start differs by >50ms; normalize source timestamps before importing",
    );
  if (audioDuration < duration - 0.1)
    throw new Error(
      "Audio track is shorter than the video; source needs inspection",
    );
  if (Number(a.channels) > 2)
    throw new Error(
      "Only mono/stereo source is supported; export a stereo master first",
    );
  return {
    duration,
    width: Number(v.width),
    height: Number(v.height),
    fps,
    audioCodec: a.codec_name,
    audioDuration,
    audioStart,
    videoStart,
    sampleRate: Number(a.sample_rate),
    channels: Number(a.channels),
  };
}
export async function extractAudio(video: string, wav: string) {
  const tmp = wav + ".partial.wav";
  try {
    await run("ffmpeg", [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-i",
      video,
      "-map",
      "0:a:0",
      "-vn",
      "-ar",
      "16000",
      "-ac",
      "1",
      "-c:a",
      "pcm_s16le",
      tmp,
    ]);
    await rename(tmp, wav);
  } finally {
    await rm(tmp, { force: true });
  }
}

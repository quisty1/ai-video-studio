import { z } from "zod";

export const configSchema = z.object({
  export: z.object({
    width: z.number().int().min(640).max(3840).multipleOf(2),
    height: z.number().int().min(360).max(2160).multipleOf(2),
    fps: z.number().int().min(24).max(60),
    crf: z.number().int().min(0).max(40),
    audioBitrate: z.string().regex(/^\d+k$/),
  }),
  preview: z.object({
    scale: z.number().min(0.25).max(1),
    crf: z.number().int().min(0).max(40),
  }),
  transcription: z.object({
    model: z.string().min(1),
    language: z.string().regex(/^[a-z]{2,4}$/),
    threads: z.number().int().min(1).max(16),
    binary: z.string().min(1),
  }),
  render: z.object({
    concurrency: z.number().int().min(1).max(8),
    retries: z.number().int().min(0).max(2),
  }),
  style: z.object({
    background: z.string().regex(/^#[a-f\d]{6}$/i),
    panel: z.string().regex(/^#[a-f\d]{6}$/i),
    text: z.string().regex(/^#[a-f\d]{6}$/i),
    muted: z.string().regex(/^#[a-f\d]{6}$/i),
    accent: z.string().regex(/^#[a-f\d]{6}$/i),
    secondary: z.string().regex(/^#[a-f\d]{6}$/i),
    fontFamily: z.string().min(1),
    safeMargin: z.number().min(32).max(120),
  }),
  alignment: z.object({ minConfidence: z.number().min(0.2).max(1) }),
});
export type StudioConfig = z.infer<typeof configSchema>;
export const sceneTypes = [
  "intro",
  "camera",
  "split",
  "code",
  "text",
  "diagram",
  "steps",
  "comparison",
  "image",
  "tip",
  "summary",
  "outro",
  "demo",
] as const;
const anchorSchema = z.object({
  blockId: z.string(),
  quote: z.string().min(1),
  occurrence: z.number().int().nonnegative().default(0),
});
const itemSchema = z.object({
  label: z.string().min(1).max(95),
  detail: z.string().max(160).optional(),
  cue: z.string().optional(),
});
export const sceneContent = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]+$/),
  type: z.enum(sceneTypes),
  layout: z.enum(["camera", "left", "right", "split", "full"]),
  heading: z.string().min(1).max(100),
  body: z.string().max(280).optional(),
  animation: z.enum(["fade", "rise", "scale", "draw"]).default("rise"),
  transition: z.enum(["cut", "fade"]).default("fade"),
  items: z.array(itemSchema).max(6).default([]),
  code: z
    .object({
      language: z.enum([
        "jsx",
        "javascript",
        "typescript",
        "css",
        "markup",
        "json",
      ]),
      source: z.string().max(2400),
      label: z.string().max(100),
      verified: z.boolean(),
    })
    .optional(),
  nodes: z
    .array(z.object({ id: z.string(), label: z.string().min(1).max(55) }))
    .max(6)
    .default([]),
  edges: z
    .array(z.object({ from: z.string(), to: z.string() }))
    .max(12)
    .default([]),
  media: z
    .object({
      path: z.string().min(1),
      kind: z.enum(["image", "video"]),
      caption: z.string().min(1).max(120),
    })
    .optional(),
  demo: z.enum(["components", "color", "motion"]).optional(),
  events: z
    .array(
      z.object({
        cue: z.string().min(1),
        target: z.number().int().nonnegative(),
        action: z.enum(["reveal", "highlight"]),
      }),
    )
    .max(20)
    .default([]),
});
export const creativeSchema = z.object({
  version: z.literal(1),
  inputKey: z.string(),
  title: z.string().min(1).max(100),
  creative: z.object({
    status: z.enum(["draft", "reviewed"]),
    author: z.string().min(1),
    rationale: z.string().min(1),
  }),
  scenes: z
    .array(sceneContent.extend({ anchor: anchorSchema }))
    .min(1)
    .max(500),
});
export type CreativePlan = z.infer<typeof creativeSchema>;
export const boardSchema = z.object({
  version: z.literal(1),
  lessonId: z.string(),
  title: z.string(),
  inputKey: z.string(),
  fps: z.number().int().positive(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  durationInFrames: z.number().int().positive(),
  sourceDuration: z.number().positive(),
  creative: creativeSchema.shape.creative,
  warnings: z.array(z.string()),
  scenes: z
    .array(
      sceneContent.omit({ events: true }).extend({
        startFrame: z.number().int().nonnegative(),
        endFrame: z.number().int().positive(),
        speech: z.string(),
        confidence: z.number().min(0).max(1),
        events: z.array(
          z.object({
            frame: z.number().int().nonnegative(),
            target: z.number().int().nonnegative(),
            action: z.enum(["reveal", "highlight"]),
          }),
        ),
      }),
    )
    .min(1),
});
export type Storyboard = z.infer<typeof boardSchema>;
export type Scene = Storyboard["scenes"][number];
export type Word = {
  text: string;
  start: number;
  end: number;
  probability: number;
  estimated?: boolean;
};
export type Block = {
  id: string;
  text: string;
  start: number;
  end: number;
  confidence: number;
  matchedWords: number;
  wordStart: number;
  wordEnd: number;
};
export type MediaInfo = {
  duration: number;
  width: number;
  height: number;
  fps: number;
  audioCodec: string;
  audioDuration: number;
  audioStart: number;
  videoStart: number;
  sampleRate: number;
  channels: number;
};
export type Analysis = {
  version: 1;
  lessonId: string;
  inputKey: string;
  videoHash: string;
  scriptHash: string;
  media: MediaInfo;
  words: Word[];
  blocks: Block[];
  speechBlocks?: Block[];
  warnings: string[];
};

export function validateStoryboard(value: unknown): Storyboard {
  const b = boardSchema.parse(value);
  if (b.creative.status !== "reviewed")
    throw new Error(
      "Storyboard requires creative review by active Codex session",
    );
  const ids = new Set<string>();
  let end = 0;
  for (const s of b.scenes) {
    if (ids.has(s.id)) throw new Error(`Duplicate scene: ${s.id}`);
    ids.add(s.id);
    if (s.startFrame !== end)
      throw new Error(`Timeline coverage gap/overlap before ${s.id}`);
    if (s.endFrame <= s.startFrame) throw new Error(`Empty scene ${s.id}`);
    if (s.type === "code" && (!s.code || !s.code.verified))
      throw new Error(`Unverified/missing code: ${s.id}`);
    if (
      s.code &&
      (s.code.source.split("\n").length > 18 ||
        s.code.source.split("\n").some((l) => l.length > 90))
    )
      throw new Error(`Code too large: ${s.id}`);
    if (
      ["steps", "comparison", "summary"].includes(s.type) &&
      s.items.length < 2
    )
      throw new Error(`Missing content: ${s.id}`);
    if (s.type === "comparison" && s.items.length !== 2)
      throw new Error(`Comparison needs two sides: ${s.id}`);
    if (s.type === "diagram" && s.nodes.length < 2)
      throw new Error(`Empty diagram: ${s.id}`);
    if (s.type === "demo" && !s.demo) throw new Error(`Missing demo: ${s.id}`);
    if (s.type === "image" && !s.media)
      throw new Error(`Missing media: ${s.id}`);
    const nodeIds = new Set(s.nodes.map((n) => n.id));
    if (
      nodeIds.size !== s.nodes.length ||
      s.edges.some((e) => !nodeIds.has(e.from) || !nodeIds.has(e.to))
    )
      throw new Error(`Broken diagram: ${s.id}`);
    for (const e of s.events) {
      if (e.frame >= s.endFrame - s.startFrame)
        throw new Error(`Event outside scene ${s.id}`);
      const count =
        s.type === "code"
          ? s.code!.source.split("\n").length
          : s.type === "diagram"
            ? s.nodes.length
            : s.items.length;
      if (e.target >= count)
        throw new Error(`Event target outside content: ${s.id}`);
    }
    if (
      s.media &&
      (/^(?:[a-z]+:|\/)/i.test(s.media.path) ||
        s.media.path.split(/[\\/]/).includes("..") ||
        !s.media.path.startsWith("assets/"))
    )
      throw new Error(`Media must be inside lesson assets/: ${s.id}`);
    end = s.endFrame;
  }
  if (end !== b.durationInFrames)
    throw new Error("Timeline coverage does not match source duration");
  if (
    Math.abs(b.durationInFrames / b.fps - b.sourceDuration) >
    1 / b.fps + 0.001
  )
    throw new Error("Duration differs from source");
  return b;
}

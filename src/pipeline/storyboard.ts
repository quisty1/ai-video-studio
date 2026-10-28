import path from "node:path";
import { access } from "node:fs/promises";
import { lessonPaths, json, readJson } from "../core/files.js";
import {
  creativeSchema,
  validateStoryboard,
  type Analysis,
  type CreativePlan,
  type StudioConfig,
  type Storyboard,
} from "../core/schema.js";
import { findCue, tokenize } from "../transcription/alignment.js";

/** A conservative draft for Codex to develop; it deliberately cannot pass the review gate. */
export function draftPlan(a: Analysis): CreativePlan {
  return creativeSchema.parse({
    version: 1,
    inputKey: a.inputKey,
    title: a.blocks[0]?.text.slice(0, 85) ?? a.lessonId,
    creative: {
      status: "draft",
      author: "CLI draft",
      rationale:
        "Codex must read the full lesson and author meaningful explanatory visuals.",
    },
    scenes: a.blocks
      .filter((b) => b.matchedWords > 0)
      .map((b, i) => ({
        id: `scene-${i + 1}`,
        type: "camera",
        layout: "camera",
        heading: b.text.slice(0, 85),
        anchor: {
          blockId: b.id,
          quote: tokenize(
            a.words
              .slice(b.wordStart, b.wordEnd)
              .map((w) => w.text)
              .join(" "),
          )
            .slice(0, 4)
            .join(" "),
        },
      })),
  });
}

export function compilePlan(
  raw: unknown,
  a: Analysis,
  config: StudioConfig,
): Storyboard {
  const p = creativeSchema.parse(raw);
  if (p.creative.status !== "reviewed")
    throw new Error(
      "Creative plan needs review by active Codex. Read creative-brief.md and AGENTS.md.",
    );
  if (p.inputKey !== a.inputKey)
    throw new Error(
      "Stale creative plan: inputs changed. Codex must review the new analysis.",
    );
  const fps = config.export.fps;
  const total = Math.ceil(a.media.duration * fps);
  const warnings = [...a.warnings];
  const starts = p.scenes.map((s) => {
    const block = [...a.blocks, ...(a.speechBlocks ?? [])].find(
      (b) => b.id === s.anchor.blockId,
    );
    if (!block) throw new Error(`Unknown block ${s.anchor.blockId}`);
    const words =
      block.wordStart < 0 ? [] : a.words.slice(block.wordStart, block.wordEnd);
    const cue = findCue(words, s.anchor.quote, s.anchor.occurrence);
    const confidence = cue ? block.confidence : 0;
    if (!cue)
      warnings.push(
        `${s.id}: anchor not found (${s.anchor.quote}); camera fallback.`,
      );
    if (cue?.estimated)
      warnings.push(`${s.id}: anchor uses approximate ASR word timestamps.`);
    if (s.anchor.blockId.startsWith("r"))
      warnings.push(
        `${s.id}: actual-speech block; confidence is ASR probability, not script agreement.`,
      );
    const start = Math.max(
      0,
      Math.min(total - 1, Math.round((cue?.start ?? block.start) * fps)),
    );
    return { start, confidence, block };
  });
  for (let i = 1; i < starts.length; i++)
    if (starts[i]!.start <= starts[i - 1]!.start)
      throw new Error(
        "Scene anchors must be in strictly increasing speech order; merge duplicate/uncertain anchors.",
      );
  const scenes = p.scenes.map((s, i) => {
    const { anchor, ...content } = s;
    const at = starts[i]!;
    const startFrame = at.start;
    const endFrame = starts[i + 1]?.start ?? total;
    const reliable = at.confidence >= config.alignment.minConfidence;
    if (!reliable)
      warnings.push(
        `${s.id}: confidence ${at.confidence.toFixed(2)} below threshold; camera fallback.`,
      );
    const events = reliable
      ? s.events.flatMap((e) => {
          const cue = findCue(
            a.words.filter(
              (w) => w.start >= startFrame / fps && w.start < endFrame / fps,
            ),
            e.cue,
          );
          if (!cue) {
            warnings.push(
              `${s.id}: event cue not found: ${e.cue}; element is shown without precise reveal.`,
            );
            return [];
          }
          return [
            {
              frame: Math.min(
                endFrame - startFrame - 1,
                Math.max(0, Math.round(cue.start * fps) - startFrame),
              ),
              target: e.target,
              action: e.action,
            },
          ];
        })
      : [];
    return {
      ...content,
      type: reliable ? s.type : ("camera" as const),
      layout: reliable ? s.layout : ("camera" as const),
      events,
      startFrame,
      endFrame,
      confidence: at.confidence,
      speech: a.words
        .filter((w) => w.start >= startFrame / fps && w.start < endFrame / fps)
        .map((w) => w.text)
        .join(" "),
    };
  });
  if (scenes[0]!.startFrame > 0) {
    let id = "preroll";
    while (scenes.some((s) => s.id === id)) id += "-camera";
    const first = scenes[0]!;
    scenes.unshift({
      ...first,
      id,
      type: "camera",
      layout: "camera",
      heading: "Камера до первой визуальной привязки",
      startFrame: 0,
      endFrame: first.startFrame,
      events: [],
      speech: a.words
        .filter((w) => w.start < first.startFrame / fps)
        .map((w) => w.text)
        .join(" "),
    });
  }
  return validateStoryboard({
    version: 1,
    lessonId: a.lessonId,
    inputKey: a.inputKey,
    title: p.title,
    creative: p.creative,
    fps,
    width: config.export.width,
    height: config.export.height,
    durationInFrames: total,
    sourceDuration: a.media.duration,
    warnings,
    scenes,
  });
}

export async function writeDraft(a: Analysis, force = false) {
  const target = path.join(
    lessonPaths(a.lessonId).output,
    "creative-plan.json",
  );
  if (!force) {
    try {
      await access(target);
      console.log(`Творческий план сохранён: ${target}`);
      return;
    } catch {}
  }
  await json(target, draftPlan(a));
  console.log(`Черновик для Codex: ${target}`);
}
export async function compileLesson(id: string, config: StudioConfig) {
  const p = lessonPaths(id);
  const a = await readJson<Analysis>(path.join(p.output, "analysis.json"));
  const board = compilePlan(
    await readJson(path.join(p.output, "creative-plan.json")),
    a,
    config,
  );
  await json(path.join(p.output, "storyboard.json"), board);
  return board;
}

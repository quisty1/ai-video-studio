import type { Word, Block } from "../core/schema.js";

export const normalize = (s: string) =>
  s
    .toLocaleLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^\p{L}\p{N}]/gu, "");
export const tokenize = (s: string) =>
  s.match(/[\p{L}\p{N}]+(?:[-'][\p{L}\p{N}]+)*/gu) ?? [];
const similar = (a: string, b: string) =>
  a === b ||
  (a.length >= 6 && b.length >= 6 && a.slice(0, 6) === b.slice(0, 6));

/** LCS is monotonic: repeated phrases cannot jump back in the recording. */
export function alignScript(
  script: string,
  words: Word[],
  duration: number,
): Block[] {
  const paragraphs = script
    .trim()
    .split(/\n\s*\n/)
    .flatMap((p) => {
      const sentences = p.trim().match(/[^.!?]+[.!?]*/g) ?? [p];
      const groups: string[] = [];
      let group = "";
      for (const s of sentences) {
        if (group && tokenize(group + s).length > 65) {
          groups.push(group.trim());
          group = "";
        }
        group += " " + s;
      }
      if (group.trim()) groups.push(group.trim());
      return groups;
    })
    .filter(Boolean);
  const sections = paragraphs.map((text) => ({
    text,
    tokens: tokenize(text).map(normalize),
  }));
  const a = sections.flatMap((s) => s.tokens);
  const b = words.map((w) => normalize(w.text));
  if (a.length * b.length > 50_000_000)
    throw new Error(
      "Alignment input exceeds 50M cells. Split lessons longer than about 60 minutes.",
    );
  const stride = b.length + 1;
  const dp = new Uint16Array((a.length + 1) * stride);
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i * stride + j] = similar(a[i - 1]!, b[j - 1]!)
        ? dp[(i - 1) * stride + j - 1]! + 1
        : Math.max(dp[(i - 1) * stride + j]!, dp[i * stride + j - 1]!);
  const matches = new Map<number, number>();
  let i = a.length,
    j = b.length;
  while (i > 0 && j > 0) {
    if (similar(a[i - 1]!, b[j - 1]!)) {
      matches.set(--i, --j);
    } else if (dp[(i - 1) * stride + j]! >= dp[i * stride + j - 1]!) i--;
    else j--;
  }
  let offset = 0;
  let previous = 0;
  return sections.map((section, index) => {
    const found: number[] = [];
    for (let k = 0; k < section.tokens.length; k++) {
      const hit = matches.get(offset + k);
      if (hit !== undefined) found.push(hit);
    }
    offset += section.tokens.length;
    const first = found[0],
      last = found.at(-1);
    const start = first === undefined ? previous : words[first]!.start;
    const end =
      last === undefined ? start : Math.min(duration, words[last]!.end);
    previous = end;
    return {
      id: `b${String(index + 1).padStart(3, "0")}`,
      text: section.text,
      start,
      end,
      confidence: found.length / Math.max(1, section.tokens.length),
      matchedWords: found.length,
      wordStart: first ?? -1,
      wordEnd: last === undefined ? -1 : last + 1,
    };
  });
}

export function findCue(
  words: Word[],
  quote: string,
  occurrence = 0,
): { start: number; end: number; estimated: boolean } | null {
  const needle = tokenize(quote).map(normalize);
  if (!needle.length) return null;
  const hay = words.map((w) => normalize(w.text));
  let seen = 0;
  for (let i = 0; i <= hay.length - needle.length; i++) {
    if (
      needle.every((n, j) => similar(n, hay[i + j]!)) &&
      seen++ === occurrence
    ) {
      const selected = words.slice(i, i + needle.length);
      return {
        start: selected[0]!.start,
        end: selected.at(-1)!.end,
        estimated: selected.some((w) => w.estimated),
      };
    }
  }
  return null;
}

type WhisperToken = {
  text?: string;
  p?: number;
  offsets?: { from: number; to: number };
};
type WhisperSegment = {
  text?: string;
  offsets?: { from: number; to: number };
  tokens?: WhisperToken[];
};
export function parseWhisper(raw: unknown, duration: number): Word[] {
  const data = raw as { transcription?: WhisperSegment[] };
  if (!Array.isArray(data.transcription))
    throw new Error("Invalid whisper.cpp JSON output");
  const result: Word[] = [];
  for (const segment of data.transcription) {
    const tokens = (segment.tokens ?? []).filter(
      (t) => t.text && !/^\[.*\]$/.test(t.text.trim()),
    );
    // BPE token offsets are approximate; merge continuation tokens into complete words.
    const usable =
      tokens.length > 0 &&
      tokens.every(
        (t) =>
          t.offsets && t.offsets.from >= 0 && t.offsets.to > t.offsets.from,
      );
    if (usable) {
      let current: Word | undefined;
      for (const t of tokens) {
        const text = t.text!;
        if (/^\s/.test(text) || !current) {
          if (current && normalize(current.text)) result.push(current);
          current = {
            text: text.trim(),
            start: t.offsets!.from / 1000,
            end: t.offsets!.to / 1000,
            probability: t.p ?? 0.5,
            estimated: true,
          };
        } else {
          current.text += text;
          current.end = t.offsets!.to / 1000;
          current.probability = Math.min(current.probability, t.p ?? 0.5);
        }
      }
      if (current && normalize(current.text)) result.push(current);
    } else {
      const text = tokenize(segment.text ?? "");
      const from = (segment.offsets?.from ?? 0) / 1000;
      const to = (segment.offsets?.to ?? 0) / 1000;
      text.forEach((t, i) =>
        result.push({
          text: t,
          start: from + ((to - from) * i) / text.length,
          end: from + ((to - from) * (i + 1)) / text.length,
          probability: 0.5,
          estimated: true,
        }),
      );
    }
  }
  return result
    .filter((w) => w.start >= 0 && w.start < duration && w.end > w.start)
    .map((w) => ({ ...w, end: Math.min(duration, w.end) }))
    .sort((a, b) => a.start - b.start);
}

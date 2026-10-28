# AI Video Studio Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans inline. User explicitly delegates technical decisions and asks to proceed without questions.

**Goal:** Build and actually render a reusable local educational video pipeline.
**Architecture:** Native local ASR and media processing; Codex authors semantic storyboard; frame-based Remotion renderer preserves original audio.
**Tech Stack:** TypeScript, React, Remotion, FFmpeg, whisper.cpp.
**Spec:** `docs/design.md`; complete user request archived in `docs/request.ru.txt`.

## Global Constraints

Local processing; no paid API; no speech edits, subtitles or music. Default 1080p30 H.264/AAC.
Immutable source. All creative choices delegated to developer/Codex. Russian documentation.

## Review Focus

- Repeated phrases must align monotonically, without snapping to the first occurrence.
- Uncertain ASR must never acquire fabricated exact timestamps.
- Replacing source/script/style must invalidate only dependent artifacts.
- Odd duration, silent audio, broken media and concurrent invocation must fail clearly.
- Cached scene boundaries must retain exact global video position and continuous audio.

### Task 1: Contracts and safe import
Files: `src/core/*`, `src/pipeline/media.ts`, `tests/contracts.test.ts`.
Interfaces: validated StudioConfig, Storyboard, Transcript; probe(path) → MediaInfo.
- [x] Write failing tests for unsafe lesson paths, empty/malformed scenes, gaps and unsupported input.
- [x] Run red, implement strict schemas, safe paths, hashing and FFprobe checks; run green.

### Task 2: Local transcription and alignment
Files: `src/transcription/*`, `src/pipeline/prepare.ts`, `tests/alignment.test.ts`.
Interfaces: transcribe(wav) → timed words; align(script, transcript) → timed blocks with confidence.
- [x] Write/run failing tests for repeated words, omitted paragraphs and ASR differences.
- [x] Implement monotonic anchors and uncertainty fallback; verify tests and real audio.

### Task 3: Storyboard and visual library
Files: `src/pipeline/storyboard.ts`, `src/remotion/*`, `tests/storyboard.test.ts`.
Interfaces: draft from Analysis; compile(creativePlan, analysis) → Storyboard.
- [x] Test full coverage, anchor mapping and rejected unreviewed plan.
- [x] Implement compiler, deterministic React scenes, bounded text and region layout.

### Task 4: Render, resume and quality gates
Files: `src/rendering/*`, `src/pipeline/verify.ts`, `tests/cache.test.ts`.
Interfaces: render(board, source) → MP4/thumbnail/checkpoints/report.
- [x] Test cache invalidation and range server with actual byte requests.
- [x] Implement scene caching, exact concatenation, source audio mux, decode and PCM checks.

### Task 5: CLI, operating instructions and end-to-end proof
Files: `src/cli.ts`, `scripts/*`, `README.md`, `AGENTS.md`.
- [x] Run real synthetic spoken fixture through whisper and final render with varied scenes.
- [x] Inspect PNG and MP4 metadata, audio continuity, rerun caches, test preview.
- [x] Run all tests/typecheck; document measured results and remaining real-footage validation.

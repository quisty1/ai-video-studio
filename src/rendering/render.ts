import path from "node:path";
import { mkdir, rename, rm, stat } from "node:fs/promises";
import { bundle } from "@remotion/bundler";
import {
  openBrowser,
  renderMedia,
  renderStill,
  selectComposition,
} from "@remotion/renderer";
import {
  ROOT,
  lessonPaths,
  hashFile,
  codeHash,
  json,
  atomic,
  readJson,
  safeFile,
} from "../core/files.js";
import {
  validateStoryboard,
  type Analysis,
  type StudioConfig,
  type Storyboard,
} from "../core/schema.js";
import { run } from "../core/process.js";
import { startMediaServer } from "./server.js";
import { sceneCacheKey, validCache, sealCache } from "./cache.js";
import { verifyExport } from "../pipeline/verify.js";
import { writeReport } from "../pipeline/report.js";

export async function renderLesson(
  board: Storyboard,
  config: StudioConfig,
  preview = false,
) {
  validateStoryboard(board);
  const started = Date.now();
  const p = lessonPaths(board.lessonId);
  const source = await safeFile(p.input, "video.mp4");
  const analysis = await readJson<Analysis>(
    path.join(p.output, "analysis.json"),
  );
  if (
    board.inputKey !== analysis.inputKey ||
    (await hashFile(source)) !== analysis.videoHash ||
    (await hashFile(await safeFile(p.input, "script.txt"))) !==
      analysis.scriptHash
  )
    throw new Error(
      "Source changed. Run prepare and review creative plan again.",
    );
  const visualHash = await codeHash(["src/remotion"]);
  const lockHash = await hashFile(path.join(ROOT, "package-lock.json"));
  const assets: Record<string, string> = {};
  for (const s of board.scenes)
    if (s.media)
      assets[s.media.path] = await hashFile(
        await safeFile(p.input, s.media.path),
      );
  const server = await startMediaServer(p.input);
  let browser: Awaited<ReturnType<typeof openBrowser>> | undefined;
  const profile = preview ? "preview" : "final";
  const scale = preview ? config.preview.scale : 1;
  const crf = preview ? config.preview.crf : config.export.crf;
  let rendered = 0,
    cached = 0;
  try {
    browser = await openBrowser("chrome");
    const bundleKey = sceneCacheKey({ visualHash, lockHash });
    const bundleDir = path.join(ROOT, ".cache", "bundles", bundleKey);
    try {
      await stat(path.join(bundleDir, "complete.json"));
      await stat(path.join(bundleDir, "index.html"));
      console.log("Remotion bundle: кэш.");
    } catch {
      console.log("Сборка Remotion bundle…");
      await bundle({
        entryPoint: path.join(ROOT, "src/remotion/index.tsx"),
        outDir: bundleDir,
      });
      await json(path.join(bundleDir, "complete.json"), { bundleKey });
    }
    const props = {
      board,
      style: config.style,
      sourceUrl: server.url + "video.mp4",
      assetsBaseUrl: server.url,
      previewAudio: false,
    };
    const composition = await selectComposition({
      serveUrl: bundleDir,
      id: "Lesson",
      inputProps: props,
      puppeteerInstance: browser,
    });
    const sceneDir = path.join(p.cache, "scenes");
    await mkdir(sceneDir, { recursive: true });
    const checkpoints = path.join(
      p.output,
      preview ? "preview-checkpoints" : "checkpoints",
    );
    await mkdir(checkpoints, { recursive: true });
    const segments: string[] = [];
    const pictures: { file: string; heading: string; frame: number }[] = [];
    for (let i = 0; i < board.scenes.length; i++) {
      const s = board.scenes[i]!;
      const key = sceneCacheKey({
        scene: s,
        videoHash: analysis.videoHash,
        assetsHash: s.media ? assets[s.media.path] : null,
        codeHash: visualHash,
        lockHash,
        style: config.style,
        export: {
          fps: board.fps,
          width: board.width,
          height: board.height,
          crf,
        },
        preview,
        scale,
      });
      const segment = path.join(sceneDir, `${key}.mp4`);
      segments.push(segment);
      if (await validCache(segment, key)) {
        cached++;
        console.log(`[${i + 1}/${board.scenes.length}] ${s.id}: кэш`);
      } else {
        console.log(
          `[${i + 1}/${board.scenes.length}] ${s.id}: ${s.type} / ${s.layout}`,
        );
        let success = false;
        for (let attempt = 0; attempt <= config.render.retries; attempt++) {
          const temp = segment + ".partial.mp4";
          try {
            await renderMedia({
              serveUrl: bundleDir,
              composition,
              inputProps: props,
              puppeteerInstance: browser,
              codec: "h264",
              outputLocation: temp,
              frameRange: [s.startFrame, s.endFrame - 1],
              muted: true,
              concurrency: config.render.concurrency,
              crf,
              scale,
              pixelFormat: "yuv420p",
              x264Preset: "fast",
              offthreadVideoThreads: config.render.concurrency,
              offthreadVideoCacheSizeInBytes: 256 * 1024 * 1024,
              timeoutInMilliseconds: 60000,
            });
            await rename(temp, segment);
            await sealCache(segment, key);
            success = true;
            break;
          } catch (error) {
            await rm(temp, { force: true });
            if (attempt === config.render.retries) throw error;
            console.log(`Повтор сцены ${s.id}: ${String(error).slice(0, 200)}`);
          }
        }
        if (!success) throw new Error(`Render failed: ${s.id}`);
        rendered++;
      }
      const frame = Math.max(
        s.startFrame,
        s.endFrame -
          Math.max(
            1,
            Math.min(
              Math.round(board.fps * 0.5),
              Math.floor((s.endFrame - s.startFrame) / 3),
            ),
          ),
      );
      const image = path.join(
        checkpoints,
        `${String(i + 1).padStart(3, "0")}-${s.id}.png`,
      );
      const pictureKey = sceneCacheKey({ key, frame });
      if (!(await validCache(image, pictureKey))) {
        await renderStill({
          serveUrl: bundleDir,
          composition,
          inputProps: props,
          puppeteerInstance: browser,
          frame,
          output: image,
          imageFormat: "png",
          scale: 0.5,
        });
        await sealCache(image, pictureKey);
      }
      pictures.push({ file: path.basename(image), heading: s.heading, frame });
      await json(path.join(p.output, "render-state.json"), {
        profile,
        completed: i + 1,
        total: board.scenes.length,
        lastScene: s.id,
        updated: new Date().toISOString(),
      });
    }
    const escape = (s: string) =>
      s.replace(
        /[&<>"']/g,
        (c) =>
          ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
          })[c]!,
      );
    await atomic(
      path.join(checkpoints, "index.html"),
      `<!doctype html><meta charset="utf-8"><title>Контрольные кадры</title><style>body{background:#10141d;color:#f4f6fa;font:18px Arial;margin:40px}main{display:grid;grid-template-columns:repeat(2,1fr);gap:30px}img{width:100%}figure{margin:0}a{color:#a7ef75}</style><h1>${escape(board.title)}</h1><main>${pictures.map((p) => `<figure><a href="${encodeURIComponent(p.file)}"><img src="${encodeURIComponent(p.file)}"></a><figcaption>${escape(p.heading)} · ${(p.frame / board.fps).toFixed(2)} с</figcaption></figure>`).join("")}</main>`,
    );
    const thumbFrame = Math.min(
      board.durationInFrames - 1,
      Math.round(board.fps * 1.5),
    );
    await renderStill({
      serveUrl: bundleDir,
      composition,
      inputProps: props,
      puppeteerInstance: browser,
      frame: thumbFrame,
      output: path.join(
        p.output,
        preview ? "preview-thumbnail.png" : "thumbnail.png",
      ),
      imageFormat: "png",
    });
    const list = path.join(p.cache, `${profile}-concat.txt`);
    // Paths are hashes under a known directory; quote apostrophes in the user's project path.
    await atomic(
      list,
      segments.map((s) => `file '${s.replace(/'/g, "'\\''")}'`).join("\n") +
        "\n",
    );
    const temp = path.join(p.output, `${profile}.partial.mp4`);
    const audioArgs =
      analysis.media.audioCodec === "aac"
        ? ["-c:a", "copy"]
        : ["-c:a", "aac", "-b:a", config.export.audioBitrate];
    await run("ffmpeg", [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      list,
      "-i",
      source,
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      "-c:v",
      "copy",
      ...audioArgs,
      "-map_metadata",
      "-1",
      "-movflags",
      "+faststart",
      temp,
    ]);
    const quality = await verifyExport(
      temp,
      source,
      board,
      analysis.media,
      p.cache,
      scale,
    );
    const final = path.join(p.output, `${profile}.mp4`);
    await rename(temp, final);
    const stats = { rendered, cached, seconds: (Date.now() - started) / 1000 };
    await writeReport(board, quality, stats, preview);
    await json(path.join(p.output, "render-state.json"), {
      profile,
      status: "complete",
      ...stats,
      updated: new Date().toISOString(),
    });
    console.log(`Готово: ${final}`);
    return { file: final, quality, stats };
  } finally {
    try {
      await browser?.close({ silent: true });
    } finally {
      await server.close();
    }
  }
}

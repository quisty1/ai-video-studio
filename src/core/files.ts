import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import {
  mkdir,
  readFile,
  rename,
  writeFile,
  open,
  rm,
  realpath,
  readdir,
} from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { configSchema } from "./schema.js";

export const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
export function lessonPaths(id: string) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(id))
    throw new Error("Invalid lesson ID; use lesson-01");
  return {
    id,
    input: path.join(ROOT, "input", id),
    output: path.join(ROOT, "output", id),
    cache: path.join(ROOT, ".cache", id),
  };
}
export async function readJson<T = unknown>(file: string): Promise<T> {
  return JSON.parse(await readFile(file, "utf8")) as T;
}
export async function atomic(file: string, data: string | Uint8Array) {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${randomUUID()}.tmp`;
  await writeFile(tmp, data);
  await rename(tmp, file);
}
export async function json(file: string, value: unknown) {
  await atomic(file, JSON.stringify(value, null, 2) + "\n");
}
export const digest = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
export async function hashFile(file: string) {
  const h = createHash("sha256");
  for await (const chunk of createReadStream(file)) h.update(chunk);
  return h.digest("hex");
}
export async function loadConfig() {
  return configSchema.parse(
    await readJson(path.join(ROOT, "config/studio.json")),
  );
}
export async function safeFile(base: string, relative: string) {
  const root = await realpath(base);
  const file = await realpath(path.resolve(base, relative));
  if (!file.startsWith(root + path.sep))
    throw new Error("File escapes lesson folder");
  return file;
}
export async function withLessonLock<T>(
  id: string,
  fn: () => Promise<T>,
): Promise<T> {
  const p = lessonPaths(id);
  await mkdir(p.cache, { recursive: true });
  const lock = path.join(p.cache, "lock");
  let handle;
  try {
    handle = await open(lock, "wx");
  } catch {
    throw new Error(
      `Lesson ${id} is locked. Inspect ${lock}; remove only if its PID is no longer running.`,
    );
  }
  try {
    await handle.writeFile(
      JSON.stringify({ pid: process.pid, started: new Date().toISOString() }),
    );
    return await fn();
  } finally {
    await handle.close();
    await rm(lock, { force: true });
  }
}
export async function codeHash(dirs = ["src", "config"]) {
  const entries: string[] = [];
  async function walk(dir: string) {
    for (const e of (await readdir(dir, { withFileTypes: true })).sort((a, b) =>
      a.name.localeCompare(b.name),
    )) {
      const f = path.join(dir, e.name);
      if (e.isDirectory()) await walk(f);
      else entries.push(`${f}:${await hashFile(f)}`);
    }
  }
  for (const d of dirs) await walk(path.join(ROOT, d));
  return digest(entries);
}

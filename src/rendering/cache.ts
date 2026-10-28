import { digest, hashFile, readJson, json } from "../core/files.js";
export const sceneCacheKey = (inputs: unknown) => digest(inputs);
export async function validCache(file: string, key: string) {
  try {
    const m = await readJson<{ key: string; sha256: string }>(file + ".json");
    return m.key === key && m.sha256 === (await hashFile(file));
  } catch {
    return false;
  }
}
export async function sealCache(file: string, key: string) {
  await json(file + ".json", { key, sha256: await hashFile(file) });
}

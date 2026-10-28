import { spawn } from "node:child_process";
export async function run(
  binary: string,
  args: string[],
  options: { log?: boolean; timeout?: number; captureStderr?: boolean } = {},
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      setTimeout(() => child.kill("SIGKILL"), 3000).unref();
    }, options.timeout ?? 3_600_000);
    child.stdout.on("data", (b) => {
      out += b;
      if (out.length > 32_000_000) {
        child.kill();
        reject(new Error("Process output limit exceeded"));
      }
      if (options.log) process.stdout.write(b);
    });
    child.stderr.on("data", (b) => {
      err = (err + b).slice(-16000);
      if (options.log) process.stderr.write(b);
    });
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(new Error(`${binary}: ${e.message}. Run npm run setup.`));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(options.captureStderr ? out + err : out);
      else reject(new Error(`${binary} exited ${code}: ${err.slice(-6000)}`));
    });
  });
}

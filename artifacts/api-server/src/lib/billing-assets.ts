import { readFile } from "node:fs/promises";
import path from "node:path";

export async function billingAsset(name: string): Promise<Buffer> {
  for (const root of [process.cwd(), path.resolve(process.cwd(), "artifacts/api-server")]) {
    try { return await readFile(path.join(root, "assets", name)); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  }
  throw new Error(`Missing billing asset: ${name}`);
}

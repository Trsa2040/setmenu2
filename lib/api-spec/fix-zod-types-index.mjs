/**
 * Post-codegen fix: removes type exports from lib/api-zod/src/generated/types/index.ts
 * that conflict with zod schema exports already in lib/api-zod/src/generated/api.ts.
 *
 * Orval generates both a zod schema (value) and a TypeScript type with the same name,
 * causing TS2308 "already exported a member" when both are re-exported from the index.
 * This script strips the duplicate type-only re-exports after every codegen run.
 */
import { readFileSync, readdirSync, writeFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

const typesIndexPath = resolve(__dirname, "../../lib/api-zod/src/generated/types/index.ts");
const apiZodPath     = resolve(__dirname, "../../lib/api-zod/src/generated/api.ts");

// Collect all names exported as `export const NAME` from api.ts
const apiContent   = readFileSync(apiZodPath, "utf8");
const zodExports   = new Set(
  [...apiContent.matchAll(/^export const (\w+)\s*=/gm)].map(m => m[1])
);

// Read types/index.ts and drop re-export lines whose name exists in api.ts
const indexContent = readFileSync(typesIndexPath, "utf8");
const lines        = indexContent.split("\n");

const filtered = lines.filter(line => {
  // Match: export * from "./someCamelName";
  const m = line.match(/^export \* from ["']\.\/([^"']+)["'];?/);
  if (!m) return true; // keep non-matching lines

  // Derive the PascalCase export name from the file name
  // e.g. "updateRestaurantAdminNotesBody" → "UpdateRestaurantAdminNotesBody"
  const fileName   = m[1]; // e.g. "updateRestaurantAdminNotesBody"
  const pascalName = fileName.charAt(0).toUpperCase() + fileName.slice(1);

  if (zodExports.has(pascalName)) {
    console.log(`[fix-zod-types-index] removing conflicting re-export: ${line.trim()}`);
    return false; // strip it
  }
  return true;
});

writeFileSync(typesIndexPath, filtered.join("\n"), "utf8");
// Binary component schemas generate Blob aliases. This shared server package
// intentionally excludes DOM globals, so bind those aliases to Node's Blob.
for (const name of readdirSync(dirname(typesIndexPath))) {
  if (!name.endsWith(".ts")) continue;
  const path = resolve(dirname(typesIndexPath), name);
  const content = readFileSync(path, "utf8");
  if (/export type \w+ = Blob;/.test(content) && !content.includes('from "node:buffer"')) {
    writeFileSync(path, `import type { Blob } from "node:buffer";\n${content}`, "utf8");
  }
}
console.log("[fix-zod-types-index] done.");

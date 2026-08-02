// Stage Monaco's runtime assets (the AMD `min/vs` bundle, including the editor
// web worker) into public/ so Next serves them from the SAME ORIGIN. This is
// what makes the editor work OFFLINE on the event LAN — no CDN dependency.
//
// Runs on predev / prebuild / postinstall. Idempotent; safe to re-run.
import { cp, mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const frontend = join(here, "..");

let monacoPkg;
try {
  monacoPkg = dirname(require.resolve("monaco-editor/package.json"));
} catch {
  console.warn("[copy-monaco] monaco-editor not installed yet — skipping");
  process.exit(0);
}

const src = join(monacoPkg, "min", "vs");
const dest = join(frontend, "public", "monaco", "vs");

await rm(dest, { recursive: true, force: true });
await mkdir(dirname(dest), { recursive: true });
await cp(src, dest, { recursive: true });

const { version } = require("monaco-editor/package.json");
console.log(`[copy-monaco] monaco-editor@${version} → public/monaco/vs`);

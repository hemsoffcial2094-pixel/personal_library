import { cpSync, copyFileSync, existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const pdfjsRoot = dirname(require.resolve("pdfjs-dist/package.json"));
const targetRoot = join(process.cwd(), "public", "pdfjs");

mkdirSync(targetRoot, { recursive: true });

const worker = join(pdfjsRoot, "build", "pdf.worker.min.mjs");
if (!existsSync(worker)) {
  throw new Error("PDF.js worker was not found. Run npm install first.");
}
copyFileSync(worker, join(targetRoot, "pdf.worker.min.mjs"));

for (const dir of ["cmaps", "standard_fonts", "wasm"]) {
  const source = join(pdfjsRoot, dir);
  if (existsSync(source)) {
    cpSync(source, join(targetRoot, dir), { recursive: true });
  }
}

console.log("PDF.js assets copied to public/pdfjs");

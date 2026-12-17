#!/usr/bin/env node
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const testsDir = path.join(rootDir, "tests");

const REQUIRED_CODES = [
  ...Array.from({ length: 13 }, (_, i) => `B${i + 1}`),
  ...Array.from({ length: 8 }, (_, i) => `W${i + 1}`),
  ...Array.from({ length: 6 }, (_, i) => `C${i + 1}`),
  ...Array.from({ length: 11 }, (_, i) => `O${i + 1}`),
  ...Array.from({ length: 5 }, (_, i) => `K${i + 1}`),
  ...Array.from({ length: 6 }, (_, i) => `M${i + 1}`),
  ...Array.from({ length: 5 }, (_, i) => `V${i + 1}`),
  ...Array.from({ length: 5 }, (_, i) => `N${i + 1}`),
  ...Array.from({ length: 5 }, (_, i) => `L${i + 1}`),
  ...Array.from({ length: 5 }, (_, i) => `S${i + 1}`),
  ...Array.from({ length: 4 }, (_, i) => `P${i + 1}`),
];

function walkTests(dir) {
  const files = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      files.push(...walkTests(full));
    } else if (entry.endsWith(".test.ts")) {
      files.push(full);
    }
  }
  return files;
}

const found = new Set();
const tagRe = /\[([A-Z]\d+)\]/g;

for (const file of walkTests(testsDir)) {
  const content = readFileSync(file, "utf8");
  for (const match of content.matchAll(tagRe)) {
    if (match[1]) found.add(match[1]);
  }
}

const missing = REQUIRED_CODES.filter((code) => !found.has(code));
if (missing.length > 0) {
  console.error(`check-spec-coverage failed; missing test tags: ${missing.join(", ")}`);
  process.exit(1);
}

console.log(`check-spec-coverage: OK (${REQUIRED_CODES.length} rule codes covered).`);

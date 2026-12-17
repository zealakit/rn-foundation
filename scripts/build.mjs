#!/usr/bin/env node
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const rootDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const tscBin = path.join(rootDir, "node_modules", ".bin", "tsc");

function runTsc(tsconfig) {
  const result = spawnSync(tscBin, ["-p", tsconfig], {
    cwd: rootDir,
    shell: process.platform === "win32",
    stdio: "inherit",
  });

  if (result.error) {
    console.error(`build: could not run tsc for ${tsconfig}: ${result.error.message}`);
    process.exit(1);
  }

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

rmSync(path.join(rootDir, "dist"), { recursive: true, force: true });

runTsc("tsconfig.esm.json");
runTsc("tsconfig.cjs.json");

mkdirSync(path.join(rootDir, "dist", "esm"), { recursive: true });
mkdirSync(path.join(rootDir, "dist", "cjs"), { recursive: true });

writeFileSync(path.join(rootDir, "dist", "esm", "package.json"), '{\n  "type": "module"\n}\n');
writeFileSync(path.join(rootDir, "dist", "cjs", "package.json"), '{\n  "type": "commonjs"\n}\n');

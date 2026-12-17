#!/usr/bin/env node
/**
 * Manual npm publish for @zealakit/rn-foundation.
 *
 *   pnpm npm:publish:check
 *   pnpm npm:publish [--tag beta]
 *   pnpm release:check
 *   pnpm release
 *   pnpm release:beta
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const VERSION_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

type PackageJson = {
  name?: string;
  version?: string;
  private?: boolean;
  license?: string;
  files?: string[];
  exports?: unknown;
  publishConfig?: {
    access?: string;
    provenance?: boolean;
  };
};

function fail(message: string): never {
  console.error(`npm-publish: ${message}`);
  process.exit(1);
}

function run(command: string, args: string[], inherit = true): string {
  const result = spawnSync(command, args, {
    cwd: PROJECT_ROOT,
    encoding: "utf8",
    stdio: inherit ? "inherit" : ["ignore", "pipe", "pipe"],
  });
  if (result.error) {
    fail(`could not run ${command}: ${result.error.message}`);
  }
  if (result.status !== 0) {
    fail(`\`${command} ${args.join(" ")}\` failed with exit code ${result.status ?? 1}.`);
  }
  return result.stdout ?? "";
}

function parseArgs(argv: string[]): { mode: "check" | "publish"; tag: string | undefined } {
  let mode: "check" | "publish" = "check";
  let tag: string | undefined;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "check" || arg === "--dry-run") {
      mode = "check";
    } else if (arg === "publish" || arg === "--publish") {
      mode = "publish";
    } else if (arg === "--tag") {
      const next = argv[i + 1];
      if (!next || next.startsWith("-")) {
        fail("--tag requires a value (for example `--tag beta`).");
      }
      tag = next;
      i += 1;
    } else if (arg === "-h" || arg === "--help") {
      console.log(`Usage:
  pnpm npm:publish:check
  pnpm npm:publish [--tag <tag>]
  pnpm release:check
  pnpm release
  pnpm release:beta`);
      process.exit(0);
    } else {
      fail(`unknown argument "${arg}".`);
    }
  }

  return { mode, tag };
}

function validateManifest(): PackageJson {
  const pkgPath = path.join(PROJECT_ROOT, "package.json");
  const manifest = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as PackageJson;

  if (manifest.name !== "@zealakit/rn-foundation") {
    fail(`expected package name "@zealakit/rn-foundation", got "${manifest.name ?? ""}".`);
  }
  if (!manifest.version || !VERSION_RE.test(manifest.version)) {
    fail(`invalid package version "${manifest.version ?? ""}".`);
  }
  if (!manifest.files?.length || !manifest.exports) {
    fail("package.json must define both `files` and `exports`.");
  }
  if (manifest.publishConfig?.access !== "public") {
    fail('package.json must set `publishConfig.access` to "public".');
  }

  return manifest;
}

const { mode, tag } = parseArgs(process.argv.slice(2));
const manifest = validateManifest();
const version = manifest.version as string;

console.log(`Running pre-publish checks for ${manifest.name}@${version}...`);
run("pnpm", ["check"]);
run("pnpm", ["check:publish"]);

if (mode === "check") {
  const tagNote = tag ? ` (dist-tag: ${tag})` : "";
  console.log(`Pre-publish check passed for ${manifest.name}@${version}${tagNote}.`);
  process.exit(0);
}

if (manifest.private === true) {
  fail(
    'Refusing to publish: package.json still has `"private": true`. Remove `"private"` deliberately before publishing.',
  );
}

const whoami = spawnSync("npm", ["whoami"], { cwd: PROJECT_ROOT, encoding: "utf8" });
if (whoami.status !== 0) {
  fail("not authenticated with npm (`npm whoami` failed). Run `npm login` first.");
}

const existing = spawnSync("npm", ["view", `${manifest.name}@${version}`, "version"], {
  cwd: PROJECT_ROOT,
  encoding: "utf8",
});
if (existing.status === 0 && existing.stdout.trim() === version) {
  fail(`${manifest.name}@${version} is already published on npm.`);
}

const isCi = Boolean(process.env.CI);
const resolvedTag =
  tag ??
  /-(alpha|beta|rc|next)\./i.exec(version)?.[1]?.toLowerCase() ??
  (version.includes("-") ? "next" : undefined);
const publishArgs = [
  "publish",
  "--access",
  "public",
  "--no-git-checks",
  ...(isCi ? ["--provenance"] : ["--no-provenance"]),
  ...(resolvedTag ? ["--tag", resolvedTag] : []),
];
console.log(
  `Publishing ${manifest.name}@${version}${resolvedTag ? ` (tag: ${resolvedTag})` : ""}...`,
);
run("pnpm", publishArgs);

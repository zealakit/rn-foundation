#!/usr/bin/env node
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const pkg = JSON.parse(readFileSync(path.join(rootDir, "package.json"), "utf8"));
const versionFile = readFileSync(path.join(rootDir, "src", "shared", "version.ts"), "utf8");

const errors = [];

if (
  pkg.dependencies !== undefined ||
  pkg.optionalDependencies !== undefined ||
  pkg.bundledDependencies !== undefined ||
  pkg.bundleDependencies !== undefined
) {
  errors.push("package.json must not declare runtime, optional, or bundled dependencies.");
}

for (const peer of ["react", "react-native", "react-native-webview"]) {
  if (!pkg.peerDependencies?.[peer]) {
    errors.push(`Missing peerDependencies.${peer}.`);
  }
  if (pkg.peerDependenciesMeta?.[peer]?.optional !== true) {
    errors.push(`peerDependenciesMeta.${peer}.optional must be true.`);
  }
}

if (pkg.sideEffects !== false) {
  errors.push("package.json sideEffects must be false.");
}

if (pkg.publishConfig?.access !== "public" || pkg.publishConfig?.provenance !== true) {
  errors.push("publishConfig must set access: public and provenance: true.");
}

for (const forbiddenScript of [
  "preinstall",
  "install",
  "postinstall",
  "preprepare",
  "prepare",
  "postprepare",
  "prepublish",
]) {
  if (pkg.scripts?.[forbiddenScript] !== undefined) {
    errors.push(`Forbidden lifecycle script "${forbiddenScript}" (S6).`);
  }
}

const versionMatch = /export const VERSION = "([^"]+)";/.exec(versionFile);
if (!versionMatch || versionMatch[1] !== pkg.version) {
  errors.push(
    `VERSION in src/shared/version.ts (${versionMatch?.[1]}) does not match package.json (${pkg.version}).`,
  );
}

const expectedEntries = [
  ".",
  "./webview",
  "./webview-bootstrap",
  "./webview-client",
  "./overlay",
  "./keyboard",
  "./measure",
  "./viewport",
  "./announcer",
  "./app-state",
];

for (const entry of expectedEntries) {
  const exp = pkg.exports?.[entry];
  if (
    !exp?.import?.types ||
    !exp?.import?.default ||
    !exp?.require?.types ||
    !exp?.require?.default
  ) {
    errors.push(
      `exports["${entry}"] must declare symmetric import and require { types, default } blocks.`,
    );
    continue;
  }
  if (existsSync(path.join(rootDir, "dist"))) {
    for (const target of [
      exp.import.types,
      exp.import.default,
      exp.require.types,
      exp.require.default,
    ]) {
      if (!existsSync(path.join(rootDir, target))) {
        errors.push(`Missing built target ${target} for exports["${entry}"].`);
      }
    }
  }
}

if (pkg.exports?.["./package.json"] !== "./package.json") {
  errors.push('exports["./package.json"] must equal "./package.json".');
}

if (errors.length > 0) {
  console.error("check-package failed:");
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log("check-package: OK.");

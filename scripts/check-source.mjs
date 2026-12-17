#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const rootDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const srcDir = path.join(rootDir, "src");

const KEBAB_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SUBPATHS = new Set([
  "webview",
  "webview-bootstrap",
  "webview-client",
  "overlay",
  "keyboard",
  "measure",
  "viewport",
  "announcer",
  "app-state",
]);

const BANNED_GLOBALS = new Set([
  "URL",
  "TextEncoder",
  "TextDecoder",
  "crypto",
  "structuredClone",
  "AbortSignal",
  "MessageEvent",
  "window",
  "document",
  "HTMLElement",
]);

const ALLOWED_EXTERNALS = {
  types: new Set(),
  shared: new Set(),
  root: new Set(),
  "webview-bootstrap": new Set(),
  "webview-client": new Set(),
  webview: new Set(["react"]),
  measure: new Set(["react"]),
  overlay: new Set(["react", "react-native"]),
  keyboard: new Set(["react", "react-native"]),
  viewport: new Set(["react", "react-native"]),
  announcer: new Set(["react", "react-native"]),
  "app-state": new Set(["react", "react-native"]),
};

const REGEX_PREV_KEYWORDS = new Set([
  "return",
  "throw",
  "case",
  "typeof",
  "void",
  "delete",
  "in",
  "instanceof",
  "await",
  "yield",
  "else",
  "do",
  "new",
]);

const errors = [];

function walk(dir) {
  const entries = readdirSync(dir);
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry);
    const st = statSync(fullPath);
    if (st.isDirectory()) {
      if (!KEBAB_RE.test(entry)) {
        errors.push(`Directory name must be kebab-case: ${path.relative(rootDir, fullPath)}`);
      }
      files.push(...walk(fullPath));
    } else if (entry.endsWith(".ts") || entry.endsWith(".tsx")) {
      const base = entry.replace(/\.(d\.ts|ts|tsx)$/, "");
      if (!KEBAB_RE.test(base)) {
        errors.push(`File name must be kebab-case: ${path.relative(rootDir, fullPath)}`);
      }
      files.push(fullPath);
    }
  }
  return files;
}

function getBucket(relPath) {
  const parts = relPath.split(path.sep);
  if (parts[0] !== "src") return "other";
  if (parts.length === 2 && parts[1] === "index.ts") return "root";
  if (parts[1] === "internal") return `internal:${parts[2] ?? ""}`;
  return parts[1] ?? "other";
}

function canStartRegex(code, slashIdx) {
  let k = slashIdx - 1;
  while (k >= 0 && /\s/.test(code[k])) {
    k -= 1;
  }
  if (k < 0) return true;
  const ch = code[k];
  if ("([{:;,=!?&|~^+-*%<>".includes(ch)) {
    return true;
  }
  if (/[A-Za-z0-9_$]/.test(ch)) {
    let start = k;
    while (start > 0 && /[A-Za-z0-9_$]/.test(code[start - 1])) {
      start -= 1;
    }
    const word = code.slice(start, k + 1);
    return REGEX_PREV_KEYWORDS.has(word);
  }
  return false;
}

function stripCommentsAndStrings(code, preserveStrings = false) {
  let out = "";
  let i = 0;
  const n = code.length;
  const templateBraceDepths = [];
  let braceDepth = 0;

  while (i < n) {
    const ch = code[i];
    const next = code[i + 1];

    if (ch === "/" && next === "/") {
      out += "  ";
      i += 2;
      while (i < n && code[i] !== "\n") {
        out += " ";
        i += 1;
      }
      continue;
    }

    if (ch === "/" && next === "*") {
      out += "  ";
      i += 2;
      while (i < n && !(code[i] === "*" && code[i + 1] === "/")) {
        out += code[i] === "\n" ? "\n" : " ";
        i += 1;
      }
      if (i < n) {
        out += "  ";
        i += 2;
      }
      continue;
    }

    if (ch === "/" && canStartRegex(code, i)) {
      out += " ";
      i += 1;
      let inClass = false;
      while (i < n) {
        const c = code[i];
        if (c === "\\") {
          out += "  ";
          i += 2;
          continue;
        }
        if (c === "[") inClass = true;
        else if (c === "]") inClass = false;
        else if (c === "/" && !inClass) {
          out += " ";
          i += 1;
          while (i < n && /[a-z]/i.test(code[i])) {
            out += " ";
            i += 1;
          }
          break;
        }
        out += c === "\n" ? "\n" : " ";
        i += 1;
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      const quote = ch;
      out += preserveStrings ? quote : " ";
      i += 1;
      while (i < n) {
        const c = code[i];
        if (c === "\\") {
          out += preserveStrings ? c + (code[i + 1] ?? "") : "  ";
          i += 2;
          continue;
        }
        if (c === quote) {
          out += preserveStrings ? quote : " ";
          i += 1;
          break;
        }
        out += preserveStrings ? c : c === "\n" ? "\n" : " ";
        i += 1;
      }
      continue;
    }

    if (ch === "`") {
      out += " ";
      i += 1;
      while (i < n) {
        const c = code[i];
        if (c === "\\") {
          out += "  ";
          i += 2;
          continue;
        }
        if (c === "$" && code[i + 1] === "{") {
          out += "${";
          i += 2;
          braceDepth += 1;
          templateBraceDepths.push(braceDepth);
          break;
        }
        if (c === "`") {
          out += " ";
          i += 1;
          break;
        }
        out += c === "\n" ? "\n" : " ";
        i += 1;
      }
      continue;
    }

    if (ch === "{") {
      braceDepth += 1;
      out += ch;
      i += 1;
      continue;
    }

    if (ch === "}") {
      const top = templateBraceDepths[templateBraceDepths.length - 1];
      if (top !== undefined && braceDepth === top) {
        templateBraceDepths.pop();
        braceDepth -= 1;
        out += "}";
        i += 1;
        while (i < n) {
          const c = code[i];
          if (c === "\\") {
            out += "  ";
            i += 2;
            continue;
          }
          if (c === "$" && code[i + 1] === "{") {
            out += "${";
            i += 2;
            braceDepth += 1;
            templateBraceDepths.push(braceDepth);
            break;
          }
          if (c === "`") {
            out += " ";
            i += 1;
            break;
          }
          out += c === "\n" ? "\n" : " ";
          i += 1;
        }
        continue;
      }
      braceDepth = Math.max(0, braceDepth - 1);
      out += ch;
      i += 1;
      continue;
    }

    out += ch;
    i += 1;
  }
  return out;
}

function extractSpecifiers(content) {
  const clean = stripCommentsAndStrings(content, true);
  const specifiers = new Set();
  const staticRe =
    /\b(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\bfrom\s*)?["']([^"']+)["']/g;
  const callRe = /\b(?:import|require)\s*\(\s*["']([^"']+)["']\s*\)/g;
  for (const match of clean.matchAll(staticRe)) {
    if (match[1]) specifiers.add(match[1]);
  }
  for (const match of clean.matchAll(callRe)) {
    if (match[1]) specifiers.add(match[1]);
  }
  return Array.from(specifiers);
}

function checkSpecifiers(filePath, relPath, content) {
  if (relPath === path.join("src", "webview-bootstrap", "generated-script.ts")) {
    return;
  }
  const bucket = getBucket(relPath);
  const specifiers = extractSpecifiers(content);

  for (const spec of specifiers) {
    if (spec === "react-native-webview" || spec.startsWith("react-native-webview/")) {
      errors.push(`${relPath}: forbidden import "${spec}" (Rule 7).`);
      continue;
    }

    if (spec.startsWith(".")) {
      if (!spec.endsWith(".js")) {
        errors.push(`${relPath}: relative import "${spec}" must use explicit .js extension.`);
      }
      const targetAbs = path.resolve(path.dirname(filePath), spec.replace(/\.js$/, ".ts"));
      const targetRel = path.relative(rootDir, targetAbs);
      const targetBucket = getBucket(targetRel);

      if (bucket === "types" && targetBucket !== "types") {
        errors.push(`${relPath}: src/types/ imports only src/types/ (found "${spec}", Rule 1).`);
      }
      if (bucket === "root" && targetBucket !== "types" && targetBucket !== "shared") {
        errors.push(
          `${relPath}: src/index.ts imports only src/types/ and src/shared/ (found "${spec}", Rule 3).`,
        );
      }
      if (SUBPATHS.has(bucket) && SUBPATHS.has(targetBucket) && bucket !== targetBucket) {
        errors.push(`${relPath}: sibling subpath import "${spec}" is forbidden (Rule 4).`);
      }
      if (bucket === "shared" && targetBucket !== "shared" && targetBucket !== "types") {
        errors.push(`${relPath}: src/shared/ cannot import "${spec}".`);
      }
      if (
        bucket.startsWith("internal:") &&
        targetBucket !== bucket &&
        targetBucket !== "shared" &&
        targetBucket !== "types"
      ) {
        errors.push(`${relPath}: ${bucket} cannot import public subpath "${spec}" (Rule 2).`);
      }
      continue;
    }

    const basePkg = spec.startsWith("@")
      ? spec.split("/").slice(0, 2).join("/")
      : spec.split("/")[0];

    if (bucket.startsWith("internal:")) {
      errors.push(`${relPath}: ${bucket} cannot have bare external import "${spec}" (Rule 2).`);
      continue;
    }

    const allowed = ALLOWED_EXTERNALS[bucket];
    if (!allowed || !allowed.has(basePkg)) {
      errors.push(`${relPath}: ${bucket} cannot import "${spec}" (disallowed external package).`);
    }
  }
}

function findPrevNonSpaceChar(text, idx) {
  let k = idx - 1;
  while (k >= 0 && /\s/.test(text[k])) {
    k -= 1;
  }
  return k >= 0 ? text[k] : "";
}

function checkCodeTokens(relPath, content) {
  const isGenerated = relPath === path.join("src", "webview-bootstrap", "generated-script.ts");
  const stripped = stripCommentsAndStrings(content, false);

  const interfaceRe = /(?:^|[;{}])\s*(?:export\s+)?interface\s+([A-Za-z_$][A-Za-z0-9_$]*)/gm;
  for (const match of stripped.matchAll(interfaceRe)) {
    errors.push(`${relPath}: interface declaration "${match[1]}" is banned (Rule 9).`);
  }

  if (isGenerated) {
    return;
  }

  const identRe = /\b([A-Za-z_$][A-Za-z0-9_$]*)\b/g;
  for (const match of stripped.matchAll(identRe)) {
    const name = match[1];
    if (!BANNED_GLOBALS.has(name)) continue;
    const idx = match.index ?? 0;
    const prevText = stripped.slice(Math.max(0, idx - 32), idx).trimEnd();
    if (prevText.endsWith(".")) {
      if (/\bglobalThis\.$/.test(prevText)) {
        errors.push(`${relPath}: banned global access "globalThis.${name}" (Rule 8).`);
      }
      continue;
    }
    const beforeIdent = stripped.slice(0, idx).trimEnd();
    const prevChar = beforeIdent.slice(-1);
    const afterSlice = stripped.slice(idx + name.length).trimStart();
    if (
      (afterSlice.startsWith(":") || afterSlice.startsWith("?:")) &&
      (prevChar === "{" ||
        prevChar === "," ||
        prevChar === ";" ||
        prevChar === "" ||
        /\breadonly$/.test(beforeIdent))
    ) {
      continue;
    }
    errors.push(`${relPath}: banned global "${name}" (Rule 8).`);
  }
}

const files = walk(srcDir);
for (const filePath of files) {
  const relPath = path.relative(rootDir, filePath);
  const content = readFileSync(filePath, "utf8");
  checkSpecifiers(filePath, relPath, content);
  checkCodeTokens(relPath, content);
}

const generatedPath = path.join(rootDir, "src", "webview-bootstrap", "generated-script.ts");
if (!existsSync(generatedPath)) {
  errors.push("src/webview-bootstrap/generated-script.ts is missing.");
} else {
  const bootstrapCheck = spawnSync(
    "node",
    [path.join(rootDir, "scripts", "build-webview-bootstrap.mjs"), "--check"],
    { cwd: rootDir, stdio: "inherit" },
  );
  if (bootstrapCheck.status !== 0) {
    errors.push("src/webview-bootstrap/generated-script.ts failed freshness check.");
  }
}

if (errors.length > 0) {
  console.error("check-source failed:");
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(`check-source: OK (${files.length} source files checked).`);

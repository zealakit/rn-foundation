#!/usr/bin/env node
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const rootDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

function run(command, args, cwd = rootDir) {
  const res = spawnSync(command, args, {
    cwd,
    shell: process.platform === "win32",
    stdio: "inherit",
  });
  if (res.error) {
    console.error(`check-publish: could not run ${command}: ${res.error.message}`);
    process.exit(1);
  }
  if (res.status !== 0) {
    console.error(`check-publish: \`${command} ${args.join(" ")}\` failed.`);
    process.exit(res.status ?? 1);
  }
}

function walkDts(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      out.push(...walkDts(full));
    } else if (entry.endsWith(".d.ts")) {
      out.push(full);
    }
  }
  return out;
}

const packDir = mkdtempSync(path.join(tmpdir(), "rn-foundation-publish-"));

try {
  // 1. Build dual ESM + CJS
  run("node", [path.join(rootDir, "scripts", "build.mjs")]);

  // 2. Verify zero NodeJS / DOM / react-native-webview type leakage in dist/*/*.d.ts
  for (const sub of ["esm", "cjs"]) {
    const dir = path.join(rootDir, "dist", sub);
    for (const dts of walkDts(dir)) {
      const text = readFileSync(dts, "utf8");
      for (const pattern of [
        /react-native-webview/,
        /\bNodeJS\b/,
        /\bAbortSignal\b/,
        /\bMessageEvent\b/,
        /\bHTMLElement\b/,
        /\bwindow\b/,
        /\bdocument\b/,
        /\bURL\b/,
        /\bTextEncoder\b/,
        /\bTextDecoder\b/,
        /\bcrypto\b/,
        /\bstructuredClone\b/,
      ]) {
        if (pattern.test(text)) {
          console.error(
            `check-publish: forbidden ${pattern} leaked into ${path.relative(rootDir, dts)}`,
          );
          process.exit(1);
        }
      }
    }
  }

  // 3. Production DCE (Q4) & subpath isolation (P5) via esbuild
  const rootBundle = await build({
    entryPoints: [path.join(rootDir, "dist", "esm", "index.js")],
    bundle: true,
    write: false,
    format: "esm",
    define: { __DEV__: "false", "process.env.NODE_ENV": '"production"' },
    minify: true,
  });
  const rootText = rootBundle.outputFiles[0]?.text ?? "";
  if (rootText.includes("react-native") || rootText.includes("__zealakitRnBridge")) {
    console.error("check-publish: root bundle leaked RN or bootstrap symbols (P5).");
    process.exit(1);
  }

  const overlayBundle = await build({
    entryPoints: [path.join(rootDir, "dist", "esm", "overlay", "index.js")],
    bundle: true,
    write: false,
    format: "esm",
    external: ["react", "react-native"],
    define: { __DEV__: "false", "process.env.NODE_ENV": '"production"' },
    minify: true,
  });
  const overlayText = overlayBundle.outputFiles[0]?.text ?? "";
  if (
    overlayText.includes("called after dispose") ||
    overlayText.includes("called more than once") ||
    overlayText.includes("received both")
  ) {
    console.error("check-publish: devWarn string survived production DCE (Q4).");
    process.exit(1);
  }

  for (const relMod of ["overlay/stack.js", "overlay/provider.js", "shared/safe-call.js"]) {
    const modBundle = await build({
      entryPoints: [path.join(rootDir, "dist", "esm", relMod)],
      bundle: false,
      write: false,
      format: "esm",
      define: { __DEV__: "false", "process.env.NODE_ENV": '"production"' },
      minify: true,
    });
    const modText = modBundle.outputFiles[0]?.text ?? "";
    if (
      modText.includes("called after dispose") ||
      modText.includes("called more than once") ||
      modText.includes("received both") ||
      modText.includes("callback threw")
    ) {
      console.error(`check-publish: dev warning survived per-module DCE in ${relMod}.`);
      process.exit(1);
    }
  }

  // 4. Pack tarball and run publint + @arethetypeswrong/cli (zero ignored rules)
  const tgzDir = path.join(packDir, "tgz");
  mkdirSync(tgzDir, { recursive: true });
  run("pnpm", ["pack", "--pack-destination", tgzDir]);
  const tarball = readdirSync(tgzDir).find((name) => name.endsWith(".tgz"));
  if (!tarball) {
    console.error("check-publish: pnpm pack produced no .tgz.");
    process.exit(1);
  }
  const tarballPath = path.join(tgzDir, tarball);
  run(path.join(rootDir, "node_modules", ".bin", "publint"), [tarballPath]);
  run(path.join(rootDir, "node_modules", ".bin", "attw"), [tarballPath, "--profile", "node16"]);

  // 5. Extract tarball into a non-"type": "module" consumer fixture
  const consumerDir = path.join(packDir, "consumer");
  const pkgInstallDir = path.join(consumerDir, "node_modules", "@zealakit", "rn-foundation");
  mkdirSync(pkgInstallDir, { recursive: true });
  run("tar", ["-xzf", tarballPath, "-C", pkgInstallDir, "--strip-components=1"]);

  // Verify dev directories, source files, and unused bootstrap entry were not packaged
  for (const forbiddenPath of [
    "docs",
    "plans",
    "_plans",
    "src",
    "tests",
    "scripts",
    "dist/esm/webview-bootstrap/entry.js",
    "dist/cjs/webview-bootstrap/entry.js",
  ]) {
    if (existsSync(path.join(pkgInstallDir, forbiddenPath))) {
      console.error(`check-publish: tarball unexpectedly contains ${forbiddenPath}.`);
      process.exit(1);
    }
  }

  // Symlink react & @types/react & react-native ambient mock for consumer typecheck
  // (No react-native-webview installed!)
  const nmDir = path.join(consumerDir, "node_modules");
  run("ln", ["-s", path.join(rootDir, "node_modules", "react"), path.join(nmDir, "react")]);
  mkdirSync(path.join(nmDir, "@types"), { recursive: true });
  run("ln", [
    "-s",
    path.join(rootDir, "node_modules", "@types", "react"),
    path.join(nmDir, "@types", "react"),
  ]);

  // Cross-format CJS + ESM RnFoundationError identity check (NFR-3, Q2)
  writeFileSync(
    path.join(consumerDir, "cross-format.mjs"),
    `import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { RnFoundationError as EsmErr, isRnFoundationError as isEsm } from "@zealakit/rn-foundation";
const require = createRequire(import.meta.url);
const { RnFoundationError: CjsErr, isRnFoundationError: isCjs } = require("@zealakit/rn-foundation");
const e1 = new EsmErr("INVALID_ARGUMENT", "esm");
const e2 = new CjsErr("MISSING_PROVIDER", "cjs");
assert.equal(e1 instanceof CjsErr, true);
assert.equal(e2 instanceof EsmErr, true);
assert.equal(isCjs(e1), true);
assert.equal(isEsm(e2), true);
console.log("cross-format RnFoundationError: OK");
`,
  );
  run("node", [path.join(consumerDir, "cross-format.mjs")], consumerDir);

  // Consumer TypeScript 7.0.2 + React 19.3.4 + non-"type": "module" smoke check (Q3)
  writeFileSync(
    path.join(consumerDir, "package.json"),
    JSON.stringify({ name: "consumer-smoke", private: true }, null, 2),
  );
  writeFileSync(
    path.join(consumerDir, "tsconfig.json"),
    JSON.stringify(
      {
        compilerOptions: {
          target: "ES2022",
          lib: ["ES2022"],
          module: "ESNext",
          moduleResolution: "bundler",
          jsx: "react-jsx",
          strict: true,
          exactOptionalPropertyTypes: true,
          noEmit: true,
          skipLibCheck: true,
        },
        include: ["smoke.tsx", "rn-stub.d.ts"],
      },
      null,
      2,
    ),
  );
  writeFileSync(
    path.join(consumerDir, "rn-stub.d.ts"),
    `declare module "react-native" {
  import type * as React from "react";
  export class View extends React.Component<{ children?: React.ReactNode }> {
    measureInWindow(cb: (x: number, y: number, w: number, h: number) => void): void;
  }
}
`,
  );
  writeFileSync(
    path.join(consumerDir, "smoke.tsx"),
    `import { View } from "react-native";
import { VERSION, RnFoundationError, isRnFoundationError, type BridgeEmitResult } from "@zealakit/rn-foundation";
import { useWebViewBridge } from "@zealakit/rn-foundation/webview";
import { WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT } from "@zealakit/rn-foundation/webview-bootstrap";
import { createWebViewClient } from "@zealakit/rn-foundation/webview-client";
import { OverlayProvider, useOverlayLayer } from "@zealakit/rn-foundation/overlay";
import { useKeyboard } from "@zealakit/rn-foundation/keyboard";
import { useMeasure } from "@zealakit/rn-foundation/measure";
import { useViewportClass } from "@zealakit/rn-foundation/viewport";
import { useAnnouncer, useScreenReaderEnabled } from "@zealakit/rn-foundation/announcer";
import { useAppState, useAppStateTransition } from "@zealakit/rn-foundation/app-state";

export function ConsumerSmoke() {
  const m1 = useMeasure();
  const m2 = useMeasure<View>();
  const kb = useKeyboard();
  const vp = useViewportClass({ breakpoints: { medium: undefined, expanded: 900 } });
  const ann = useAnnouncer();
  const sr = useScreenReaderEnabled();
  const appState = useAppState();
  useAppStateTransition({ onForeground: () => ann.announce(appState) });
  const layer = useOverlayLayer({ label: "modal" });
  const bridge = useWebViewBridge({
    trust: { mode: "localHtml", lockNavigation: true },
    webViewRef: { current: null },
  });
  const client = createWebViewClient();
  const emitRes: BridgeEmitResult = client.emit("ping" as never, {} as never);
  if (!emitRes.ok) {
    const err: RnFoundationError = emitRes.error;
    void err;
  }

  void VERSION;
  void RnFoundationError;
  void isRnFoundationError;
  void WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT;
  void kb;
  void vp;
  void sr;
  void layer;
  void bridge;
  void client;

  return (
    <OverlayProvider active={true}>
      <View ref={m1.ref} />
      <View ref={m2.ref} />
    </OverlayProvider>
  );
}
`,
  );

  run(
    path.join(rootDir, "node_modules", ".bin", "tsc"),
    ["-p", path.join(consumerDir, "tsconfig.json")],
    consumerDir,
  );
  console.log("consumer TS 7 + React 19 <View ref={ref} /> smoke check: OK");
} finally {
  rmSync(packDir, { recursive: true, force: true });
}

console.log("check-publish: OK.");

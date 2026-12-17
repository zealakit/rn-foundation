# BRD — @zealakit/rn-foundation

Dec 17, 2026 · Huy Edward Nguyen (@nqhed, Nguyen Quang Huy)

## 1. Document info & summary

| Item | Content |
| --- | --- |
| Project | `@zealakit/rn-foundation` — shared non-UI runtime foundation for Expo (Managed/CNG) and React Native |
| Version | 1.4 |
| License | `MIT` |
| Scope | Phase 1 runtime foundation: WebView bridge, JS overlay back stack, software keyboard state, on-demand layout measurement, viewport width classes, screen-reader announcer, `AppState` lifecycle |
| First Consumer | `zealakit` Expo template (`templates/node/react-native/` in the sibling `zealakit` CLI repo) and iPad/mobile CMS and management apps built from it |

Core decision: build `@zealakit/rn-foundation` as a standalone, zero-UI, styling-agnostic TypeScript package with isolated flat subpath exports compiled via dual `tsc` passes (ESM + CJS). Unlike `@zealakit/ui-engine` (the sibling `zealakit` web package that coordinates page-wide DOM singletons), `@zealakit/rn-foundation` avoids module-level mutable singletons by default and uses factory + React Context Provider ownership for stateful coordinators. Shared WebView protocol internals stay private in `src/internal/bridge/` while thin React Native wrappers omit separate pure-core state-machine layers.

## 2. Context & current state

Direct inspection of `zealakit/templates/node/react-native/` (in the sibling `zealakit` CLI repo) on 2026-12-17 establishes the live consumer baseline:

| Property | Live Template Value | Architectural Implication |
| --- | --- | --- |
| React / React Native | `react@19.3.1`, `@types/react@19.3.4`, `react-native@0.88.2` | React 18/19 mutable ref and `StrictMode` mount/cleanup/remount compatibility; Fabric (`newArchEnabled: true`) synchronous `getBoundingClientRect()` is available |
| Expo & Android config | `newArchEnabled: true`, `edgeToEdgeEnabled: true`, `supportsTablet: true` | Automatic `StatusBar.currentHeight` offsets fail under Android 15 edge-to-edge; iPad Split View and Slide Over must be supported without device-model branching |
| Styling & Navigation | `StyleSheet` design tokens (`src/theme/tokens.ts`), `react-native-safe-area-context`, React Navigation v7 native stack (`createNativeStackNavigator`) | Zero dependency on NativeWind, Tailwind, or `react-native-reusables`; overlay back handling must coexist with React Navigation v7 |
| Module format & TypeScript | No `"type": "module"` in app `package.json`; `tsconfig.json` uses `"lib": ["ES2022"]` (no `DOM`), `"moduleResolution": "bundler"`, `typescript@7.0.2` | Requires dual ESM+CJS packaging with matched ESM/CJS `.d.ts` declarations verified against TS 7 and zero `DOM` type leakage (`AbortSignal`, `Window`, etc.) into RN declarations |
| Optional WebView | `react-native-webview` is not installed in the base template | Any runtime or `.d.ts` import of `react-native-webview` in root `.` or non-WebView subpaths crashes Metro resolution |
| Offline CI bar | `node --test --import tsx`, `oxlint`, `oxfmt --check`, `tsc --noEmit` (no Xcode or Android SDK in CI) | Phase 1 verification must run offline in Node via `mock.timers` and a `node:module` `"react-native"` test mock |

Note: `plans/23-react-native-expo-template.md` in the sibling `zealakit` CLI repo references older paths (`src/lib/`, `src/components/screen-container.tsx`), whereas the live template uses `src/libs/` and `src/layouts/main-layout.tsx`. Integration work targets the live template directory.

## 3. Problems to solve

| Code | Problem | Consequence | Phase 1 Solution |
| --- | --- | --- | --- |
| P1 | Ad-hoc `postMessage` / `injectJavaScript` WebView plumbing | Unsafe `JSON.parse`, opaque local-HTML origin bypass, cross-navigation response leakage, hanging Promises on reload or iOS WebContent process kill, UTF-16 payload miscalculation, native/web version skew | Versioned Wire Protocol v1 (internal codec), structural RN WebView host adapter (`./webview`), standalone injectable script (`./webview-bootstrap`), zero-dependency browser client (`./webview-client`) |
| P2 | Listener leaks and back-button conflicts across nested JS overlays | Permanent `BackHandler` listeners lose to later-mounted React Navigation screens, interfere with Android 14+/15+ predictive back when idle, or trap Back on throwing callbacks / unmounted layers | Factory + `<OverlayProvider active?>` LIFO stack (`./overlay`) attaching `BackHandler` dynamically (`0 -> 1` attach, `n -> n+1` re-prioritize, `1 -> 0` detach via `subscription.remove()`) |
| P3 | Repeated, inconsistent `Keyboard` event wiring | Stale `visible: false` on mount when keyboard is open, iOS `will*` vs Android `did*` divergence, stuck-open state after Android backgrounding | Thin normalized hook (`./keyboard`) seeded via `Keyboard.isVisible()`/`Keyboard.metrics()` and reconciled on `AppState`/dimension changes |
| P4 | Unreliable anchor measurement and hardcoded pixel breakpoints | Hanging `measureInWindow` promises on detached/flattened Android views, wrong coordinates inside `SafeAreaView` under edge-to-edge, re-render storms during iPad Split View divider drags | Fabric-first on-demand `measureInWindow` / `measureRelativeTo` + sync variants with `250ms` timeout (`./measure`) and `useSyncExternalStore` width-class classifier (`./viewport`) |
| P5 | Uncleaned accessibility timers and misclassified iOS `AppState` transitions | VoiceOver drops or ghost announcements after unmount/backgrounding; iOS Face ID / Control Center `inactive` transitions trigger spurious auth/data refreshes | Coalesced background-aware announcer + `useScreenReaderEnabled` (`./announcer`) and transition-aware `AppState` hooks (`./app-state`) |

## 4. Goals & non-goals

Business goals:

1. **Zero styling lock-in:** Works identically with `StyleSheet` tokens, NativeWind, Tamagui, or any future UI kit without pulling UI components or styling packages.
2. **Install only what runs:** Base Expo apps without `react-native-webview` and pure-web editor apps consuming `./webview-client` install and bundle without peer errors or Metro crashes.
3. **Predictable mobile and iPad runtime behavior:** CMS and management screens behave consistently across iPhone, iPad (Split View, Slide Over, Landscape, Stage Manager), and Android 15 edge-to-edge devices.
4. **Explicit platform boundaries:** Document pure-JS limits so teams know when to stay on `@zealakit/rn-foundation` versus adopting native libraries (`react-native-keyboard-controller`, `react-native-screens` modal presentations, `@gorhom/bottom-sheet`).

Technical goals:

1. Isolated flat subpaths enforced by a static AST import DAG (`scripts/check-source.mjs`).
2. Zero runtime or `.d.ts` imports of `react-native-webview` anywhere in the package (structural typing only).
3. Zero module-level mutable singletons by default, plus dual `tsc` compilation with `Symbol.for`-branded `RnFoundationError` (`isRnFoundationError` + `Symbol.hasInstance`) so error checks hold across subpaths and ESM/CJS boundaries.
4. Pure-JS Hermes-safe primitives across all of `src/` (zero reliance on RN's incomplete `URL.origin` polyfill, `TextEncoder`, `crypto.randomUUID()`, `AbortSignal`, or `DOM` globals).
5. Verified dual ESM+CJS packaging (dual `tsc`, `publint`, `@arethetypeswrong/cli` with zero ignored rules, TypeScript 7 `.d.ts` check) and offline Node unit tests (`tsx`, Node `>= 20`, `mock.timers`, `"react-native"` loader mock) covering pure logic and React hooks under `<React.StrictMode>` without adding test-only DI options to public APIs.

### Out-of-scope non-goals

- UI widgets, styled primitives, or dependencies on `expo`, NativeWind, Tailwind, or `react-native-reusables`.
- Native modules, Expo config plugins, Rust FFI bindings, or domain-specific packages and engines (such as sibling `@zealakit/*` domain suites for `datagrid`, `quill`, `media`, and `pdf`).
- 60fps Android frame-by-frame keyboard animation tracking and iPadOS floating/split keyboard occlusion math.
- Overriding React Native `<Modal>` native Android back interception or replacing React Navigation v7 / Android 14+ predictive back gestures.
- Continuous layout tracking inside actively scrolling `ScrollView` / `FlatList` containers.
- Defending against XSS inside a trusted first-party WebView origin (CSP and HTML sanitization remain the web app's responsibility).

## 5. Target architecture & dependency rules

Dependencies flow downward from consumer apps into isolated subpaths, and from subpaths into private shared internals (`src/types/`, `src/shared/`, `src/internal/`).

Mandatory rules enforced by CI (`scripts/check-source.mjs` and `scripts/check-package.mjs`):

1. `@zealakit/rn-foundation` has zero runtime `dependencies` (field omitted).
2. `peerDependencies` declares `react` (`^18.2.0 || ^19.0.0`), `react-native` (`>=0.79.0`), and `react-native-webview` (`>=13.12.0`), with all three marked `"optional": true` in `peerDependenciesMeta`.
3. Root `.` imports only `src/types/` and `src/shared/` (zero `react`, `react-native`, `react-native-webview`, or `DOM` globals).
4. Sibling public subpaths never import one another. `src/internal/` is never exported.
5. `src/webview-bootstrap/` and `src/webview-client/` never import `react`, `react-native`, or `react-native-webview`.
6. `src/webview/` and `src/measure/` have `react` as their only external bare import (never `react-native` or `react-native-webview`).
7. No file in `src/` emits a runtime or `.d.ts` import from `react-native-webview`.
8. No file in `src/` references browser `DOM` globals (`window`, `document`, `MessageEvent`, `AbortSignal`, `HTMLElement`), `URL`, `TextEncoder`, `TextDecoder`, `crypto`, or `structuredClone` (`src/webview-client/` accesses `globalThis` structurally under `lib: ["ES2022"]`).

## 6. Package scope

### Phase 1 subpaths

| Subpath | Responsibility | Required Peers | Runtime Target |
| --- | --- | --- | --- |
| `.` | Package `VERSION`, `RnFoundationError`, `isRnFoundationError`, shared base & bridge protocol types | None | Node, Web, RN/Hermes |
| `./webview` | Structural RN WebView host adapter (`createWebViewBridge`, `useWebViewBridge`) | `react` (`react-native-webview` structural only) | React Native |
| `./webview-bootstrap` | Pre-compiled ES2019 IIFE script string (`WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT`) ending in `; true;` for RN host injection | None | React Native / Node |
| `./webview-client` | Browser-side client (`createWebViewClient`) for bundled web apps | None | WebView Browser / Web |
| `./overlay` | Factory + `<OverlayProvider active?>` LIFO JS overlay stack + dynamic Android `BackHandler` | `react`, `react-native` | React Native |
| `./keyboard` | Thin normalized software keyboard state hook (`useKeyboard`) | `react`, `react-native` | React Native |
| `./measure` | On-demand Fabric-first `measureInWindow` / `measureRelativeTo` (+ sync variants) and `useMeasure` | `react` (structural node ref only) | React Native |
| `./viewport` | Width-class/aspect classifier (`classifyViewport`) + `useViewportClass` | `react`, `react-native` | React Native |
| `./announcer` | Coalesced background-aware screen-reader announcer (`createAnnouncer`, `useAnnouncer`) + `useScreenReaderEnabled` | `react`, `react-native` | React Native |
| `./app-state` | Transition-aware `AppState` hooks (`useAppState`, `useAppStateTransition`) | `react`, `react-native` | React Native |

### Phase 2 (explicitly deferred)

- Full 9-locale documentation translations (`vi-VN`, `zh-CN`, `ru-RU`, `es-ES`, `ja-JP`, `lo-LA`, `fr-FR`, `de-DE`).
- Strict `@microsoft/api-extractor` / `@microsoft/api-documenter` CI gates.
- Automated `size-budgets.json` tracking in CI.
- Additive Wire Protocol `v1` extensions if demanded by real consumers (`traceId`, bounded pre-ready `maxQueue > 0` buffering, custom `createCorrelationId`, public `./bridge` transport subpath).

## 7. Key usage scenarios

**Scenario 1: Base Expo template install (no WebView).** A developer installs `@zealakit/rn-foundation` into `zealakit/templates/node/react-native/` without installing `react-native-webview`. They import `./overlay`, `./viewport`, and `./app-state`. Metro bundles with zero missing-module errors and zero styling dependencies.

**Scenario 2: iPad CMS rich-text WebView editor.** An iPad screen mounts a scoped WebView canvas using `./webview` (`trust: { mode: "localHtml", baseUrl: "https://editor.local" }` or `trust: { mode: "https", allowedOrigins: ["https://cms.example.com"] }`) and imports `WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT` from `./webview-bootstrap` for `injectedJavaScriptBeforeContentLoaded` (or bundles `./webview-client` in the web app). In-flight requests correlate by ID, enforce UTF-8 byte caps on bridge frames before `JSON.parse`, recover from handshake races via bounded `"ready"` retry and host `"probe"`, and reject with `BRIDGE_RELOADED` or `BRIDGE_DISPOSED` immediately on `onLoadStart`, iOS `onContentProcessDidTerminate`, Android `onRenderProcessGone`, or unmount.

**Scenario 3: Nested JS overlays alongside React Navigation v7.** A screen inside `createNativeStackNavigator` renders `<OverlayProvider active={isFocused}>` and opens a bottom drawer (`backPolicy: "dismiss"`), then a confirmation sheet (`backPolicy: "block"`). When the first overlay mounts, `<OverlayProvider>` attaches one `BackHandler` subscription (`0 -> 1`), and re-prioritizes it on `1 -> 2`. Hardware Back hits the confirmation sheet first (consumed without dismissing); after confirmation closes, Back dismisses the drawer; once empty (`1 -> 0`), `BackHandler` detaches so Android 15 predictive back and React Navigation operate uninterrupted.

**Scenario 4: iPad Split View layout & anchored popover.** A CMS master-detail screen reads `useViewportClass()` (`compact | medium | expanded`). Dragging the iPadOS Split View divider only re-renders the screen when the width crosses a breakpoint threshold. Pressing a toolbar button calls `measureRelativeTo(buttonRef, containerRef)` using Fabric's synchronous `getBoundingClientRect()` when both refs support it (falling back to `measureInWindow` with `250ms` timeout otherwise) to anchor a menu without `SafeAreaView` drift.

**Scenario 5: Pure-web editor repo consuming the browser client.** A separate Vite web repository hosting the rich-text editor installs `@zealakit/rn-foundation` solely to import `createWebViewClient` from `@zealakit/rn-foundation/webview-client` and shared protocol types from `@zealakit/rn-foundation`. Because `react`, `react-native`, and `react-native-webview` are optional peers and never imported by `.` or `./webview-client`, `pnpm install` and `vite build` succeed with zero RN dependencies and zero duplicate bootstrap IIFE string.

## 8. Non-functional requirements

| Code | Requirement | Phase 1 Verification |
| --- | --- | --- |
| NFR-1 | Zero runtime `dependencies`; all three peers marked optional in `peerDependenciesMeta` | `scripts/check-package.mjs` |
| NFR-2 | Isolated subpaths with `"sideEffects": false` and static import DAG (zero sibling cross-imports, zero `react-native-webview` runtime imports) | `scripts/check-source.mjs` |
| NFR-3 | Dual ESM+CJS package compiled via dual `tsc` with matched ESM/CJS `.d.ts` declarations (`dist/esm/*.d.ts` and `dist/cjs/*.d.ts`) working in non-`"type": "module"` Expo apps and `NodeNext` / `bundler` TS configs (including TS 7.0.2), with cross-boundary `RnFoundationError` identity | `publint`, `@arethetypeswrong/cli` (zero ignored rules), CJS+ESM `instanceof` / `isRnFoundationError` check, consumer `tsc --noEmit` smoke test |
| NFR-4 | Hermes-safe code across all of `src/`: zero `DOM` globals (`AbortSignal`, `Window`, etc.), `URL`, `TextEncoder`, `crypto`, or `structuredClone` | `tsconfig.base.json` (`lib: ["ES2022"]`) + `scripts/check-source.mjs` |
| NFR-5 | Offline Node test suite covers all pure internals/modules and React hooks under `<React.StrictMode>` without leaking test-only DI options into public APIs | `node --test --import tsx` on Node `>= 20` with `mock.timers` + `node:module` `"react-native"` mock |
| NFR-6 | Zero unhandled listener crashes: consumer callback exceptions never rethrow via `setTimeout` into Hermes `ErrorUtils` | Unit tests verifying `onError` routing and state integrity |
| NFR-7 | Production DCE for dev warnings (`__DEV__` checked before `process.env.NODE_ENV`) | Source check + esbuild production bundle check |
| NFR-8 | Spec traceability: every normative runtime rule code (`B*`, `W*`, `C*`, `O*`, `K*`, `M*`, `V*`, `N*`, `L*`) and unit-tested security rule (`S1–S5`) has a mapped `[code]` verification test; `S6` is enforced by `scripts/check-package.mjs` | Test title & CI script checks enforced in Phase 1 |

## 9. Versioning, compatibility & rollout

1. **Peer floors:** `react: "^18.2.0 || ^19.0.0"`, `react-native: ">=0.79.0"` (Expo SDK 53+, Metro package `exports` enabled by default), `react-native-webview: ">=13.12.0"` (Fabric-compatible floor). All declared `"optional": true` in `peerDependenciesMeta`.
2. **Wire Protocol `v1`:** Independent of package SemVer. Additive optional fields are allowed within `v1`; breaking envelope changes require `v: 2` and a package major release.
3. **Pre-1.0 rollout:** Start at `0.1.0` for initial integration into the `zealakit` Expo template or an optional `zealakit` CLI feature overlay ("recipe" in the `zealakit` CLI). Tag `1.0.0` only after real-device validation on iOS, iPadOS (Split View + Magic Keyboard), and Android 15 (edge-to-edge + predictive back).
4. **Repository layout:** Standalone repo `github.com/zealakit/rn-foundation` with repo-local `_plans/<order>-<filename>-<partnumber>.md` and `_plans/README.md`. Neither `docs/` nor `_plans/` is published to npm (`"files": ["dist", "README.md", "LICENSE"]`).

## 10. Implementation roadmap

1. **Phase 1A — Repo Bootstrap & Guardrails:** `package.json`, dual `tsc` configs (`tsconfig.base.json`, `tsconfig.esm.json`, `tsconfig.cjs.json`), `scripts/build-webview-bootstrap.mjs`, `oxlint`/`oxfmt`, `scripts/check-source.mjs`, `scripts/check-package.mjs`, `README.md`, repo-local `_plans/README.md`.
2. **Phase 1B — WebView Protocol & Subpaths (`src/internal/bridge/`, `./webview`, `./webview-bootstrap`, `./webview-client`):** Wire Protocol v1 state machine, pure-JS origin parser and UTF-8 counter, RN structural host bridge, browser client module, standalone pre-compiled bootstrap script string, offline Node tests.
3. **Phase 1C — Runtime Primitives (`./overlay`, `./keyboard`, `./measure`, `./viewport`, `./announcer`, `./app-state`):** Factory + `<OverlayProvider active?>`, thin normalized hooks, `<React.StrictMode>` hook tests via `"react-native"` loader mock.
4. **Phase 1D — Packaging & Consumer Verification:** `scripts/check-publish.mjs` (`pnpm pack`, `publint`, `attw` with zero ignored rules, cross-format `RnFoundationError` identity check, TS 7.0.2 `.d.ts` smoke test, non-`"type": "module"` CJS/ESM resolution check) and integration smoke test against `zealakit/templates/node/react-native/`.
5. **Phase 2 (Post-Phase 1):** 9-locale docs translations, API Extractor / API Documenter gates, automated `size-budgets.json`, and real-device iPadOS/Android 15 validation matrix.

## 11. Alternatives considered

| Decision Area | Considered Alternative | Why Rejected / Scoped Out for Phase 1 |
| --- | --- | --- |
| Distribution model | Inline hooks inside `zealakit/templates/node/react-native/` | Scaffolding copies drift across generated CMS apps; bug fixes to bridge fencing or `BackHandler` cannot ship via `pnpm update`, and a separate Vite web app cannot import template-local TS files for `./webview-client`. |
| Package split vs. flat subpaths | Separate `@zealakit/rn-webview-client` and `@zealakit/rn-foundation` repos | Forces manual cross-repo lockstep whenever Wire Protocol `v1` fields evolve. Isolated flat subpaths with `"sideEffects": false` and optional peers achieve the same tree-shaking and zero-RN web install in one package. |
| Overlay state ownership | Module-level singleton stack | Fails across dual ESM+CJS builds, leaks registrations on Metro Fast Refresh, and cannot isolate independent focus state across multiple React Navigation screens; factory + `<OverlayProvider>` isolates state per subtree. |
| Build toolchain | `tsup` (`splitting: false`) | Duplicating shared code (`RnFoundationError`) into each subpath breaks `instanceof` across subpaths unless extra splitting/chunking rules are tuned; dual `tsc` passes preserve `dist/*/shared/` identity with zero extra bundler dependency, matching `@zealakit/ui-engine`. |
| WebView bridge | `@webview-bridge/react-native` or raw inline `postMessage` | `@webview-bridge/react-native` brings third-party runtime/proxy assumptions without the dual-mode `https`/`localHtml` origin trust policy, canonical 512-unit prefix filter, or pure-JS Hermes UTF-8/origin guards; raw `postMessage` lacks session rotation and correlation IDs. |
| Pre-ready RPC buffering | Bounded pre-ready queue (`maxQueue > 0`) in Phase 1 | Adds timer/memory/eviction complexity and ambiguous failure ordering on initial load or navigation abort. Fail-fast (`BRIDGE_NOT_READY`) in Phase 1 keeps state transitions predictable; additive `maxQueue > 0` remains viable in Phase 2 within Wire Protocol `v1`. |
| Viewport sizing hook | Wrapping `useWindowDimensions()` directly in React | Triggers re-renders on every Split View pixel drag and hardcodes pixel thresholds into screens; `Dimensions` + `useSyncExternalStore` re-renders only when `widthClass` or `aspect` changes. |
| Keyboard tracking | Wrapping `react-native-keyboard-controller` or Android native plugins | Violates the zero-native-module / zero-config-plugin constraint for the base template. Thin JS `Keyboard` normalization solves most form/sheet visibility needs; apps needing 60fps animation or floating-keyboard math can adopt `react-native-keyboard-controller` explicitly. |

## 12. Risks & mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Metro resolves unused optional peer in barrel | Base Expo template crashes on build | Zero runtime/type imports of `react-native-webview` (structural types only); `.` never re-exports WebView or RN modules; enforced by `check-source.mjs` |
| Dual ESM+CJS constructor/singleton split | `instanceof RnFoundationError` fails or overlay stacks split | Dual `tsc` preserves shared modules; `RnFoundationError` uses `Symbol.for` brand + `Symbol.hasInstance` + `isRnFoundationError`; factory + `<OverlayProvider>` eliminates global singletons |
| React 18/19 `StrictMode` mount/cleanup/remount | Disposed coordinator facades or deadlocked WebView handshakes | Facade/effect-attachment split preserves live facade across remounts; `useWebViewBridge` `suspend()` rotates `sessionId` so guarded `probe()` on `resume()` triggers re-handshake without reload; `<OverlayProvider>` uses internal `suspend()`/`resume()` rather than terminal `dispose()` |
| Hermes missing `URL.origin` / `TextEncoder` / `crypto.randomUUID` / `AbortSignal` | Node tests pass, device or TS build fails | Pure-JS RFC 3986 origin parser, pure-JS UTF-8 byte counter, non-crypto monotonic counter IDs, no `AbortSignal`, AST ban on unverified globals across all of `src/` |
| Cross-navigation `injectJavaScript` response injection | Native data leaks to newly navigated untrusted page | Per-load `sessionId` rotation on `onLoadStart` / renderer crash / unmount; drop outbound responses if session changed |
| Android `BackHandler` vs React Navigation v7 & predictive back | Wrong screen pops or predictive back disabled when idle | Dynamic `0 -> 1` attach, `n -> n+1` LIFO re-prioritize, and `1 -> 0` detach via `subscription.remove()`; `<OverlayProvider active>` focus gate |
| Android 15 edge-to-edge & flattened view measurement | Misaligned popovers or permanently hanging Promises | `measureRelativeTo` with matching-API guard, Fabric `getBoundingClientRect()` first, no `StatusBar.currentHeight` heuristic, `250ms` timeout resolving to `null`, Android `collapsable={false}` guidance |
| Dual `tsc` / TypeScript 7 declaration mismatch | Consumer typecheck fails on `zealakit` template (`typescript@7.0.2`) | Explicit return types on all exports; `publint` + `attw` (zero ignored rules) + TS 7 consumer smoke test in `scripts/check-publish.mjs` |

## 13. Phase 1 acceptance criteria

- [ ] `package.json` has zero `dependencies`, all three peer dependencies marked `"optional": true` in `peerDependenciesMeta`, `"sideEffects": false`, and identical dual ESM+CJS `exports` across all 10 entries (`.` plus 9 subpaths).
- [ ] `scripts/check-source.mjs` passes: zero sibling subpath imports, zero `react-native-webview` imports, zero `react`/`react-native` in `.`, `./webview-bootstrap`, or `./webview-client`, zero `react-native` in `./webview` or `./measure`, and zero `DOM`/`MessageEvent`/`AbortSignal`/`URL`/`TextEncoder`/`crypto`/`structuredClone` across all of `src/`.
- [ ] Dual `tsc` build passes and `scripts/check-publish.mjs` passes (`pnpm pack`, `publint`, `@arethetypeswrong/cli` with zero ignored rules, cross-subpath/cross-format `RnFoundationError` identity checks, and consumer `tsc --noEmit` smoke test using `typescript@7.0.2`, `@types/react@19.3.4`, `lib: ["ES2022"]`, and no `"type": "module"`).
- [ ] Offline Node tests (`node --test --import tsx` on Node `>= 20`) pass for all internal/pure modules and React hooks under `<React.StrictMode>`, covering every coded runtime rule.
- [ ] Smoke integration passes against `zealakit/templates/node/react-native/` (`StyleSheet` + React Navigation v7, no `react-native-webview` installed) and against a mock WebView + browser client test harness.
- [ ] Single English `README.md`, `LICENSE` (`MIT`), `docs/specs/*/*.en-US.md`, and repo-local `_plans/` are committed and internally consistent.

## 14. Design decisions

All binding decisions are tracked in [decisions.en-US.md](../decisions/decisions.en-US.md); normative API and protocol contracts live in [rn-foundation-spec.en-US.md](../rn-foundation-spec/rn-foundation-spec.en-US.md) and [protocol-v1.en-US.md](../protocol-v1/protocol-v1.en-US.md).

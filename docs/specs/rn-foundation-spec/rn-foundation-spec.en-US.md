# @zealakit/rn-foundation — Technical Specification

Dec 17, 2026 · Huy Edward Nguyen (@nqhed, Nguyen Quang Huy)

## 1. Overview

`@zealakit/rn-foundation` is the shared, zero-UI, styling-agnostic TypeScript runtime foundation for Expo (Managed/CNG) and React Native (`>= 0.79.0`) applications in the `zealakit` ecosystem. This document is the binding target specification; implementation and tests must match every normative rule here. Companion documents: [brd.en-US.md](../brd/brd.en-US.md), [protocol-v1.en-US.md](../protocol-v1/protocol-v1.en-US.md), and [decisions.en-US.md](../decisions/decisions.en-US.md).

Design principles:

1. **Zero UI and zero styling opinions.** No UI components, no StyleSheets, no dependencies on `expo`, NativeWind, Tailwind, or `react-native-reusables`.
2. **Multi-runtime isolation.** Pure shared contracts, RN WebView host, standalone injectable bootstrap script, browser WebView client, and RN runtime hooks live on separate flat subpaths with a CI-enforced static import DAG.
3. **Thin wrappers for stateless RN APIs.** Only stateful protocols and coordinators (WebView bridge, overlay stack, coalesced announcer) use headless state-machine cores. Thin RN wrappers (`keyboard`, `measure`, `viewport`, `app-state`) omit separate pure-core state-machine layers and public test-only DI options.
4. **Zero module-level mutable singletons by default.** Stateful coordinators use explicit factories and React Context Providers (`createOverlayStack()` + `<OverlayProvider>`), preventing dual ESM+CJS split-brain and Metro Fast Refresh leaks.
5. **Hermes, Fabric, and React 19 compatibility.** No `DOM` globals (`AbortSignal`, `Window`), no RN `URL.origin`, no `TextEncoder`/`crypto.randomUUID()` assumptions, no `setTimeout` rethrows into `ErrorUtils`, React 18/19 JSX-compatible `MeasurableRef` from `useMeasure()`, `StrictMode`-safe hook facades, and synchronous Fabric `getBoundingClientRect()` preferred on RN `>= 0.79`.

## 2. Package, module boundaries & build contract

### 2.1. Subpath map & dependency matrix

The package publishes 10 code entries plus `./package.json`. Each public subpath maps 1:1 to a `src/<subpath>/` folder; `src/internal/` is never exported.

| Entry | Source Folder | Allowed External Imports | Purpose |
| --- | --- | --- | --- |
| `.` | `src/index.ts` | None | `VERSION`, `RnFoundationError`, `isRnFoundationError`, shared base & bridge protocol types (authoritative list in §13) |
| `./webview` | `src/webview/` | `react` | Structural RN WebView host bridge (`createWebViewBridge`, `useWebViewBridge`) |
| `./webview-bootstrap` | `src/webview-bootstrap/` | None | Pre-compiled ES2019 IIFE script string (`WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT`) for host injection |
| `./webview-client` | `src/webview-client/` | None | Zero-dependency browser client (`createWebViewClient`) for bundled web apps |
| `./overlay` | `src/overlay/` | `react`, `react-native` | Factory + `<OverlayProvider active?>` LIFO JS overlay stack |
| `./keyboard` | `src/keyboard/` | `react`, `react-native` | Thin normalized software keyboard state hook |
| `./measure` | `src/measure/` | `react` | Fabric-first on-demand measurement (`measureInWindow`, `measureRelativeTo`, sync variants, `useMeasure`) |
| `./viewport` | `src/viewport/` | `react`, `react-native` | Platform-neutral width-class classifier & hook |
| `./announcer` | `src/announcer/` | `react`, `react-native` | Coalesced background-aware announcer + `useScreenReaderEnabled` |
| `./app-state` | `src/app-state/` | `react`, `react-native` | Transition-aware `AppState` hooks |

### 2.2. Manifest & packaging rules

- **Zero runtime dependencies:** `dependencies` is omitted; `publishConfig` enforces `{ "access": "public", "provenance": true }`; no install scripts; `"sideEffects": false`; `"files": ["dist", "README.md", "LICENSE"]`.
- **Optional peers (`peerDependencies` + `peerDependenciesMeta`):** `react: "^18.2.0 || ^19.0.0"`, `react-native: ">=0.79.0"`, `react-native-webview: ">=13.12.0"` — all three marked `"optional": true` in `peerDependenciesMeta` so pure-web consumers of `./webview-client` and base Expo templates without `react-native-webview` install without peer errors.
- **Unified dual `tsc` build (no bundler constructor duplication, no `tsconfig.web.json`):** All 10 entries (including `src/webview-client/`) compile through the same two `tsc` passes (`tsconfig.esm.json` -> `dist/esm/` with `{ "type": "module" }`, `tsconfig.cjs.json` -> `dist/cjs/` with `{ "type": "commonjs" }`) under `lib: ["ES2022"]`. All relative imports and re-exports in `src/` must use explicit `.js` specifiers so dual `tsc` ESM/CJS output passes `publint` and `@arethetypeswrong/cli` (zero ignored rules). Preserving shared module structure (`dist/*/shared/`) avoids duplicating `RnFoundationError` per subpath, and emitting matched ESM/CJS `.d.ts` files (`dist/esm/*.d.ts` and `dist/cjs/*.d.ts`) alongside per-directory `package.json` satisfies `publint` and `@arethetypeswrong/cli`.
- **Symmetric `exports` + fallbacks:** Every code entry declares identical `"import": { "types", "default" }` and `"require": { "types", "default" }` blocks pointing to `dist/esm/` and `dist/cjs/` respectively, plus top-level `"main"`, `"module"`, and `"types"` fallbacks for legacy resolvers.
- **Bootstrap artifact policy:** `scripts/build-webview-bootstrap.mjs` compiles the browser bootstrap entry into a **committed** generated file `src/webview-bootstrap/generated-script.ts` (ignored by formatter/linter style rules) and CI runs `scripts/build-webview-bootstrap.mjs --check` to verify freshness. This ensures fresh-clone `tsc --noEmit`, `check-source.mjs`, and `node --test` work immediately without hidden codegen order dependencies. Verbatim `package.json` and `tsconfig.*.json` configs live in repo-local `_plans/`.
- **Strict TypeScript compiler flags:** `tsconfig.base.json` enables `"strict": true`, `"exactOptionalPropertyTypes": true`, `"verbatimModuleSyntax": true`, `"isolatedModules": true`, and `"lib": ["ES2022"]`. All optional public properties explicitly include `| undefined` so consumers running with `exactOptionalPropertyTypes: true` can pass `undefined` explicitly without type errors.

### 2.3. Static import DAG rules (`scripts/check-source.mjs`)

1. `src/types/` imports only `src/types/`.
2. `src/shared/` and `src/internal/bridge/` have zero bare external imports.
3. `src/index.ts` (`.`) imports only `src/types/` and `src/shared/`.
4. Sibling public subpaths never import one another.
5. `src/webview-bootstrap/` and `src/webview-client/` never import `react`, `react-native`, or `react-native-webview`.
6. `src/webview/` and `src/measure/` never import `react-native` or `react-native-webview`.
7. No file in `src/` emits a runtime or `.d.ts` import from `react-native-webview`.
8. Unverified globals (`URL`, `TextEncoder`, `TextDecoder`, `crypto`, `structuredClone`, `AbortSignal`, `MessageEvent`, `window`, `document`, `HTMLElement`) are banned across all of `src/` (`src/webview-client/` accesses `globalThis` structurally).
9. TypeScript `interface` declarations are banned across `src/` (use `type` aliases exclusively).

## 3. Shared conventions & root entry (`.`)

```ts
export const VERSION: string; // synced with package.json by scripts/check-package.mjs

export type Cleanup = () => void; // always idempotent

export type RefObjectLike<T> = {
  readonly current: T | null; // read-only input ref parameter
};

export type ErrorContext = {
  readonly module: string;
  readonly operation: string;
};

export type ErrorHandler = (error: unknown, context: ErrorContext) => void;

export type RnFoundationErrorCode =
  | BridgeErrorCode
  | "INVALID_ARGUMENT"
  | "MISSING_PROVIDER";

export class RnFoundationError extends Error {
  readonly code: RnFoundationErrorCode;
  readonly details?: unknown;
  constructor(
    code: RnFoundationErrorCode,
    message: string,
    options?: { cause?: unknown; details?: unknown } | undefined,
  );
  static [Symbol.hasInstance](value: unknown): boolean;
}

export function isRnFoundationError(value: unknown): value is RnFoundationError;
```

See §13 for the complete authoritative export list of root `.`.

Cross-cutting runtime rules:

- **Cross-boundary error identity:** `RnFoundationError` stamps a non-enumerable `Symbol.for("@zealakit/rn-foundation/error-brand")` property on every instance. Both `isRnFoundationError(value)` and `RnFoundationError[Symbol.hasInstance]` validate this brand so error checks succeed across subpaths and dual ESM/CJS boundaries.
- **Error convention:** Expected runtime non-results (unmounted ref, measurement timeout, unavailable sync Fabric API, cancelled measurement) resolve to `null`. Protocol failures, invalid arguments, and missing required Providers reject or throw `RnFoundationError` (except `emit()`, which returns a non-throwing `BridgeEmitResult`).
- **No `setTimeout` rethrows:** Consumer callbacks (`onRequestDismiss`, `onTransition`, `onForeground`, `onBackground`, `on()` listeners, `handle()` handlers, and `onDiagnostic`) run inside `try/catch`; uncaught exceptions route to `onError` (or dev-only `console.error` fallback) and never rethrow asynchronously into Hermes `ErrorUtils`.
- **Production DCE for dev warnings & `isDev()`:** Internal `src/shared/env.ts` checks `__DEV__` first with a `process.env.NODE_ENV !== "production"` fallback via non-exported internal declarations (never emitted into public `.d.ts` files and requiring no `@types/node` in consumers) so Metro/Hermes and esbuild strip dev-only warning strings in production builds.
- **React 18/19 `StrictMode` facade lifecycle:** Stateful hooks (`useWebViewBridge`, `useAnnouncer`) separate the stable facade object returned during render from effect-scoped attachment/teardown (`useEffect` cleanup detaches active native listeners, timers, and in-flight work without permanently disposing the facade; a `StrictMode` remount re-attaches behind the same facade reference and preserves registrations until their individual `Cleanup` functions run). `<OverlayProvider>` separates provider effect mount/unmount attachment (`suspend()`/`resume()` on internally owned stacks; external `stack` left untouched when `active` is omitted) from terminal `OverlayStack.dispose()`.
- **Inline callback stability:** All hooks store consumer callbacks in refs so inline functions never reset native subscriptions or WebView sessions.

## 4. Shared internal bridge rules (`src/internal/bridge/`)

`src/internal/bridge/` is private (never exported as a public subpath in Phase 1) and shared by `./webview`, `./webview-bootstrap`, and `./webview-client`. Its contracts implement Wire Protocol v1 ([protocol-v1.en-US.md](../protocol-v1/protocol-v1.en-US.md)).

Shared public bridge types exported from root `.`, `./webview`, and `./webview-client` (authoritative list in §13; `BridgeDiagnosticKind` and `BridgeDiagnosticEvent` defined in [protocol-v1.en-US.md](../protocol-v1/protocol-v1.en-US.md)):

```ts
export type BridgeErrorCode =
  | "BRIDGE_TIMEOUT"
  | "BRIDGE_DISPOSED"
  | "BRIDGE_RELOADED"
  | "BRIDGE_NOT_READY"
  | "BRIDGE_QUEUE_FULL"
  | "BRIDGE_ORIGIN_REJECTED"
  | "BRIDGE_PAYLOAD_TOO_LARGE"
  | "BRIDGE_MALFORMED_MESSAGE"
  | "BRIDGE_PROTOCOL_MISMATCH"
  | "BRIDGE_UNKNOWN_METHOD"
  | "BRIDGE_HANDLER_ERROR"
  | "BRIDGE_SERIALIZATION_ERROR";

export type BridgeWireError = {
  readonly code: BridgeErrorCode;
  readonly message: string;
  readonly details?: unknown;
};

export type BridgeMethodMap = Record<string, { params: unknown; result: unknown }>;
export type BridgeEventMap = Record<string, unknown>;
export type BridgeResetReason = "reloaded" | "navigated" | "process-terminated" | "error";

export type BridgeHttpsTrust = {
  readonly mode: "https";
  readonly allowedOrigins: readonly string[];
  readonly allowHttpInDev?: boolean | undefined;
  readonly isDev?: boolean | undefined; // optional override; defaults to internal isDev()
};

export type BridgeLocalHtmlTrust =
  | {
      readonly mode: "localHtml";
      readonly baseUrl: string;
    }
  | {
      readonly mode: "localHtml";
      readonly lockNavigation: true;
    };

export type BridgeTrustPolicy = BridgeHttpsTrust | BridgeLocalHtmlTrust;

export type BridgeState = "idle" | "connecting" | "ready" | "torn_down" | "disposed";

export type BridgeRequestOptions = {
  readonly timeoutMs?: number | undefined;
};

export type BridgeEmitResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly error: RnFoundationError };

export type BridgeEndpoint<
  TInbound extends BridgeMethodMap = BridgeMethodMap,
  TOutbound extends BridgeMethodMap = BridgeMethodMap,
  TInboundEvents extends BridgeEventMap = Record<string, never>,
  TOutboundEvents extends BridgeEventMap = Record<string, never>,
> = {
  readonly channel: string;
  getState(): BridgeState;
  getSessionId(): string | null; // host allocates initial string at construction; client returns null until "ack"
  request<K extends keyof TOutbound & string>(
    method: K,
    params: TOutbound[K]["params"],
    options?: BridgeRequestOptions | undefined,
  ): Promise<TOutbound[K]["result"]>;
  emit<K extends keyof TOutboundEvents & string>(
    event: K,
    payload: TOutboundEvents[K],
  ): BridgeEmitResult;
  handle<K extends keyof TInbound & string>(
    method: K,
    handler: (
      params: TInbound[K]["params"],
      context: { readonly correlationId: string },
    ) => TInbound[K]["result"] | Promise<TInbound[K]["result"]>,
  ): Cleanup;
  on<K extends keyof TInboundEvents & string>(
    event: K,
    listener: (payload: TInboundEvents[K]) => void,
  ): Cleanup;
  dispose(): void;
};
```

Normative runtime rules (verified via unit tests against `src/internal/bridge/`):

| Code | Rule |
| --- | --- |
| B1 | Pure-JS RFC 3986 origin parser (`parseOrigin`) parses `scheme://host[:port]` without calling global `URL`, lowercases scheme/host, strips default ports (`:443` for `https`, `:80` for `http`), and returns `null` for `about:`, `data:`, `javascript:`, `blob:`, `file:`, or malformed inputs |
| B2 | `isOriginAllowed(url, trust)` enforces `https` exact origin matching (rejecting `"null"`/`about:blank`; permitting `http:` only when `allowHttpInDev: true` and `trust.isDev ?? isDev()` is `true`), `localHtml` `baseUrl` exact match, and `localHtml` `lockNavigation: true` allowing only `""`, `"about:blank"`, or `undefined` |
| B3 | Pure-JS `utf8ByteLength` computes exact UTF-8 byte length including 2/3/4-byte Unicode and surrogate pairs without `TextEncoder`, guarded by O(1) UTF-16 bounds (`raw.length > maxPayloadBytes` and `raw.length * 3 <= maxPayloadBytes`) |
| B4 | Serializer emits `"protocol"` 1st and `"channel"` 2nd. Sender enforces `maxPayloadBytes` (default `262144`) before dispatch; receiver executes the 6-step inbound pipeline in [protocol-v1.en-US.md](../protocol-v1/protocol-v1.en-US.md) before `JSON.parse` and inspects `raw.slice(0, 512)` (first `512` UTF-16 code units): matching protocol+channel triggers inbound rejection (`BRIDGE_PAYLOAD_TOO_LARGE` -> `onDiagnostic({ kind: "bridge:payload-rejected", ... })` + `onError`, no wire reply), while non-bridge or sibling-channel frames emit `bridge:ignored-message` |
| B5 | Non-bridge `postMessage` frames (missing `protocol === "zealakit-rn-bridge"` or non-matching `channel`) are ignored without invoking `onError` or sending a wire reply (emitting `bridge:ignored-message` when `onDiagnostic` is configured); `v !== 1` triggers inbound rejection (`BRIDGE_PROTOCOL_MISMATCH` -> `onDiagnostic({ kind: "bridge:protocol-mismatch", ... })` + `onError`, no wire reply) |
| B6 | `request()` correlates responses by `id` + `sessionId`, enforces `maxPendingRequests` (default `64`, `BRIDGE_QUEUE_FULL`), and rejects after `timeoutMs` (default `10000`, `BRIDGE_TIMEOUT`) while clearing its timer |
| B7 | Fail-fast pre-ready policy: calling `request()` before `"ready"` rejects immediately with `BRIDGE_NOT_READY`; calling `emit()` before `"ready"`, with oversized payload, or with non-serializable data never throws synchronously, returns `{ ok: false, error }` (`RnFoundationError`), and emits `onDiagnostic` (`bridge:send-failed` for `BRIDGE_NOT_READY` / `BRIDGE_SERIALIZATION_ERROR`, `bridge:payload-rejected` for `BRIDGE_PAYLOAD_TOO_LARGE`) without invoking `onError` |
| B8 | Session reset (`reset(reason = "reloaded")`) rotates `sessionEpoch`/`sessionId`, transitions to `"torn_down"`, rejects all pending requests synchronously with `BRIDGE_RELOADED`, emits `bridge:teardown` (with `reason`), and drops late frames or async handler responses from the superseded session; subsequent valid `"ready"` recovers to `"ready"`, and duplicate `"ready"` during an active session re-sends `"ack"` idempotently without rotating `sessionId` |
| B9 | `dispose()` transitions from any non-disposed state to terminal `"disposed"`, rejects all pending requests synchronously with `BRIDGE_DISPOSED`, cancels all timers, clears handlers/listeners, and emits `bridge:teardown` (`reason: undefined`) once; calling `dispose()` when already `"disposed"` is a no-op (no duplicate `bridge:teardown`) |
| B10 | Missing method handlers return a `response` with `BRIDGE_UNKNOWN_METHOD`; throwing/rejecting handlers return `BRIDGE_HANDLER_ERROR` without crashing the bridge |
| B11 | Non-JSON-serializable payloads fail with `BRIDGE_SERIALIZATION_ERROR` (rejecting `request()` or returning `{ ok: false, error }` from `emit()`) |
| B12 | `onDiagnostic` receives payload-free metadata with `sessionId: string | null` (`null` prior to `"ack"` on client) and optional `reason` on teardown; throwing `onDiagnostic` routes to `onError` |
| B13 | Bridge option validation: `createWebViewBridge`, `useWebViewBridge`, and `createWebViewClient` synchronously throw `RnFoundationError("INVALID_ARGUMENT", ...)` when `channel` fails `/^[A-Za-z0-9._-]{1,64}$/`, `timeoutMs` (option or per-request) is not finite and `> 0`, `maxPayloadBytes` is not a finite integer `>= 1024`, `maxPendingRequests` is not a finite integer `>= 1`, `readyRetryIntervalsMs` contains non-finite or `< 0` entries, or `trust` has empty/invalid `allowedOrigins` (`https`) or unparseable `baseUrl` (`localHtml` `baseUrl` mode) |

## 5. `./webview` — React Native WebView host adapter

Imports only `react`, `src/types/`, `src/shared/`, and `src/internal/bridge/`. Zero runtime or `.d.ts` imports of `react-native` or `react-native-webview`.

```ts
export type WebViewRefLike = {
  injectJavaScript(script: string): void;
};

export type WebViewMessageEventLike = {
  readonly nativeEvent: {
    readonly data: string;
    readonly url?: string | undefined;
  };
};

export type WebViewNavigationRequestLike = {
  readonly url: string;
  readonly isTopFrame?: boolean | undefined;
  readonly mainDocumentURL?: string | undefined;
};

export type WebViewLoadStartEventLike = {
  readonly nativeEvent?: {
    readonly url?: string | undefined;
    readonly mainDocumentURL?: string | undefined;
  } | undefined;
};

export type WebViewBridgeOptions = {
  readonly channel?: string | undefined;                // default "default"
  readonly trust: BridgeTrustPolicy;
  readonly webViewRef: RefObjectLike<WebViewRefLike>;
  readonly timeoutMs?: number | undefined;              // default 10000
  readonly maxPayloadBytes?: number | undefined;        // default 262144
  readonly maxPendingRequests?: number | undefined;     // default 64
  readonly onDiagnostic?: ((event: BridgeDiagnosticEvent) => void) | undefined;
  readonly onError?: ErrorHandler | undefined;
};

export type WebViewBridgeProps = {
  readonly onMessage: (event: WebViewMessageEventLike) => void;
  readonly onLoadStart: (event?: WebViewLoadStartEventLike | undefined) => void;
  readonly onLoadEnd: () => void;
  readonly onError: () => void;
  readonly onContentProcessDidTerminate: () => void;
  readonly onRenderProcessGone: () => void;
  readonly onShouldStartLoadWithRequest?: ((request: WebViewNavigationRequestLike) => boolean) | undefined;
};

export type ComposableWebViewProps = {
  readonly onMessage?: ((...args: readonly never[]) => void) | undefined;
  readonly onLoadStart?: ((...args: readonly never[]) => void) | undefined;
  readonly onLoadEnd?: ((...args: readonly never[]) => void) | undefined;
  readonly onError?: ((...args: readonly never[]) => void) | undefined;
  readonly onContentProcessDidTerminate?: ((...args: readonly never[]) => void) | undefined;
  readonly onRenderProcessGone?: ((...args: readonly never[]) => void) | undefined;
  readonly onShouldStartLoadWithRequest?: ((...args: readonly never[]) => boolean) | undefined;
};

export type WebViewBridge<
  TInbound extends BridgeMethodMap = BridgeMethodMap,
  TOutbound extends BridgeMethodMap = BridgeMethodMap,
  TInboundEvents extends BridgeEventMap = Record<string, never>,
  TOutboundEvents extends BridgeEventMap = Record<string, never>,
> = BridgeEndpoint<TInbound, TOutbound, TInboundEvents, TOutboundEvents> & {
  probe(): void;
  reset(reason?: BridgeResetReason | undefined): void;
  readonly webViewProps: WebViewBridgeProps;
  composeWebViewProps<TExtra extends ComposableWebViewProps>(extra?: TExtra | undefined): WebViewBridgeProps;
};

export function createWebViewBridge<
  TInbound extends BridgeMethodMap = BridgeMethodMap,
  TOutbound extends BridgeMethodMap = BridgeMethodMap,
  TInboundEvents extends BridgeEventMap = Record<string, never>,
  TOutboundEvents extends BridgeEventMap = Record<string, never>,
>(
  options: WebViewBridgeOptions,
): WebViewBridge<TInbound, TOutbound, TInboundEvents, TOutboundEvents>;

export function useWebViewBridge<
  TInbound extends BridgeMethodMap = BridgeMethodMap,
  TOutbound extends BridgeMethodMap = BridgeMethodMap,
  TInboundEvents extends BridgeEventMap = Record<string, never>,
  TOutboundEvents extends BridgeEventMap = Record<string, never>,
>(
  options: WebViewBridgeOptions,
): WebViewBridge<TInbound, TOutbound, TInboundEvents, TOutboundEvents>;
```

Normative runtime rules:

| Code | Rule |
| --- | --- |
| W1 | Zero runtime or `.d.ts` imports of `react-native` or `react-native-webview` (structural `WebViewRefLike` / `WebViewMessageEventLike` only) |
| W2 | Native-to-web injection double-JSON-encodes envelopes, escapes `\u2028`, `\u2029`, and `</`, checks `globalThis.__zealakitRnBridgeReceivers && typeof globalThis.__zealakitRnBridgeReceivers[channel] === "function"` before invoking (preventing early `probe()`/`resume()` `TypeError`), and terminates with `; true;` |
| W3 | From `"idle"`, `webViewProps.onLoadStart()` transitions directly to `"connecting"` keeping the initial `sessionId` (emits no `bridge:teardown`, no `bridge:origin-rejected`, no `onError`, and no `BRIDGE_RELOADED`). From `"connecting"`, `"ready"`, or `"torn_down"`, `onLoadStart(event?)` inspects `url = event?.nativeEvent?.url ?? event?.nativeEvent?.mainDocumentURL`, classifies `reason` (`"reloaded"` if `url === undefined` or `isOriginAllowed(url, trust)`, otherwise `"navigated"`), tears down (`torn_down`: rotates `sessionId`, rejects pending requests with `BRIDGE_RELOADED`, emits `bridge:teardown` with `reason` and never `bridge:origin-rejected`/`onError`), and enters `"connecting"`. `onError` (`"error"`), `onContentProcessDidTerminate` (`"process-terminated"`), and `onRenderProcessGone` (`"process-terminated"`) call `reset(reason)`; `onLoadEnd` calls `probe()` when not `"ready"` and is a no-op when `"ready"`; `onNavigationStateChange` is never wired to reset |
| W4 | `composeWebViewProps(extra)` accepts consumer `react-native-webview` callbacks with arbitrary event parameter types under `strictFunctionTypes`, forwards all received runtime arguments to both bridge and consumer handlers, preserves `extra.onShouldStartLoadWithRequest` directly in `https` / `baseUrl` modes (where the bridge defines no navigation handler), and in `localHtml` `lockNavigation: true` mode returns `false` if either returns `false` |
| W5 | In `localHtml` `lockNavigation: true` mode, `webViewProps.onShouldStartLoadWithRequest(req)` rejects non-top-frame navigations (`req.isTopFrame === false`), permits `""` / `"about:blank"` when `req.isTopFrame !== false` (allowing initial loads and reloads to proceed through `onLoadStart`), and returns `false` with `bridge:navigation-blocked` for all blocked URLs while preserving the active session; disallowed URLs observed on `onLoadStart` follow `W3` (`bridge:teardown` with `reason: "navigated"` -> `"connecting"` when not `"idle"`), while disallowed URLs on inbound `onMessage` follow Step 3 of `protocol-v1` (`bridge:origin-rejected` + `onError` + `reset("navigated")` when `"connecting"` or `"ready"`, no teardown when `"idle"` or `"torn_down"`) |
| W6 | When `webViewRef.current` is `null`, `probe()` is a no-op (no `bridge:probe`, no state change), `request()` rejects with `BRIDGE_NOT_READY`, and `emit()` returns `{ ok: false, error }` with `BRIDGE_NOT_READY` (neither throws synchronously) |
| W7 | `useWebViewBridge` returns a stable facade whose `useEffect` cleanup calls internal `suspend()` (`getState() === "torn_down"`, rejects pending calls with `BRIDGE_DISPOSED`, rotates `sessionId`, suspends transport, preserves `handle()`/`on()` registrations); on React 18/19 `StrictMode` remount, `resume()` reactivates transport and injects guarded `probe()` with the rotated `sessionId` so an already-ready client re-handshakes. Inline `trust` objects with identical values do not reset an active session on parent re-renders, whereas changing `channel` or `trust` configuration resets the prior session and re-initializes for the new config |
| W8 | Two bridges with distinct `channel` names coexist on the same screen (iPad split panes) with zero cross-talk |

## 6. `./webview-bootstrap` & `./webview-client`

### 6.1. `./webview-bootstrap` (Host-injected standalone script)

Zero external imports. Consumed by React Native hosts passing `injectedJavaScriptBeforeContentLoaded` or embedding inline `source={{ html }}`.

```ts
/**
 * Pre-compiled ES2019 IIFE script string ending with "; true;".
 * Installs globalThis.__zealakitRnBridge (Protocol v1 contract §6).
 * Safe to inject multiple times (idempotent).
 */
export const WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT: string;
```

### 6.2. `./webview-client` (Bundled web app module)

Zero imports of `react`, `react-native`, or `react-native-webview`. Compiled in the same dual `tsc` passes (`lib: ["ES2022"]`) using structural `globalThis` access (zero `DOM` globals, zero `declare global { interface Window }`). Does **not** export `WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT` so web bundles never duplicate the bridge as a string literal.

```ts
export type WebViewClientTransport = {
  postMessage(data: string): void;
};

export type WebViewClientOptions = {
  readonly channel?: string | undefined;                // default "default"
  readonly transport?: WebViewClientTransport | undefined; // defaults to globalThis.ReactNativeWebView
  readonly autoReady?: boolean | undefined;             // default true: sends "ready" + bounded backoff retry until "ack"
  readonly readyRetryIntervalsMs?: readonly number[] | undefined; // default [100, 200, 400, 800, 1600]
  readonly timeoutMs?: number | undefined;              // default 10000
  readonly maxPayloadBytes?: number | undefined;        // default 262144
  readonly maxPendingRequests?: number | undefined;     // default 64
  readonly onDiagnostic?: ((event: BridgeDiagnosticEvent) => void) | undefined;
  readonly onError?: ErrorHandler | undefined;
};

export type WebViewClient<
  TInbound extends BridgeMethodMap = BridgeMethodMap,
  TOutbound extends BridgeMethodMap = BridgeMethodMap,
  TInboundEvents extends BridgeEventMap = Record<string, never>,
  TOutboundEvents extends BridgeEventMap = Record<string, never>,
> = BridgeEndpoint<TInbound, TOutbound, TInboundEvents, TOutboundEvents> & {
  connect(): void; // sends "ready" (for autoReady: false or manual re-handshake after retry exhaustion)
};

export function createWebViewClient<
  TInbound extends BridgeMethodMap = BridgeMethodMap,
  TOutbound extends BridgeMethodMap = BridgeMethodMap,
  TInboundEvents extends BridgeEventMap = Record<string, never>,
  TOutboundEvents extends BridgeEventMap = Record<string, never>,
>(
  options?: WebViewClientOptions | undefined,
): WebViewClient<TInbound, TOutbound, TInboundEvents, TOutboundEvents>;
```

Normative runtime rules:

| Code | Rule |
| --- | --- |
| C1 | `./webview-client` and `./webview-bootstrap` have zero imports of `react`, `react-native`, or `react-native-webview`; `./webview-client` works in Vite/Next/Webpack and offline Node tests with a custom `transport` |
| C2 | `createWebViewClient` registers its channel receiver on `globalThis.__zealakitRnBridgeReceivers[channel]` on creation and deletes it on `dispose()` only when `globalThis.__zealakitRnBridgeReceivers[channel] === ownReceiver` |
| C3 | When `globalThis.ReactNativeWebView` is absent (desktop browser preview) and no custom `transport` is given, `createWebViewClient` does not throw at creation; `request()` rejects with `BRIDGE_NOT_READY` and `emit()` returns `{ ok: false, error }` |
| C4 | With `autoReady: true` (default), sends `"ready"` (omitting `sessionId`) on init and retries on `readyRetryIntervalsMs` until `"ack"` binds `sessionId`, retries exhaust (staying in `"connecting"` awaiting `"probe"` or `connect()`), or `dispose()` runs. With `autoReady: false`, stays in `"idle"` (`getSessionId() === null`) until `connect()` or host `"probe"`. Receiving a host `"probe"` with a mismatched `sessionId` while `"ready"` rejects prior in-flight requests (`BRIDGE_RELOADED`), clears `sessionId = null`, enters `"connecting"`, and replies `"ready"` |
| C5 | `WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT` (exported exclusively from `./webview-bootstrap`) is pre-compiled ES2019 JS, idempotent on re-injection, installs `globalThis.__zealakitRnBridge`, and ends with `; true;` |
| C6 | Shares the exact Wire Protocol v1 codec, canonical key ordering, UTF-8 byte cap, and `BridgeErrorCode` union with `./webview` |

## 7. `./overlay` — Factory + Provider LIFO JS overlay stack

Coordinates **JS-rendered overlays** (custom sheets, drawers, popovers, context menus). Out of scope: overriding RN `<Modal>` native Android back interception or replacing React Navigation v7 / Android 14+ predictive back.

```ts
export type BackPolicy = "dismiss" | "block" | "passthrough";

export type OverlayEntryOptions = {
  readonly label?: string | undefined;          // debug label for getSnapshot()
  readonly modal?: boolean | undefined;         // default false; drives hasModalOverlay & a11y background props
  readonly backPolicy?: BackPolicy | undefined; // default "dismiss"
  readonly onRequestDismiss?: (() => void) | undefined;
};

export type OverlayEntryHandle = {
  readonly id: string;
  update(options: Partial<OverlayEntryOptions>): void;
  release(): void; // idempotent
};

export type OverlaySnapshotEntry = {
  readonly id: string;
  readonly label?: string | undefined;
  readonly modal: boolean;
  readonly backPolicy: BackPolicy;
  readonly depth: number; // 0-indexed from bottom-most active layer (0, 1, ...)
};

export type OverlayStackSnapshot = {
  readonly entries: readonly OverlaySnapshotEntry[];
  readonly active: boolean;
  readonly hasActiveOverlay: boolean;
  readonly hasModalOverlay: boolean;
  readonly isInterceptingBack: boolean;
};

export type OverlayStackOptions = {
  readonly active?: boolean | undefined; // default true
  readonly onError?: ErrorHandler | undefined;
};

export type OverlayStack = {
  register(options?: OverlayEntryOptions | undefined): OverlayEntryHandle;
  setActive(active: boolean): void;      // focus gate for React Navigation screens
  handleBackPress(): boolean;
  getSnapshot(): OverlayStackSnapshot;
  subscribe(listener: () => void): Cleanup;
  dispose(): void;
};

export function createOverlayStack(options?: OverlayStackOptions | undefined): OverlayStack;

export type OverlayProviderProps = {
  readonly stack?: OverlayStack | undefined;
  readonly active?: boolean | undefined; // defaults to true for internally owned stack; synced to stack.setActive(active) when explicitly passed
  readonly onError?: ErrorHandler | undefined;
  readonly children: React.ReactNode;
};

export function OverlayProvider(props: OverlayProviderProps): React.JSX.Element;
export function useOverlayStack(): OverlayStack;
export function useOverlaySnapshot(): OverlayStackSnapshot;
export function useOverlayLayer(options: OverlayEntryOptions & { readonly active?: boolean | undefined }): {
  readonly isTopmost: boolean;
  readonly depth: number; // 0-indexed from bottom-most active layer, or -1 when inactive
};
export function getBackgroundA11yProps(hasModalOverlay: boolean): {
  readonly accessible?: false | undefined;
  readonly accessibilityElementsHidden: boolean;
  readonly importantForAccessibility: "auto" | "no-hide-descendants";
};
```

Normative runtime rules:

| Code | Rule |
| --- | --- |
| O1 | Zero module-level mutable singletons: every `<OverlayProvider>` owns its own internal `OverlayStack` stored in a ref (or uses an explicit external `stack` prop); `useOverlayStack()` outside a provider throws `RnFoundationError("MISSING_PROVIDER", ...)`. For internally owned stacks, `useEffect` cleanup (including `StrictMode` unmount) calls internal `suspend()` (detaching `BackHandler` without triggering terminal `dispose()` so child `useOverlayLayer` cleanups and `StrictMode` remounts succeed); remount calls internal `resume()` (re-attaching `BackHandler` if `active && interceptingCount > 0`), and true unmount leaves zero `BackHandler` subscriptions or subscribers after children release. External `stack` props are never suspended or disposed by `<OverlayProvider>` |
| O2 | `interceptingCount` is defined as the number of currently registered entries whose `backPolicy !== "passthrough"`, recomputed on `register()`, `release()`, and `handle.update({ backPolicy })`. `BackHandler.addEventListener("hardwareBackPress", ...)` attaches when `active && !suspended && interceptingCount` transitions `0 -> 1`, detaches and re-attaches on each `n -> n+1` intercepting push while `active && !suspended` so the newest overlay reclaims LIFO top priority, and detaches via `subscription.remove()` on `1 -> 0` (never calls removed `BackHandler.removeEventListener`) |
| O3 | On back press, walk from topmost entry downward: skip `"passthrough"` entries; if `"block"`, return `true` without dismissing or falling through; if `"dismiss"`, invoke `onRequestDismiss` and return `true`; if no intercepting entry matches, return `false` |
| O4 | Each registration uses a unique internal identity so out-of-order unmounts and React `StrictMode` mount -> cleanup -> remount cycles never remove a newer registration; `depth` is 0-indexed from the bottom-most active entry (`0, 1, ...`), and `useOverlayLayer({ active: false })` returns `{ isTopmost: false, depth: -1 }` |
| O5 | `release()` is idempotent; releasing an already-released handle emits a dev-only warning and does not mutate stack state |
| O6 | `onRequestDismiss` runs inside `try/catch`; exceptions route to `onError` and do not corrupt the stack or prevent subsequent cleanup |
| O7 | `<OverlayProvider>` prop precedence: when `stack` is omitted, `active` defaults to `true` (and `onError` binds to the internal stack). When an external `stack` is supplied and `active` is omitted (`undefined`), the external stack's active state is left untouched; when both `stack` and `active` (boolean) are supplied, `<OverlayProvider>` emits a dev-only warning once and explicitly syncs `stack.setActive(active)`. `setActive(false)` detaches `BackHandler` while preserving entries; `setActive(true)` re-attaches if `!suspended && interceptingCount > 0` |
| O8 | `getSnapshot()` returns a referentially stable snapshot when unchanged (compatible with `useSyncExternalStore`), with `hasActiveOverlay = entries.length > 0`, `hasModalOverlay = entries.some((entry) => entry.modal)`, and `isInterceptingBack = active && !suspended && interceptingCount > 0` |
| O9 | `useOverlayLayer` updates options via `handle.update(...)` without unregistering/re-registering when inline callbacks change |
| O10 | `getBackgroundA11yProps(true)` returns `{ accessible: false, accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants" }`; `getBackgroundA11yProps(false)` returns `{ accessibilityElementsHidden: false, importantForAccessibility: "auto" }` (omitting `accessible` so consumer `accessible={true}` props are not overridden) |
| O11 | `OverlayStack.dispose()` is terminal and idempotent: it detaches any active `BackHandler` subscription and clears all entries and subscribers on first call, and is a no-op without warning on subsequent calls; calling `register()` after `dispose()` emits a dev-only warning and returns an inert no-op handle, and calling `subscribe()` after `dispose()` returns an inert `Cleanup` without re-adding to the cleared subscribers set |

## 8. `./keyboard` — Thin normalized software keyboard state

Normalized JS state wrapping RN `Keyboard`. Out of scope: 60fps Android frame-by-frame keyboard animation and iPadOS floating/split keyboard occlusion math.

```ts
export type KeyboardPhase = "hidden" | "showing" | "shown" | "hiding";

export type KeyboardCoordinates = {
  readonly height: number;
  readonly width: number;
  readonly screenX: number;
  readonly screenY: number;
};

export type KeyboardState = {
  readonly visible: boolean;
  readonly phase: KeyboardPhase;
  readonly height: number; // clamped >= 0, measured from screen bottom edge (includes bottom safe area)
  readonly coordinates: KeyboardCoordinates | null;
  readonly duration: number | null; // null on Android
  readonly easing: string | null;   // null on Android
};

export type UseKeyboardOptions = {
  readonly enabled?: boolean | undefined; // default true
};

export function useKeyboard(options?: UseKeyboardOptions | undefined): KeyboardState;
```

Normative runtime rules:

| Code | Rule |
| --- | --- |
| K1 | When `enabled` is `true` (default), initial snapshot seeds synchronously from `Keyboard.isVisible()` and `Keyboard.metrics()` (guarded with `typeof ... === "function"` checks, falling back to `false` / `undefined` when absent) so mounting while keyboard is already open reports `visible: true`, `phase: "shown"`, and non-zero `height`; if `Keyboard.isVisible()` returns `true` while `Keyboard.metrics()` returns `undefined`, seed `{ visible: true, phase: "shown", height: 0, coordinates: null, duration: null, easing: null }`. When `enabled` is `false`, attaches zero `Keyboard`/`AppState`/`Dimensions` listeners, skips seeding, and returns the constant hidden snapshot `{ visible: false, phase: "hidden", height: 0, coordinates: null, duration: null, easing: null }` (and toggling `true -> false` detaches listeners and resets immediately to that hidden snapshot) |
| K2 | Event state transitions: on iOS, `keyboardWillShow` sets `{ visible: true, phase: "showing" }` with normalized coordinates/duration/easing; `keyboardDidShow` sets `{ visible: true, phase: "shown" }` and updates normalized `height`/`coordinates` from `endCoordinates` when present; `keyboardWillHide` sets `{ visible: false, phase: "hiding", height: 0 }` while preserving normalized `coordinates` from `endCoordinates` (or `null` if absent) and event `duration`/`easing`; `keyboardDidHide` resets `{ visible: false, phase: "hidden", height: 0, coordinates: null, duration: null, easing: null }`; `keyboardWillChangeFrame` updates coordinates/duration/easing and clamped `height`, setting `visible: height > 0` and `phase: height > 0 ? (prev === "showing" ? "showing" : "shown") : (prev === "hiding" ? "hiding" : "hidden")`. On Android, subscribes to `keyboardDidShow` (`visible: true`, `phase: "shown"`, `duration: null`, `easing: null`) and `keyboardDidHide` (`visible: false`, `phase: "hidden"`, `height: 0`, `coordinates: null`, `duration: null`, `easing: null`) |
| K3 | Non-finite or negative coordinates/heights clamp to `0` |
| K4 | When `enabled` is `true`, reconciles state against `Keyboard.isVisible()` / `Keyboard.metrics()` when `AppState` returns to `"active"` or window `Dimensions` change, preventing stuck-open states on Android |
| K5 | Returns a referentially stable `KeyboardState` when values have not changed and cleans up all subscriptions on unmount |

**Platform notes (documentation):** `height` includes the bottom safe-area inset (avoid double padding when paired with `SafeAreaView` or Android `adjustResize`), and iPadOS external/hardware keyboards may report a ~55–69pt shortcut bar.

## 9. `./measure` — On-demand Fabric-first layout measurement

On-demand anchoring for popovers, menus, and toolbars. Purely structural (`react` peer only, zero `react-native` import). Out of scope: continuous tracking inside scrolling `ScrollView` / `FlatList`.

```ts
export type WindowRect = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

export type RelativeRect = WindowRect & {
  readonly windowRect: WindowRect;
  readonly containerRect: WindowRect;
};

export type Offset2D = {
  readonly x?: number | undefined;
  readonly y?: number | undefined;
};

export type MeasurableNodeLike = {
  getBoundingClientRect?: (() => { readonly x: number; readonly y: number; readonly width: number; readonly height: number }) | undefined;
  measureInWindow?: ((callback: (x: number, y: number, width: number, height: number) => void) => void) | undefined;
};

export type MeasurableRef<T extends MeasurableNodeLike = MeasurableNodeLike> = ((node: T | null) => void) &
  RefObjectLike<T>; // contravariant callback ref + RefObjectLike (JSX-assignable in React 18 & 19 for both useMeasure() and useMeasure<View>())

export type MeasureOptions = {
  readonly offset?: Offset2D | undefined;          // explicit caller offset; never auto-adds StatusBar.currentHeight
  readonly timeoutMs?: number | undefined;         // default 250; finite number > 0; resolves to null on timeout
  readonly preferSyncFabric?: boolean | undefined; // default true: prefers getBoundingClientRect() on RN >= 0.79
};

export function measureInWindow(
  ref: RefObjectLike<MeasurableNodeLike>,
  options?: MeasureOptions | undefined,
): Promise<WindowRect | null>;

export function measureRelativeTo(
  targetRef: RefObjectLike<MeasurableNodeLike>,
  containerRef: RefObjectLike<MeasurableNodeLike>,
  options?: MeasureOptions | undefined,
): Promise<RelativeRect | null>;

export function measureInWindowSync(
  ref: RefObjectLike<MeasurableNodeLike>,
  options?: { readonly offset?: Offset2D | undefined } | undefined,
): WindowRect | null;

export function measureRelativeToSync(
  targetRef: RefObjectLike<MeasurableNodeLike>,
  containerRef: RefObjectLike<MeasurableNodeLike>,
  options?: { readonly offset?: Offset2D | undefined } | undefined,
): RelativeRect | null;

export function useMeasure<T extends MeasurableNodeLike = MeasurableNodeLike>(): {
  readonly ref: MeasurableRef<T>; // JSX-assignable in React 18 & React 19 for both useMeasure() and useMeasure<View>()
  measure(options?: MeasureOptions | undefined): Promise<WindowRect | null>;
  measureRelativeTo(
    containerRef: RefObjectLike<MeasurableNodeLike>,
    options?: MeasureOptions | undefined,
  ): Promise<RelativeRect | null>;
  measureSync(options?: { readonly offset?: Offset2D | undefined } | undefined): WindowRect | null;
  measureRelativeToSync(
    containerRef: RefObjectLike<MeasurableNodeLike>,
    options?: { readonly offset?: Offset2D | undefined } | undefined,
  ): RelativeRect | null;
};
```

Normative runtime rules:

| Code | Rule |
| --- | --- |
| M1 | When `preferSyncFabric` is `true` (default) and `node.getBoundingClientRect` is a function (RN `>= 0.79` Fabric), reads synchronous bounds without waiting for an async callback; `measureInWindowSync` / `measureRelativeToSync` provide synchronous pre-paint reads inside `useLayoutEffect` (returning `null` when `getBoundingClientRect` is absent) |
| M2 | Falls back to `measureInWindow` when `getBoundingClientRect` is unavailable, guarded by `timeoutMs` (default `250`) resolving to `null` so detached/flattened Android nodes never hang a Promise; non-finite or `<= 0` `timeoutMs` throws `RnFoundationError("INVALID_ARGUMENT", ...)` synchronously |
| M3 | Returns `null` if `ref.current` is `null`, unmounted before callback fires, timed out, or any returned coordinate is non-finite (`NaN`/`Infinity`). Never uses `AbortSignal` (`lib: ["ES2022"]`) |
| M4 | `measureRelativeTo` uses `getBoundingClientRect()` ONLY when **both** `target` and `container` expose it (falling back to `measureInWindow` for both otherwise) so subtraction always shares one coordinate origin, returning `{ x: target.x - container.x + offset.x, y: target.y - container.y + offset.y, width: target.width, height: target.height, windowRect, containerRect }` |
| M5 | Never adds automatic `StatusBar.currentHeight` offsets (produces incorrect coordinates under Android 15 `edgeToEdgeEnabled: true` and multi-window) |
| M6 | `useMeasure()` returns a stable `MeasurableRef<T>` (contravariant callback ref + `.current` property assignable to `<View ref={ref} />` in React 18/19 for both `useMeasure()` and `useMeasure<View>()`), resets its mounted flag to `true` on `useEffect` mount and `StrictMode` remount, and shares one monotonic sequence token across `measure()` and `measureRelativeTo()` (incremented on each call and on `useEffect` cleanup so superseded or pre-unmount calls resolve to `null`) |

**Platform notes (documentation):** Android layout-only `<View>` targets must set `collapsable={false}` so view flattening does not strip the native view before measurement.

## 10. `./viewport` — Platform-neutral semantic width classes

React Native subpath (`react`, `react-native`). Pure window-width classifier plus `useSyncExternalStore`-backed hook over `Dimensions`, decoupled from `Platform.isPad`.

```ts
export type ViewportWidthClass = "compact" | "medium" | "expanded";
export type ViewportAspect = "portrait" | "landscape" | "square";

export type ViewportBreakpoints = {
  readonly medium: number;   // default 600 (compact: width < 600)
  readonly expanded: number; // default 840 (medium: 600 <= width < 840; expanded: width >= 840)
};

export type ViewportSnapshot = {
  readonly widthClass: ViewportWidthClass;
  readonly aspect: ViewportAspect;
  readonly isCompact: boolean;
  readonly isMedium: boolean;
  readonly isExpanded: boolean;
};

export type UseViewportClassOptions = {
  readonly breakpoints?: Partial<ViewportBreakpoints> | undefined;
};

export const DEFAULT_VIEWPORT_BREAKPOINTS: ViewportBreakpoints; // { medium: 600, expanded: 840 }

export function classifyViewport(
  dimensions: { readonly width: number; readonly height: number },
  breakpoints?: Partial<ViewportBreakpoints> | undefined,
): ViewportSnapshot;

export function useViewportClass(options?: UseViewportClassOptions | undefined): ViewportSnapshot;
```

Normative runtime rules:

| Code | Rule |
| --- | --- |
| V1 | `classifyViewport` is a pure function with inclusive lower bounds: `width < medium -> "compact"`, `medium <= width < expanded -> "medium"`, `width >= expanded -> "expanded"`; validates `Number.isFinite(medium) && Number.isFinite(expanded) && 0 < medium && medium < expanded` (throws `RnFoundationError("INVALID_ARGUMENT", ...)` on invalid overrides) |
| V2 | `aspect` classifies `width > height -> "landscape"`, `height > width -> "portrait"`, `width === height -> "square"` (reflects window aspect, not hardware device orientation) |
| V3 | `useViewportClass` subscribes via `useSyncExternalStore` over `Dimensions.addEventListener("change", ...)`, compares primitive `medium` and `expanded` numbers (so inline `{ breakpoints: { medium: 640 } }` objects do not churn subscriptions), and returns the same snapshot reference when `widthClass` and `aspect` have not changed |
| V4 | Presets never rely on `Platform.isPad` and never expose OS-mode names like `isSlideOver` or `isSplitView` |
| V5 | Zero `Dimensions` listeners remain attached after unmount |

## 11. `./announcer` — Background-aware coalesced announcer & screen-reader state

```ts
export type AnnounceOptions = {
  readonly queue?: boolean | undefined;   // default true on iOS when announceForAccessibilityWithOptions is available
  readonly delayMs?: number | undefined;  // default 0 (optional coalesce/deferral window for VoiceOver focus transitions)
};

export type AnnouncerHandle = {
  announce(message: string, options?: AnnounceOptions | undefined): void;
  cancelPending(): void;
  dispose(): void;
};

export function createAnnouncer(): AnnouncerHandle;
export function useAnnouncer(): {
  readonly announce: (message: string, options?: AnnounceOptions | undefined) => void;
  readonly cancelPending: () => void;
};
export function useScreenReaderEnabled(): boolean;
```

Normative runtime rules:

| Code | Rule |
| --- | --- |
| N1 | Empty or whitespace-only messages are no-ops |
| N2 | Feature-detects `AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue })` on iOS and falls back to `AccessibilityInfo.announceForAccessibility(message)` |
| N3 | When `delayMs > 0`, schedules a single latest-wins coalesced timer; calling `announce` again before expiry replaces the pending message and resets the timer; non-finite or `< 0` `delayMs` throws `RnFoundationError("INVALID_ARGUMENT", ...)` synchronously |
| N4 | Calling `announce()` while `AppState.currentState !== "active"` drops the announcement immediately (no `AccessibilityInfo` call and no timer scheduled). Pending delayed announcements cancel automatically on `cancelPending()`, `dispose()`, unmount, or when `AppState` transitions out of `"active"`. `AppState` is attached lazily only while a `delayMs > 0` timer is pending (`0 -> 1` attach, `1 -> 0` detach), and `useAnnouncer()` uses a `StrictMode`-safe facade so cleanup cancels pending work without killing the facade on remount |
| N5 | `useScreenReaderEnabled()` resolves `AccessibilityInfo.isScreenReaderEnabled()` with an unmount guard (never updates state after unmount; rejected promises are caught without throwing or logging and preserve current state, initially `false`), subscribes to `"screenReaderChanged"`, and removes the subscription on unmount |

**Platform notes (documentation):** Prefer `accessibilityLiveRegion` over imperative announcements for persistent status UI, especially given Android 16+ deprecation of `View.announceForAccessibility`.

## 12. `./app-state` — Transition-aware `AppState` hooks

```ts
export type AppStateValue = "active" | "background" | "inactive" | "unknown" | "extension";
export type StableAppStateValue = "active" | "background" | "unknown";

export type AppStateTransition = {
  readonly previous: AppStateValue;
  readonly current: AppStateValue;
  readonly lastStableState: StableAppStateValue; // last non-"inactive"/non-"extension" state before this transition
  readonly returnedFromBackground: boolean;      // true when lastStableState === "background" && current === "active"
  readonly enteredBackground: boolean;           // true when previous !== "background" && current === "background"
  readonly becameActive: boolean;                // true when previous !== "active" && current === "active"
  readonly becameInactive: boolean;              // true when previous === "active" && current === "inactive"
};

export type UseAppStateTransitionOptions = {
  readonly onTransition?: ((transition: AppStateTransition) => void) | undefined;
  readonly onForeground?: (() => void) | undefined;  // fires ONLY when returnedFromBackground === true
  readonly onBackground?: (() => void) | undefined;  // fires ONLY when enteredBackground === true
  readonly onError?: ErrorHandler | undefined;
};

export function useAppState(): AppStateValue;
export function useAppStateTransition(options: UseAppStateTransitionOptions): void;
```

Normative runtime rules:

| Code | Rule |
| --- | --- |
| L1 | `useAppState()` reads state via `useSyncExternalStore` so transitions occurring between render and effect commit are never missed |
| L2 | iOS transient `"active" -> "inactive" -> "active"` transitions keep `lastStableState === "active"`, setting `becameActive: true` and `returnedFromBackground: false`, so `onForeground` does **not** fire on Face ID prompts, Control Center, or system alerts |
| L3 | `returnedFromBackground` is `true` (and `onForeground` fires) when `lastStableState === "background" && current === "active"`, covering both direct `"background" -> "active"` (Android) and `"background" -> "inactive" -> "active"` (iOS wake) |
| L4 | Initial `lastStableState` seeds to `"active"` or `"background"` when `AppState.currentState` starts in either state, and to `"unknown"` when starting as `"unknown"`, `"inactive"`, or `"extension"`, so initial `"unknown" -> "active"`, `"inactive" -> "active"`, or `"extension" -> "active"` transitions set `returnedFromBackground: false` and do not fire `onForeground` |
| L5 | `useAppStateTransition` returns `void` (imperative listener only, causing zero re-renders on iOS `"inactive"` flicker), stores inline callbacks in refs so re-renders do not re-subscribe, routes throwing callbacks to `onError`, and detaches via `.remove()` on unmount |

## 13. Root `.` authoritative export policy

Root `.` (`src/index.ts`) exports **only** the following runtime-neutral metadata, error utilities, and shared types:
- Runtime exports: `VERSION`, `RnFoundationError`, `isRnFoundationError`
- Type-only exports: `Cleanup`, `RefObjectLike`, `ErrorContext`, `ErrorHandler`, `RnFoundationErrorCode`, `BridgeErrorCode`, `BridgeWireError`, `BridgeResetReason`, `BridgeHttpsTrust`, `BridgeLocalHtmlTrust`, `BridgeTrustPolicy`, `BridgeState`, `BridgeMethodMap`, `BridgeEventMap`, `BridgeRequestOptions`, `BridgeEmitResult`, `BridgeEndpoint`, `BridgeDiagnosticKind`, `BridgeDiagnosticEvent`

`WindowRect` and `Offset2D` live exclusively in `./measure`. Root `.` never re-exports `./webview`, `./webview-bootstrap`, `./webview-client`, or any `react` / `react-native` module.

## 14. Required tests & offline CI strategy

All Phase 1 verification runs offline in Node `>= 20` without Xcode or Android SDK:

| Layer | Command / Tool | Scope |
| --- | --- | --- |
| Pure & internal unit tests | `node --test --import tsx tests/core/*.test.ts` | Internal bridge (`B1–B13`), `createWebViewBridge` (`W1–W6`, `W8`), `./webview-client` (`C1–C6`), `./webview-bootstrap` (`C5`), `./overlay` core & `getBackgroundA11yProps` (`O1–O8`, `O10–O11`), `./viewport` (`V1–V2`), `./measure` (`M1–M5`), `createAnnouncer` (`N1–N4`), security rules (`S1–S5`), performance stress tests (`P4`), and protocol compatibility using Node `mock.timers` |
| React hook unit tests | `node --test --import tsx --import ./tests/rn-loader.mjs tests/hooks/*.test.ts` | All React hooks (`useWebViewBridge` `W7`, `<OverlayProvider>`/`useOverlayLayer` `O1`, `O4`, `O7`, `O9`, `useKeyboard` `K1–K5`, `useMeasure` `M6`, `useViewportClass` `V3–V5`, `useAnnouncer`/`useScreenReaderEnabled` `N4–N5`, `useAppState`/`useAppStateTransition` `L1–L5`) tested via a `node:module` `"react-native"` mock under `<React.StrictMode>` |
| Source & DAG guard | `node scripts/check-source.mjs` | All 9 DAG rules in §2.3 via AST identifier scanning (including zero `interface` and zero banned globals, skipping string literals in `src/webview-bootstrap/generated-script.ts`), bootstrap freshness check (`--check`), `WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT` ends with `; true;` |
| Package & export guard | `node scripts/check-package.mjs` | Zero `dependencies`, optional `peerDependenciesMeta`, symmetric `exports`, `VERSION` sync, no install scripts (`S6`) |
| Publish & typecheck gate | `node scripts/check-publish.mjs` | `pnpm pack`, `publint`, `@arethetypeswrong/cli` (zero ignored rules), zero `NodeJS` type references in `dist/*/*.d.ts`, CJS `require()` + ESM `import` smoke test including cross-format `instanceof RnFoundationError` & `isRnFoundationError`, consumer `tsc --noEmit` with `lib: ["ES2022"]`, `@types/react@19.3.4`, and `typescript@7.0.2` (no `"type": "module"`, verifying `<View ref={ref} />` for both `useMeasure()` and `useMeasure<View>()`) |
| Lint & format | `oxlint --deny-warnings && oxfmt --check` | `tsconfig.base.json` flags (`"strict": true`, `"exactOptionalPropertyTypes": true`, `"verbatimModuleSyntax": true`) + `consistent-type-imports`/`exports`, `no-explicit-any`, `type` over `interface`, `kebab-case` filenames, `printWidth: 100`, `singleQuote: false` |

Every test title carries its spec code in brackets (e.g., `[B1]`, `[W3]`, `[O2]`, `[M4]`, `[L3]`) to support automated spec-coverage checks.

## 15. Security, performance & quality requirements

### 15.1. Security

| Code | Requirement | Verification |
| --- | --- | --- |
| S1 | WebView host requires explicit `https` or `localHtml` trust policy; never defaults to wildcard or silent `about:blank` allowance | `[B2]`, `[W5]` tests |
| S2 | Per-load `sessionId` fencing prevents cross-navigation response injection via `injectJavaScript` | `[B8]`, `[W3]` tests |
| S3 | Double-JSON encoding + `\u2028`/`\u2029`/`</` escaping + `; true;` terminator on all `injectJavaScript` calls | `[W2]` tests |
| S4 | Dual-side UTF-8 `maxPayloadBytes` (pre-send and O(1) length-band + canonical-prefix pre-`JSON.parse`) + `maxPendingRequests` backpressure cap | `[B3]`, `[B4]`, `[B6]` tests |
| S5 | `onDiagnostic` never emits raw message payloads, results, or credentials | `[B12]` tests |
| S6 | Supply chain: zero runtime `dependencies`, no install scripts, `publishConfig.provenance: true` | `scripts/check-package.mjs` |

### 15.2. Performance

| Code | Requirement | Verification |
| --- | --- | --- |
| P1 | Idle overlays register zero `BackHandler` listeners (`0 -> 1` attach, `n -> n+1` re-prioritize, `1 -> 0` detach); idle announcers register zero `AppState` listeners | `[O2]`, `[N4]` tests |
| P2 | `useViewportClass` re-renders only when `widthClass` or `aspect` changes, not on pixel ticks or inline `breakpoints` object identity | `[V3]` tests |
| P3 | `measureInWindow` / `measureRelativeTo` runs on-demand only (zero polling, zero scroll listeners) and uses synchronous Fabric `getBoundingClientRect()` when available | `[M1]`, `[M6]` tests |
| P4 | Pending request maps, active timer counts, overlay entry arrays, and subscriber sets return to `0` after 10,000 overlay register/release cycles or bridge request/timeout/dispose cycles | `[P4]` stress unit tests |
| P5 | `"sideEffects": false`, zero barrel re-exports in `.`, and separated `./webview-bootstrap` keep Metro and web subpath bundles isolated | `scripts/check-source.mjs` + esbuild subpath check |

### 15.3. Quality

| Code | Requirement | Verification |
| --- | --- | --- |
| Q1 | TypeScript `strict` + `exactOptionalPropertyTypes`; zero `any` in public API; `type` over `interface`; `kebab-case` files | `tsc`, `oxlint`, `check-source.mjs` |
| Q2 | Dual `tsc` ESM+CJS `exports` and matched `dist/esm/*.d.ts` + `dist/cjs/*.d.ts` pass `publint`, `@arethetypeswrong/cli` (zero ignored rules), and cross-format `RnFoundationError` identity checks | `scripts/check-publish.mjs` |
| Q3 | Emitted `.d.ts` compiles without errors under `typescript@7.0.2`, `@types/react@19.3.4`, `lib: ["ES2022"]`, and `moduleResolution: "bundler"` | Consumer smoke test in `check-publish.mjs` |
| Q4 | Dev warnings stripped in production builds (`__DEV__` / `NODE_ENV` DCE) | Production esbuild check |
| Q5 | Every normative runtime rule code (`B*`, `W*`, `C*`, `O*`, `K*`, `M*`, `V*`, `N*`, `L*`) and `S1–S5` has a `[code]` test; `S6` is verified by `check-package.mjs` | Unit test suite & CI script |
| Q6 | Phase 2 (deferred): API Extractor strict gates, automated `size-budgets.json`, and 9-locale docs | Tracked in [BRD §6](../brd/brd.en-US.md#6-package-scope) |

### 15.4. Platform & scope limits

1. **WebView security boundary (`./webview`, `./webview-client`):** The host authenticates the top-level document origin/session boundary and cannot defend against XSS inside a trusted first-party page; CSP, HTML sanitization, and avoiding binary/media blobs over the JSON bridge remain web-app responsibilities.
2. **Overlay & Back button (`./overlay`):** Coordinates JS-rendered overlays only; overriding native `<Modal>` back interception on Android or replacing React Navigation v7 / Android 14+ predictive back requires native/navigation listeners.
3. **Keyboard (`./keyboard`):** Reports bottom-safe-area-inclusive height from RN JS `Keyboard` events; 60fps Android frame-by-frame animation tracking and iPadOS floating/split keyboard occlusion require native libraries such as `react-native-keyboard-controller`.
4. **Measurement (`./measure`):** Runs on-demand only (no scroll-event tracking in `ScrollView` / `FlatList`), applies zero automatic `StatusBar.currentHeight` offsets (unreliable under Android 15 edge-to-edge), and requires `collapsable={false}` on layout-only Android `<View>` targets.
5. **Announcer (`./announcer`):** Drops announcements sent while backgrounded/inactive; prefer `accessibilityLiveRegion` for persistent status regions on Android 16+ given `View.announceForAccessibility` deprecation.

## 16. Phase 1 release criteria

- [ ] All 10 entries (`.`, `./webview`, `./webview-bootstrap`, `./webview-client`, `./overlay`, `./keyboard`, `./measure`, `./viewport`, `./announcer`, `./app-state`) implemented per §§2–13.
- [ ] Dual `tsc` ESM+CJS build, `oxlint`, `oxfmt --check`, `tsc --noEmit`, `check-source.mjs`, `check-package.mjs`, and `check-publish.mjs` (`publint` + `attw` with zero ignored rules + cross-format `RnFoundationError` + TS 7 / React 19 consumer check) all pass.
- [ ] Offline Node unit tests (`tsx`, Node `>= 20`) pass for all internal/pure modules and `<React.StrictMode>` hooks with every coded runtime rule covered.
- [ ] Smoke integration verified against `zealakit/templates/node/react-native/` (`StyleSheet` + React Navigation v7, no `react-native-webview` installed) and against a mock WebView + browser client test harness.
- [ ] Single English `README.md`, `LICENSE` (`MIT`), `docs/specs/*/*.en-US.md`, and repo-local `_plans/` complete.

# WebView Bridge Protocol v1 Contract

Dec 17, 2026 · Huy Edward Nguyen (@nqhed, Nguyen Quang Huy)

This document defines the exact Wire Protocol `v1` shared by `@zealakit/rn-foundation/webview`, `@zealakit/rn-foundation/webview-bootstrap`, and `@zealakit/rn-foundation/webview-client`.

Because mobile app binaries (App Store / Play Store) and hosted first-party web apps deploy on independent schedules, native hosts and web clients in production run skewed package versions. Wire Protocol `v1` is therefore versioned independently of package SemVer.

## 1. Compatibility rules

1. **Additive only.** After `1.0.0`, fields may only be added as optional (for example, future trace metadata). Changing a field type, changing message semantics, or removing a required field requires `v: 2` and a package major release.
2. **Ignore unknown fields.** Valid `v: 1` envelopes containing unrecognized properties must be accepted without error so newer clients can send additive metadata to older hosts (and vice versa).
3. **Canonical serializer key order.** Encoders must serialize `"protocol"` first and `"channel"` second in every JSON object (`{"protocol":"zealakit-rn-bridge","channel":"...",...}`) so receivers can identify matching bridge traffic via a bounded prefix check before parsing oversized payloads.
4. **Ignore non-bridge traffic.** Third-party scripts and WebView internals also call `window.ReactNativeWebView.postMessage`. Any incoming message that is not a JSON object with `protocol === "zealakit-rn-bridge"` and matching `channel` must be ignored without invoking `onError`, rejecting, or sending a wire reply (emitting `bridge:ignored-message` whenever `onDiagnostic` is configured).
5. **Inbound receiver rejection semantics.** Because `onMessage` and the browser receiver are void callbacks—and oversized, malformed, origin-rejected, or unsupported-version frames have no trusted parsed request `id`—receiver rejection means:
   - Drop RPC/event dispatch (never invoke registered `handle()` or `on()` callbacks).
   - Do **not** send a wire `response` frame.
   - Emit `onDiagnostic` with the matching kind (`bridge:protocol-mismatch`, `bridge:payload-rejected`, `bridge:parse-error`, or `bridge:origin-rejected`) and `errorCode`.
   - Invoke `onError(new RnFoundationError(code, ...), { module, operation: "receive" })` when configured.
   - On the host only, `bridge:origin-rejected` while in `"connecting"` or `"ready"` also triggers `reset("navigated")` per §3.

### Deterministic inbound processing pipeline

Both host (`onMessage`) and browser client execute inbound frames in this exact order:

1. **Suspension / disposal guard:** If suspended or `"disposed"`, ignore immediately (no diagnostics, no callbacks).
2. **Size check & canonical prefix filter (before `JSON.parse`):** Apply O(1) UTF-16 length bounds and exact `utf8ByteLength(raw)` per §5.1. If oversized (`> maxPayloadBytes`), inspect `raw.slice(0, 512)` (512 UTF-16 code units) for `"protocol":"zealakit-rn-bridge"` and `"channel":"<channel>"`: if matched, execute inbound rejection (§1.5, `BRIDGE_PAYLOAD_TOO_LARGE`, `bridge:payload-rejected`); otherwise ignore without invoking `onError` or sending a wire reply (emitting `bridge:ignored-message` when `onDiagnostic` is configured). If within `maxPayloadBytes`, check `raw.slice(0, 512)` for `"protocol":"zealakit-rn-bridge"` and `"channel":"<channel>"`: if not matched, ignore without invoking `onError` or sending a wire reply (emitting `bridge:ignored-message` when `onDiagnostic` is configured).
3. **Origin check (host only):** Validate `event.nativeEvent.url` via `isOriginAllowed(url, trust)`. If disallowed, execute inbound rejection (§1.5, `BRIDGE_ORIGIN_REJECTED`, `bridge:origin-rejected`, `onError`), and if host state is `"connecting"` or `"ready"`, execute `reset("navigated")` per §3.
4. **JSON parse:** Parse `raw` with `JSON.parse`. On throw or non-object value, execute inbound rejection (§1.5, `BRIDGE_MALFORMED_MESSAGE`, `bridge:parse-error`).
5. **Envelope & protocol version validation:** Re-verify `frame.protocol === "zealakit-rn-bridge"` and `frame.channel === channel` (non-match is ignored without invoking `onError` or sending a wire reply, emitting `bridge:ignored-message` when `onDiagnostic` is configured). Verify `frame.v === 1` (mismatch triggers inbound rejection §1.5, `BRIDGE_PROTOCOL_MISMATCH`, `bridge:protocol-mismatch`). Verify `frame.kind` and required fields for that kind (invalid triggers inbound rejection §1.5, `BRIDGE_MALFORMED_MESSAGE`, `bridge:parse-error`).
6. **Session fencing & FSM dispatch:** Handle `"ready"` (host) and `"ack"` / `"probe"` (client) per §3. For `"request"`, `"response"`, and `"event"`, require active state `"ready"` and `frame.sessionId === activeSessionId`; mismatch drops without invoking `onError` or sending a wire reply and emits `bridge:session-mismatch`.

## 2. Wire envelope schema

Every bridge frame serialized over `postMessage` (Web -> Native) or `injectJavaScript` (Native -> Web) is a UTF-8 JSON object matching one of six message kinds (`ready`, `ack`, `probe`, `request`, `response`, `event`).

### Common envelope fields

| Field | Type | Required | Meaning |
| --- | --- | --- | --- |
| `protocol` | `"zealakit-rn-bridge"` | yes (serialized 1st) | Fixed discriminator separating bridge frames from unrelated `postMessage` traffic. |
| `channel` | `string` | yes (serialized 2nd) | Instance-scoped channel name matching `/^[A-Za-z0-9._-]{1,64}$/` (default `"default"`), isolating multiple WebViews on iPad split screens and keeping the canonical header within the 512 UTF-16 code unit prefix check. |
| `v` | `1` | yes | Integer wire protocol version. |
| `kind` | `"ready" \| "ack" \| "probe" \| "request" \| "response" \| "event"` | yes | Discriminator for the six frame types below. |
| `sessionId` | `string` | omitted on `"ready"`; **yes** on `"ack"`, `"probe"`, `"request"`, `"response"`, `"event"` | Opaque non-empty per-document-load token generated by the host using a non-crypto instance counter and monotonic epoch (example: `zealakit-session-<instanceId>-<epoch>`). Prevents cross-navigation TOCTOU and stale frame injection. |

### `kind: "ready"` (Web -> Native)

Sent by the browser client on initialization (and retried on bounded backoff until `"ack"` arrives, or re-sent in response to a host `"probe"`). `sessionId` is omitted and `"ready"` is exempt from `sessionId` mismatch dropping.

| Field | Type | Required | Meaning |
| --- | --- | --- | --- |
| `clientVersion` | `string` | no | Optional package version string for diagnostics. |

### `kind: "ack"` (Native -> Web)

Sent by the host after validating origin/trust mode for `"ready"`, assigning the active `sessionId`.

| Field | Type | Required | Meaning |
| --- | --- | --- | --- |
| `sessionId` | `string` | yes | Active host session token bound to this document load. |
| `hostVersion` | `string` | no | Optional package version string for diagnostics. |

### `kind: "probe"` (Native -> Web)

Idempotent handshake recovery signal injected by the host on `onLoadEnd` or React `StrictMode` remount when the WebView document is already loaded.

| Field | Type | Required | Meaning |
| --- | --- | --- | --- |
| `sessionId` | `string` | yes | Host's current session token. If the client is not `"ready"` or holds a different `sessionId`, the client replies with `"ready"`; if already `"ready"` with the same `sessionId`, the probe is a no-op. |

### `kind: "request"` (Bidirectional)

| Field | Type | Required | Meaning |
| --- | --- | --- | --- |
| `sessionId` | `string` | yes | Active session token. |
| `id` | `string` | yes | Opaque non-empty correlation ID generated via a non-crypto instance counter and monotonic sequence (example: `zealakit-req-<instanceId>-<seq>`). |
| `method` | `string` | yes | Non-empty RPC method name. |
| `payload` | `unknown` | no | JSON-serializable request payload. |

### `kind: "response"` (Bidirectional)

| Field | Type | Required | Meaning |
| --- | --- | --- | --- |
| `sessionId` | `string` | yes | Active session token. |
| `id` | `string` | yes | Matching correlation ID from the originating `request`. |
| `ok` | `boolean` | yes | `true` for success (`result` present), `false` for failure (`error` present). |
| `result` | `unknown` | when `ok: true` | JSON-serializable return value. |
| `error` | `BridgeWireError` | when `ok: false` | Structured error object matching `BridgeWireError`. |

```ts
type BridgeWireError = {
  readonly code: BridgeErrorCode;
  readonly message: string;
  readonly details?: unknown;
};
```

### `kind: "event"` (Bidirectional fire-and-forget)

| Field | Type | Required | Meaning |
| --- | --- | --- | --- |
| `sessionId` | `string` | yes | Active session token. |
| `event` | `string` | yes | Non-empty event name. |
| `payload` | `unknown` | no | JSON-serializable event payload. |

## 3. Session FSM, handshake recovery & fencing

Host bridge states: `"idle" | "connecting" | "ready" | "torn_down" | "disposed"`. `getState()` returns `"torn_down"` while suspended (suspension is an internal flag, not a separate `BridgeState` member).

`BridgeResetReason = "reloaded" | "navigated" | "process-terminated" | "error"`.

### Complete host FSM transition table (deterministic; zero overlapping rows)

The host allocates its initial `sessionId` at construction while in `"idle"` (`getSessionId()` always returns a non-null `string` on the host).

| From | Event | To | Action |
| --- | --- | --- | --- |
| `idle` (not suspended) | `onLoadStart(event?)` | `connecting` | Keep initial `sessionId` and enter `"connecting"`. Do **not** emit `bridge:teardown`, `bridge:origin-rejected`, or `onError`, and do not reject with `BRIDGE_RELOADED` (disallowed initial URLs are blocked by `onShouldStartLoadWithRequest` in `localHtml` `lockNavigation: true` mode and checked at Step 3 of `onMessage`). |
| `connecting` \| `ready` \| `torn_down` (not suspended) | `onLoadStart(event?)` | `torn_down` -> `connecting` | Inspect `url = event?.nativeEvent?.url ?? event?.nativeEvent?.mainDocumentURL`. Classify `reason`: `"reloaded"` if `url === undefined` or `isOriginAllowed(url, trust)` is `true`; otherwise `"navigated"`. Increment `sessionEpoch`, allocate a fresh `sessionId`, synchronously reject any in-flight requests with `BRIDGE_RELOADED`, clear timers, emit `bridge:teardown` (with `reason`; never emits `bridge:origin-rejected` or `onError`), and enter `"connecting"`. |
| `idle` \| `connecting` \| `torn_down` (not suspended) | `probe()` / `onLoadEnd` | `connecting` (or unchanged if ref `null`) | If `webViewRef.current === null`, no-op (no state change, no `bridge:probe`); otherwise keep current `sessionId`, inject guarded `"probe"` frame, emit `bridge:probe`, and transition `idle` \| `torn_down` -> `"connecting"`. |
| `ready` (not suspended) | `onLoadEnd` | `ready` | No-op (already `"ready"`). |
| `ready` (not suspended) | `probe()` | `ready` | If `webViewRef.current === null`, no-op (no `bridge:probe`); otherwise keep current `sessionId`, inject guarded `"probe"` frame, emit `bridge:probe`. |
| `idle` \| `connecting` \| `torn_down` (not suspended) | Valid-origin `"ready"` | `ready` | Send `"ack"` with current `sessionId`; emit `bridge:ready`. |
| `ready` (not suspended) | Duplicate valid-origin `"ready"` | `ready` | Idempotently re-send `"ack"` with the **same** `sessionId`; do not rotate epoch or reject in-flight requests. |
| `connecting` \| `ready` (not suspended) | Matching bridge frame with disallowed origin on `onMessage` | `torn_down` | Execute inbound rejection (§1.5: `bridge:origin-rejected`, `onError`), then `reset("navigated")` (rotate `sessionEpoch`/`sessionId`, reject pending requests with `BRIDGE_RELOADED`, clear timers, emit `bridge:teardown` with `reason: "navigated"`). |
| `idle` \| `torn_down` (not suspended) | Matching bridge frame with disallowed origin on `onMessage` | unchanged | Execute inbound rejection (§1.5: `bridge:origin-rejected`, `onError`); no teardown. |
| `idle` \| `connecting` \| `ready` \| `torn_down` (not suspended) | `onContentProcessDidTerminate` (`"process-terminated"`), `onRenderProcessGone` (`"process-terminated"`), `onError` (`"error"`), or explicit `reset(reason?)` (default `reason: "reloaded"`) | `torn_down` | Increment `sessionEpoch`, allocate a fresh `sessionId`, synchronously reject all in-flight requests with `BRIDGE_RELOADED`, clear timers, emit `bridge:teardown` (with `reason`). |
| `idle` \| `connecting` \| `ready` \| `torn_down` | Internal `suspend()` (React `StrictMode` cleanup) | `torn_down` (suspended; `getState() === "torn_down"`) | Synchronously reject in-flight requests with `BRIDGE_DISPOSED`, clear timers, rotate `sessionEpoch`/`sessionId`, pause inbound/outbound dispatch (rejecting outgoing calls with `BRIDGE_DISPOSED` and ignoring inbound frames/callbacks), emit `bridge:teardown` (`reason: undefined`), and retain `handle()`/`on()` registrations owned by their individual `Cleanup` functions. |
| `torn_down` (suspended) | Internal `resume()` (React `StrictMode` remount) | `connecting` | Reactivate transport with the rotated `sessionId`, enter `"connecting"`, and call `probe()` when `webViewRef.current` is available. |
| `idle` \| `connecting` \| `ready` \| `torn_down` | `dispose()` | `disposed` | Synchronously reject all in-flight requests with `BRIDGE_DISPOSED`, clear timers/handlers, emit `bridge:teardown` (`reason: undefined`). Terminal state. |
| `disposed` | `dispose()` (or any other event) | `disposed` | No-op; does **not** emit a duplicate `bridge:teardown` event. |

### Complete browser client FSM transition table

The browser client initializes with `sessionId: null` (`getSessionId()` returns `null` prior to `"ack"`).

| From | Event | To | Action |
| --- | --- | --- | --- |
| `idle` | Init with `autoReady: true` (default) | `connecting` | Send `"ready"` (omitting `sessionId`) and start bounded backoff retry (`[100, 200, 400, 800, 1600]` ms, max 5 retries). |
| `idle` | Init with `autoReady: false` | `idle` | Wait passively with `sessionId: null` until `client.connect()` is called or a host `"probe"` arrives. |
| `idle` \| `connecting` | `client.connect()` or host `"probe"` | `connecting` | Send `"ready"` (omitting `sessionId`) and start/restart bounded backoff retry until `"ack"`. |
| `connecting` | Retry timer exhausted (no `"ack"`) | `connecting` | Stop retrying without error; remain in `"connecting"` awaiting a future host `"probe"` or `client.connect()`. |
| `idle` \| `connecting` | Valid `"ack"` | `ready` | Bind `sessionId = ack.sessionId`, cancel retry timer, emit `bridge:ready`. |
| `ready` | `client.connect()` | `ready` | No-op (already `"ready"`). |
| `ready` | `"ack"` with matching `sessionId` | `ready` | Idempotent no-op (absorbs duplicate `"ack"` from in-flight `"ready"` retry). |
| `ready` | `"ack"` with mismatched `sessionId` | `ready` | Drop without invoking `onError` and emit `bridge:session-mismatch` (session rotation uses `"probe"`). |
| `ready` | Host `"probe"` with matching `sessionId` | `ready` | Idempotent no-op. |
| `ready` | Host `"probe"` with mismatched `sessionId` | `connecting` | Synchronously reject in-flight requests bound to the prior `sessionId` with `BRIDGE_RELOADED`, reset `sessionId = null`, enter `connecting`, send `"ready"` with retry timer, and emit `bridge:teardown` (`reason: "reloaded"`). |
| `idle` \| `connecting` \| `ready` | `dispose()` | `disposed` | Reject pending requests with `BRIDGE_DISPOSED`, cancel timers, delete channel receiver, emit `bridge:teardown` once. Terminal state. |
| `disposed` | `dispose()` (or any other event) | `disposed` | No-op; does **not** emit a duplicate `bridge:teardown` event. |

### Handshake recovery & SPA rules

1. **Client `"ready"` retry & manual `connect()`:** When `autoReady: true` (default), the browser client sends `"ready"` on initialization and retries until `"ack"` arrives or retries exhaust (remaining in `"connecting"` until a host `"probe"` or `connect()` call). When `autoReady: false`, the client stays in `"idle"` until `connect()` or a host `"probe"`.
2. **Host `"probe"` recovery:** On `onLoadEnd` (if state is not `"ready"`) or after a React `StrictMode` effect remount (`resume()`), the host injects a guarded `"probe"` frame carrying its current `sessionId`.
3. **SPA navigation exemption:** `onNavigationStateChange` (triggered by `history.pushState`, `replaceState`, or hash changes) must **never** rotate `sessionEpoch` or tear down the bridge.
4. **Stale frame dropping:**
   - Any inbound `request`, `response`, or `event` carrying a `sessionId` that does not match the active `sessionId` is dropped and reported via `onDiagnostic` (`bridge:session-mismatch`). `"ready"` is exempt.
   - Before executing `injectJavaScript` for an async `response` or outbound `request`/`event`, the host re-checks that `sessionId` has not changed and state is `"ready"`. If the WebView navigated while an async handler was running, the outbound dispatch is dropped so tokens or CMS data are never injected into a new document.

## 4. Trust modes & pure-JS origin parsing

Because React Native's built-in `URL` polyfill throws `URL.origin is not implemented` on device, origin parsing uses a zero-dependency pure-JS RFC 3986 parser (scheme lowercased, host lowercased, default port stripped: `:443` for `https`, `:80` for `http`).

Every host bridge must select exactly one explicit trust mode:

### Mode A: `https` (first-party hosted web apps)
```ts
type BridgeHttpsTrust = {
  readonly mode: "https";
  readonly allowedOrigins: readonly string[]; // exact "https://host[:port]" entries
  readonly allowHttpInDev?: boolean | undefined; // default false; permits "http://" origins only when enabled and resolved isDev is true
  readonly isDev?: boolean | undefined; // optional override; defaults to internal isDev() (__DEV__ then NODE_ENV !== "production")
};
```
- Rejects `"null"`, `about:`, `data:`, `javascript:`, `blob:`, `file:`, and missing/malformed `nativeEvent.url`.
- Exact `scheme + host + port` match against normalized `allowedOrigins`. No wildcard subdomain matching by default.

### Mode B: `localHtml` (bundled `source={{ html }}` documents)
```ts
type BridgeLocalHtmlTrust =
  | {
      readonly mode: "localHtml";
      readonly baseUrl: string; // synthetic origin e.g. "https://editor.local" passed to <WebView source={{ html, baseUrl }} />
    }
  | {
      readonly mode: "localHtml";
      readonly lockNavigation: true; // permits "", "about:blank", or undefined URLs; caller must wire webViewProps.onShouldStartLoadWithRequest
    };
```
- Never silently widens `https` mode to allow `about:blank` or `"null"`.
- In `baseUrl` mode, incoming messages must match the parsed `baseUrl` origin.
- In `lockNavigation: true` mode:
  - `webViewProps.onShouldStartLoadWithRequest(req)`:
    - If `req.isTopFrame === false`: returns `false` and emits `bridge:navigation-blocked` (subframe navigations are blocked while preserving the active session).
    - If `req.isTopFrame` is `true` or `undefined`: permits `req.url === "" || req.url === "about:blank"` (allowing initial local HTML loads as well as document/host reloads, which flow through `onLoadStart` per §3). For any other URL (e.g., `https://`, `http://`, `file://`, `data:`, `javascript:`), returns `false` and emits `bridge:navigation-blocked` while preserving the active session (because the `about:blank` document remains intact).
  - Incoming `onMessage` URLs are permitted only when `url` is `""`, `"about:blank"`, or `undefined`. Any other URL follows the unified inbound origin-rejection pipeline (§1.5 and §3: `BRIDGE_ORIGIN_REJECTED` + `onError`, plus `reset("navigated")` when host state is `"connecting"` or `"ready"`).
  - Spreading `webViewProps` (including `onShouldStartLoadWithRequest`) onto `<WebView>` is a documented caller obligation; `onMessage` alone cannot verify at runtime that the navigation handler was attached.

## 5. Payload caps, backpressure & Native-to-Web encoding

1. **UTF-8 byte measurement with O(1) length-band bounds:** Payload size limits (`maxPayloadBytes`, default `262144` = 256 KiB) are measured in exact UTF-8 bytes of the serialized JSON envelope using a pure-JS UTF-8 byte-length function (never `string.length` alone and never `TextEncoder`). Before running O(n) `utf8ByteLength(raw)`, apply O(1) UTF-16 bounds:
   - If `raw.length > maxPayloadBytes`: provably exceeds `maxPayloadBytes` in O(1) — skip `utf8ByteLength(raw)` and run the 512-UTF-16-code-unit canonical prefix check directly (omitting `byteLength` on the diagnostic event).
   - If `raw.length * 3 <= maxPayloadBytes`: provably within `maxPayloadBytes` in O(1).
   - Run exact `utf8ByteLength(raw)` only when `maxPayloadBytes / 3 < raw.length <= maxPayloadBytes` (or when `onDiagnostic` is attached for within-limit frames).
2. **Dual-side enforcement with non-bridge filtering:**
   - **Sender side:** Reject (`request()`) or return `{ ok: false, error }` (`emit()`) with `BRIDGE_PAYLOAD_TOO_LARGE` *before* calling `postMessage` or `injectJavaScript`.
   - **Receiver side:** Apply the cap check before `JSON.parse`. If exceeded, inspect only `raw.slice(0, 512)` (the first 512 UTF-16 code units) for `"protocol":"zealakit-rn-bridge"` and `"channel":"<channel>"`: if matched, execute inbound receiver rejection (§1.5) with `BRIDGE_PAYLOAD_TOO_LARGE` and `bridge:payload-rejected`; otherwise ignore without invoking `onError` or sending a wire reply (emitting `bridge:ignored-message` when `onDiagnostic` is configured).
3. **Pending request cap:** `maxPendingRequests` (default `64`) bounds concurrent in-flight RPC calls. Exceeding it immediately rejects the new request with `BRIDGE_QUEUE_FULL`.
4. **Fail-fast pre-ready policy (Phase 1):** Calls to `request()` before handshake completion reject immediately with `BRIDGE_NOT_READY`; calls to `emit()` return `{ ok: false, error }` with `BRIDGE_NOT_READY` and emit `bridge:send-failed` (never throwing synchronously).
5. **Native-to-Web `injectJavaScript` safety:**
   - Outbound envelopes are double-JSON-encoded (`JSON.stringify(serializedJson)`), with `\u2028` and `\u2029` escaped as `\\u2028` / `\\u2029` and `</` escaped as `<\/`. Double-JSON encoding can expand escaped quotes and backslashes (`2x–4x` for heavily escaped strings, exceeding 512 KiB for a 256 KiB payload); callers should keep RPC messages compact and pass opaque file URIs/tokens instead of binary blobs (§9.3) to stay below Android Binder IPC limits.
   - The injected call guards against early `probe()`/`resume()` calls before the WebView creates the channel receiver and always ends with `; true;` so iOS `WKWebView` never fails with `WKErrorJavaScriptResultTypeIsUnsupported`:
     `if (globalThis.__zealakitRnBridgeReceivers && typeof globalThis.__zealakitRnBridgeReceivers[<encodedChannel>] === "function") { globalThis.__zealakitRnBridgeReceivers[<encodedChannel>](<doubleEncodedPayload>); } true;`

## 6. Global bootstrap contract (`./webview-bootstrap`)

When `WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT` is injected via `injectedJavaScriptBeforeContentLoaded` (or embedded in inline `source={{ html }}`), it installs an idempotent global namespace on `globalThis`:

```ts
type GlobalRnBridgeBootstrap = {
  readonly version: string;
  readonly protocolVersion: 1;
  createClient<
    TInbound extends BridgeMethodMap = BridgeMethodMap,
    TOutbound extends BridgeMethodMap = BridgeMethodMap,
    TInboundEvents extends BridgeEventMap = Record<string, never>,
    TOutboundEvents extends BridgeEventMap = Record<string, never>,
  >(
    options?: WebViewClientOptions | undefined,
  ): WebViewClient<TInbound, TOutbound, TInboundEvents, TOutboundEvents>;
};
```

- Installed at `globalThis.__zealakitRnBridge` (if already present with matching `protocolVersion: 1`, re-injection is a no-op).
- Per-channel receivers are registered on `globalThis.__zealakitRnBridgeReceivers[channel]` on `createClient()` and deleted on `dispose()` only when `globalThis.__zealakitRnBridgeReceivers[channel] === ownReceiver` (preventing a stale client `dispose()` from removing a newer client's receiver on remount/HMR).

## 7. Closed error code taxonomy (`BridgeErrorCode`)

```ts
type BridgeErrorCode =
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
```

| Code | Side | Meaning |
| --- | --- | --- |
| `BRIDGE_TIMEOUT` | Both | Request exceeded configured `timeoutMs` (default `10000`) before receiving a matching `response`. |
| `BRIDGE_DISPOSED` | Both | Bridge was disposed or host component unmounted/suspended while request was pending. |
| `BRIDGE_RELOADED` | Both | Document reloaded, navigated away, errored, or renderer process terminated on host, or browser client received a mismatched-`sessionId` host `"probe"` while `"ready"`. |
| `BRIDGE_NOT_READY` | Both | `request()` or `emit()` invoked before handshake completed, after teardown, or when transport/ref is unavailable. |
| `BRIDGE_QUEUE_FULL` | Both | `maxPendingRequests` limit exceeded. |
| `BRIDGE_ORIGIN_REJECTED` | Host | Incoming `nativeEvent.url` failed the configured `https` or `localHtml` trust policy. |
| `BRIDGE_PAYLOAD_TOO_LARGE` | Both | Serialized UTF-8 byte length exceeded `maxPayloadBytes`. |
| `BRIDGE_MALFORMED_MESSAGE` | Both | Frame matched bridge discriminator/channel prefix but failed JSON parsing or envelope validation. |
| `BRIDGE_PROTOCOL_MISMATCH` | Both | Envelope `protocol === "zealakit-rn-bridge"` had `v !== 1`. |
| `BRIDGE_UNKNOWN_METHOD` | Both | Target side has no registered handler for `request.method`. |
| `BRIDGE_HANDLER_ERROR` | Both | Registered method handler threw or rejected. |
| `BRIDGE_SERIALIZATION_ERROR` | Both | Outbound payload could not be serialized to JSON (e.g., circular reference, `BigInt`). |

## 8. Payload-free diagnostics (`BridgeDiagnosticEvent`)

Callers may attach an opt-in `onDiagnostic(event: BridgeDiagnosticEvent)` observer. Diagnostic events **never** include raw message payloads, results, or credentials.

```ts
type BridgeResetReason = "reloaded" | "navigated" | "process-terminated" | "error";

type BridgeDiagnosticKind =
  | "bridge:ready"
  | "bridge:probe"
  | "bridge:send"
  | "bridge:send-failed"
  | "bridge:receive"
  | "bridge:timeout"
  | "bridge:origin-rejected"
  | "bridge:navigation-blocked"
  | "bridge:payload-rejected"
  | "bridge:parse-error"
  | "bridge:protocol-mismatch"
  | "bridge:session-mismatch"
  | "bridge:ignored-message"
  | "bridge:teardown";

type BridgeDiagnosticEvent = {
  readonly kind: BridgeDiagnosticKind;
  readonly channel: string;
  readonly sessionId: string | null; // null before host assigns a session via "ack" (e.g., early client diagnostics)
  readonly direction: "outbound" | "inbound" | "lifecycle";
  readonly correlationId?: string | undefined;
  readonly method?: string | undefined;
  readonly byteLength?: number | undefined;
  readonly durationMs?: number | undefined;
  readonly errorCode?: BridgeErrorCode | undefined;
  readonly reason?: BridgeResetReason | undefined; // populated on reset/lifecycle "bridge:teardown" events
};
```

## 9. Trust model & explicit limits

1. The bridge authenticates the top-level document origin/session boundary; it **cannot** defend against XSS inside a trusted first-party origin. Content Security Policy (CSP) and HTML sanitization remain the hosted web application's responsibility.
2. `react-native-webview` reports the top-level frame's `nativeEvent.url` on `onMessage`. First-party pages must not embed untrusted scripts or frames that can invoke `window.ReactNativeWebView.postMessage`.
3. Binary and media blobs (images, audio, video, PDFs) must **not** traverse the JSON RPC bridge. Pass opaque file URIs or upload tokens instead.

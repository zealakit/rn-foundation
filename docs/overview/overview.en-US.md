# @zealakit/rn-foundation

[English](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.en-US.md) | [Tiếng Việt](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.vi-VN.md) | [中文](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.zh-CN.md) | [Русский](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.ru-RU.md) | [Español](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.es-ES.md) | [日本語](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.ja-JP.md) | [ລາວ](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.lo-LA.md) | [Français](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.fr-FR.md) | [Deutsch](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.de-DE.md)

![Zealakit RN Foundation cover](https://github.com/zealakit/rn-foundation/blob/main/assets/images/rn-foundation-cover.jpg?raw=true)

Zero-UI, styling-agnostic TypeScript runtime foundation for Expo (Managed/CNG) and React Native (`>= 0.79.0`) applications, plus a zero-dependency browser WebView client.

Status: **`1.0.0-beta.1` — beta pre-release; APIs may change until `1.0.0`.** The technical specifications and architecture decisions live in [Specs](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/).

> **Note**
> `@zealakit/rn-foundation` is the mobile/iPad counterpart to `@zealakit/ui-engine`. It is not a component library: it ships no UI components, no styling framework (NativeWind/Tailwind), and no native modules or Rust FFI bindings.

## Documentation & Specs

Start with the [Integration Guide](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.en-US.md) and the [Agent Skill](https://github.com/zealakit/rn-foundation/blob/main/skills/rn-foundation.md). The wire protocol contract for the WebView bridge is specified in [Protocol v1](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/protocol-v1/protocol-v1.en-US.md), and module contracts live in [Foundation Spec](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/rn-foundation-spec/rn-foundation-spec.en-US.md).

## Install

```bash
pnpm add @zealakit/rn-foundation
```

All three peer dependencies (`react`, `react-native`, `react-native-webview`) are marked `optional: true` in `peerDependenciesMeta`:

- Base Expo apps without `react-native-webview` install and bundle without peer warnings.
- Pure-web apps (such as a scoped rich-text editor canvas) can import `@zealakit/rn-foundation/webview-client` and `@zealakit/rn-foundation` without installing React or React Native.

## Subpath Exports

Subpaths are strictly isolated (zero cross-imports between subpaths, and root `.` never pulls in `react-native` or the WebView bootstrap script):

| Subpath | Purpose | Required Peers |
| --- | --- | --- |
| `@zealakit/rn-foundation` | `VERSION`, `RnFoundationError`, `isRnFoundationError`, shared base & bridge protocol types | None |
| `@zealakit/rn-foundation/webview` | Structural RN WebView host bridge (`createWebViewBridge`, `useWebViewBridge`) | `react` |
| `@zealakit/rn-foundation/webview-bootstrap` | Pre-compiled ES2019 IIFE script (`WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT`) ending in `; true;` | None |
| `@zealakit/rn-foundation/webview-client` | Zero-dependency browser WebView client (`createWebViewClient`) | None |
| `@zealakit/rn-foundation/overlay` | Explicit factory + `<OverlayProvider>` LIFO JS overlay stack & dynamic `BackHandler` | `react`, `react-native` |
| `@zealakit/rn-foundation/keyboard` | Normalized software keyboard state (`useKeyboard`) | `react`, `react-native` |
| `@zealakit/rn-foundation/measure` | Fabric-first `measureInWindow`, `measureRelativeTo`, sync helpers, `useMeasure` | `react` |
| `@zealakit/rn-foundation/viewport` | Window width-class & aspect classifier (`classifyViewport`, `useViewportClass`) | `react`, `react-native` |
| `@zealakit/rn-foundation/announcer` | Coalesced background-aware announcer (`createAnnouncer`, `useAnnouncer`, `useScreenReaderEnabled`) | `react`, `react-native` |
| `@zealakit/rn-foundation/app-state` | Transition-aware `AppState` hooks (`useAppState`, `useAppStateTransition`) | `react`, `react-native` |

## Architecture & Trust Model

- **Explicit State Ownership:** Every stateful runtime (`createOverlayStack`, `createWebViewBridge`, `createAnnouncer`) is created explicitly or owned by a React Provider/hook — zero module-level mutable singletons, preventing Fast Refresh and dual ESM/CJS split-brain bugs.
- **Cross-Boundary Error Identity:** `RnFoundationError` uses a `Symbol.for("@zealakit/rn-foundation/error-brand")` brand and custom `Symbol.hasInstance`, so `err instanceof RnFoundationError` and `isRnFoundationError(err)` work across ESM and CJS boundaries.
- **WebView Trust Policy:** Host bridges require an explicit `trust` policy:
  - `mode: "https"` with exact origin allowlists (`scheme://host[:port]`, no paths or wildcards; `http://` rejected unless `allowHttpInDev: true` and `isDev()` is `true`, failing closed to `false` in production).
  - `mode: "localHtml"` with either `baseUrl` or `lockNavigation: true` (never both).
- **Wire Protocol v1 Safeguards:** Canonical prefix filtering (`protocol` + `channel`) and UTF-8 byte-length caps run before `JSON.parse`; all RPC frames are fenced by monotonic `sessionId` epochs; `request()` and `emit()` fail fast when not ready or disposed; `onDiagnostic` is strictly payload-free.

## API Overview

### WebView Bridge (`./webview`, `./webview-bootstrap`, `./webview-client`)

```tsx
import { useRef } from "react";
import { WebView } from "react-native-webview";
import { useWebViewBridge } from "@zealakit/rn-foundation/webview";
import { WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT } from "@zealakit/rn-foundation/webview-bootstrap";

const webViewRef = useRef<WebView>(null);
const bridge = useWebViewBridge({
  channel: "editor",
  trust: { mode: "localHtml", lockNavigation: true },
  webViewRef,
});
```

Spread `{...bridge.webViewProps}` (or `{...bridge.composeWebViewProps(extra)}`) onto `<WebView>` and pass `injectedJavaScriptBeforeContentLoaded={WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT}`.

### Overlay Stack (`./overlay`)

Coordinates JS-rendered overlays (custom sheets, drawers, popovers, context menus) in a single LIFO stack. `BackHandler` attaches only when `active && interceptingCount > 0` and re-prioritizes on `n -> n + 1` pushes so overlays stay above React Navigation v7 listeners.

```tsx
import { OverlayProvider, useOverlayLayer } from "@zealakit/rn-foundation/overlay";

function Sheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { isTopmost, depth } = useOverlayLayer({
    active: open,
    label: "sheet",
    modal: true,
    backPolicy: "dismiss",
    onRequestDismiss: onClose,
  });
  return null;
}
```

### Keyboard (`./keyboard`), Measure (`./measure`), Viewport (`./viewport`), Announcer (`./announcer`), AppState (`./app-state`)

- **`useKeyboard({ enabled })`:** Tracks `visible`, `phase` (`hidden | showing | shown | hiding`), `height`, `coordinates`, `duration`, and `easing`, reconciling on `AppState` active and `Dimensions` changes.
- **`useMeasure<View>()`:** Prefers Fabric synchronous `getBoundingClientRect()` with callback fallback (`measureInWindow`), `250ms` default timeout resolving `null`, and automatic unmount/supersession cancellation.
- **`useViewportClass({ breakpoints })`:** Classifies window dimensions into `compact | medium | expanded` (`600` / `840` defaults) and `portrait | landscape | square` using pre-frozen snapshots for zero-allocation resize ticks.
- **`useAnnouncer()` & `useScreenReaderEnabled()`:** Coalesces delayed announcements latest-wins, cancels on background/unmount, and guards `AccessibilityInfo.isScreenReaderEnabled()` against rejections and event races.
- **`useAppState()` & `useAppStateTransition(options)`:** Distinguishes genuine `background -> inactive -> active` / `background -> active` wakes from transient iOS `active -> inactive -> active` flicker with zero extra renders.

## Platform Boundaries (Non-Goals)

- Does **not** override React Native `<Modal>`'s native Android back interception or Android 14+ predictive back animations.
- Does **not** provide 60fps Android frame-by-frame keyboard animation or iPadOS floating/split keyboard occlusion geometry.
- Does **not** continuously track scrolling elements inside `ScrollView`/`FlatList`.
- Does **not** bundle domain editors or viewers (`datagrid`, `quill`, `media`, `pdf`).

## License

MIT

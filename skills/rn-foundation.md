---
name: rn-foundation
description: >-
  Use when installing, integrating, or building Expo (Managed/CNG) and React Native (>= 0.79.0)
  runtime plumbing on top of @zealakit/rn-foundation: typed WebView RPC/event bridges, ES2019
  WebView bootstrap injection, LIFO JS overlay back-stack coordination, keyboard state, Fabric-first
  layout measurement, iPad/mobile viewport classes, coalesced screen-reader announcements, and
  AppState foreground/background transitions.
---

# `@zealakit/rn-foundation`

Zero-UI, zero-dependency TypeScript runtime foundation for Expo (Managed/CNG) and React Native (`>= 0.79.0`) apps, plus a zero-dependency browser client for scoped WebView canvases.

- It ships no UI components, no CSS/NativeWind/Tailwind dependency, and no native modules or Rust FFI.
- All three peer dependencies (`react`, `react-native`, `react-native-webview`) are marked `optional: true` in `peerDependenciesMeta`, so base Expo apps without `react-native-webview` and pure-web bundles importing `./webview-client` install cleanly.
- State ownership is explicit (`createOverlayStack()` + `<OverlayProvider>`, `createWebViewBridge()` / `useWebViewBridge()`, `createAnnouncer()` / `useAnnouncer()`) — no hidden mutable module singletons.

## Install

```bash
pnpm add @zealakit/rn-foundation
# or: npm install @zealakit/rn-foundation
```

## Public Entrypoints

Import only the subpaths you need; subpaths never cross-import each other:

| Subpath | Required Peers | Primary Exports |
| --- | --- | --- |
| `@zealakit/rn-foundation` | None | `VERSION`, `RnFoundationError`, `isRnFoundationError`, shared base & bridge protocol types |
| `@zealakit/rn-foundation/webview` | `react` | `createWebViewBridge`, `useWebViewBridge` |
| `@zealakit/rn-foundation/webview-bootstrap` | None | `WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT` |
| `@zealakit/rn-foundation/webview-client` | None | `createWebViewClient` |
| `@zealakit/rn-foundation/overlay` | `react`, `react-native` | `createOverlayStack`, `OverlayProvider`, `useOverlayStack`, `useOverlaySnapshot`, `useOverlayLayer`, `getBackgroundA11yProps` |
| `@zealakit/rn-foundation/keyboard` | `react`, `react-native` | `useKeyboard` |
| `@zealakit/rn-foundation/measure` | `react` | `measureInWindow`, `measureRelativeTo`, `measureInWindowSync`, `measureRelativeToSync`, `useMeasure` |
| `@zealakit/rn-foundation/viewport` | `react`, `react-native` | `DEFAULT_VIEWPORT_BREAKPOINTS`, `classifyViewport`, `useViewportClass` |
| `@zealakit/rn-foundation/announcer` | `react`, `react-native` | `createAnnouncer`, `useAnnouncer`, `useScreenReaderEnabled` |
| `@zealakit/rn-foundation/app-state` | `react`, `react-native` | `useAppState`, `useAppStateTransition` |

## Core Usage Patterns

### 1. Typed WebView Bridge (`./webview` + `./webview-bootstrap` + `./webview-client`)

Always spread `bridge.webViewProps` (or `bridge.composeWebViewProps(...)`) onto `<WebView>` and configure an explicit `trust` policy (`mode: "https"` with exact origins, or `mode: "localHtml"` with `baseUrl` or `lockNavigation: true`):

```tsx
import { useEffect, useRef } from "react";
import { WebView } from "react-native-webview";
import { useWebViewBridge } from "@zealakit/rn-foundation/webview";
import { WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT } from "@zealakit/rn-foundation/webview-bootstrap";

type WebToHost = {
  getAuthToken: { params: { scope: string }; result: { token: string } };
};
type HostToWeb = {
  setDocument: { params: { html: string }; result: { wordCount: number } };
};

export function EditorWebView() {
  const webViewRef = useRef<WebView>(null);
  const bridge = useWebViewBridge<WebToHost, HostToWeb>({
    channel: "editor",
    trust: { mode: "localHtml", lockNavigation: true },
    webViewRef,
  });

  useEffect(() => {
    return bridge.handle("getAuthToken", async ({ scope }) => ({
      token: `scoped:${scope}`,
    }));
  }, [bridge]);

  return (
    <WebView
      ref={webViewRef}
      source={{ html: "<!doctype html><html><body><div id='app'></div></body></html>" }}
      injectedJavaScriptBeforeContentLoaded={WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT}
      {...bridge.webViewProps}
    />
  );
}
```

Inside bundled HTML (using the bootstrap global):

```js
const client = globalThis.__zealakitRnBridge.createClient({ channel: "editor" });
client.handle("setDocument", ({ html }) => ({ wordCount: html.split(/\s+/).length }));
```

Inside a first-party web bundle (Vite/esbuild/Webpack):

```ts
import { createWebViewClient } from "@zealakit/rn-foundation/webview-client";

const client = createWebViewClient<HostToWeb, WebToHost>({ channel: "editor" });
client.handle("setDocument", ({ html }) => ({ wordCount: html.split(/\s+/).length }));
```

### 2. LIFO JS Overlay Stack (`./overlay`)

Wrap your screen or root navigator in `<OverlayProvider>`. Register custom JS sheets, drawers, popovers, and context menus with `useOverlayLayer(...)`. When a screen is blurred in React Navigation v7, pass `active={isFocused}` to `<OverlayProvider>` so hidden screens do not intercept hardware back presses:

```tsx
import { View } from "react-native";
import {
  OverlayProvider,
  getBackgroundA11yProps,
  useOverlayLayer,
  useOverlaySnapshot,
} from "@zealakit/rn-foundation/overlay";

function ScreenContent({ isSheetOpen, onCloseSheet }: { isSheetOpen: boolean; onCloseSheet: () => void }) {
  const { hasModalOverlay } = useOverlaySnapshot();
  const { isTopmost, depth } = useOverlayLayer({
    active: isSheetOpen,
    label: "filter-sheet",
    modal: true,
    backPolicy: "dismiss",
    onRequestDismiss: onCloseSheet,
  });

  return (
    <View {...getBackgroundA11yProps(hasModalOverlay)}>
      {/* background content */}
    </View>
  );
}
```

### 3. Layout Measurement (`./measure`)

Use `useMeasure<View>()` for on-demand popover/menu anchoring. Always set `collapsable={false}` on measured Android `<View>` nodes:

```tsx
import { Pressable, View } from "react-native";
import { useMeasure } from "@zealakit/rn-foundation/measure";

export function AnchorButton({ onAnchor }: { onAnchor: (rect: { x: number; y: number }) => void }) {
  const { ref, measure } = useMeasure<View>();

  return (
    <View ref={ref} collapsable={false}>
      <Pressable
        onPress={async () => {
          const rect = await measure();
          if (rect) onAnchor({ x: rect.x, y: rect.y + rect.height });
        }}
      />
    </View>
  );
}
```

### 4. Responsive iPad Viewports (`./viewport`), Keyboard (`./keyboard`), Announcer (`./announcer`), & AppState (`./app-state`)

- `useViewportClass()`: returns `{ widthClass: "compact" | "medium" | "expanded", aspect: "portrait" | "landscape" | "square", isCompact, isMedium, isExpanded }` (defaults: `medium: 600`, `expanded: 840`) without re-rendering on pixel drags within the same class.
- `useKeyboard({ enabled })`: returns `{ visible, phase, height, coordinates, duration, easing }`. Set `enabled: false` on inactive screens to detach all listeners.
- `useAnnouncer()` & `useScreenReaderEnabled()`: coalesces delayed announcements latest-wins and drops announcements when `AppState.currentState !== "active"`.
- `useAppState()` & `useAppStateTransition({ onForeground, onBackground, onTransition })`: suppresses iOS `active -> inactive -> active` Control Center flicker and fires `onForeground` on real `background -> inactive -> active` or `background -> active` wakes without causing extra renders.

## Hard Rules & Non-Goals

- **Never use `<OverlayProvider>` to override RN `<Modal>`** — React Native's native `<Modal>` intercepts Android back presses at the native window level. Use `./overlay` for JS-rendered overlays only.
- **Never pass cleartext `http://` in `allowedOrigins`** unless `allowHttpInDev: true` is explicitly set (and `isDev()` fails closed to `false` in production).
- **Never assume `useKeyboard()` provides 60fps Android frame-by-frame animation** or iPadOS floating/split keyboard occlusion math; use native libraries (e.g. `react-native-keyboard-controller`) when frame-synced animation is required.
- **Always use `isRnFoundationError(err)`** (or `err instanceof RnFoundationError`) to inspect error codes across ESM/CJS boundaries.

## Composition Boundaries: WebView vs. Native Components

- **Use `./webview` (+ `./webview-bootstrap` / `./webview-client`)** when a screen needs full web CSS layout parity, custom web editor plugins, or isolated HTML/JS embeds.
- **Use native input, editor, or calendar components** when instant keyboard responsiveness, native text selection, or native list virtualization matters; compose them with `./viewport` (iPad master-detail layouts), `./overlay` (JS-rendered sheets/popovers on the LIFO Android back-stack), `./keyboard` (toolbar positioning), `./measure` (on-demand popover anchoring on static/non-scrolling triggers), `./announcer` (`delayMs` coalescing), and `./app-state` (`onForeground` refresh).


# @zealakit/rn-foundation Integration Guide

[English](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.en-US.md) | [Tiếng Việt](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.vi-VN.md) | [中文](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.zh-CN.md) | [Русский](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.ru-RU.md) | [Español](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.es-ES.md) | [日本語](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.ja-JP.md) | [ລາວ](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.lo-LA.md) | [Français](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.fr-FR.md) | [Deutsch](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.de-DE.md)

This guide explains how to install, configure, and compose Expo (Managed/CNG) and React Native (`>= 0.79.0`) apps with `@zealakit/rn-foundation` (`1.0.0-beta.1`).

## 1. Installation & Peer Requirements

```bash
pnpm add @zealakit/rn-foundation
```

- **Minimum runtime:** React Native `>= 0.79.0` (Expo SDK 53+ with Metro `package.json` `exports` enabled by default) and React `18.2+` or `19+`.
- **Optional peers:** `react`, `react-native`, and `react-native-webview` are all optional in `peerDependenciesMeta`. Install `react-native-webview` only in apps that render `<WebView>`.
- **Pure-web canvas bundles:** Web apps loaded inside a WebView only need `@zealakit/rn-foundation/webview-client` (zero React / React Native imports).

## 2. Subpath Reference

| Subpath | Required Peers | Key Exports |
| --- | --- | --- |
| `@zealakit/rn-foundation` | None | `VERSION`, `RnFoundationError`, `isRnFoundationError`, shared & bridge types |
| `@zealakit/rn-foundation/webview` | `react` | `createWebViewBridge`, `useWebViewBridge` |
| `@zealakit/rn-foundation/webview-bootstrap` | None | `WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT` |
| `@zealakit/rn-foundation/webview-client` | None | `createWebViewClient` |
| `@zealakit/rn-foundation/overlay` | `react`, `react-native` | `createOverlayStack`, `OverlayProvider`, `useOverlayStack`, `useOverlaySnapshot`, `useOverlayLayer`, `getBackgroundA11yProps` |
| `@zealakit/rn-foundation/keyboard` | `react`, `react-native` | `useKeyboard` |
| `@zealakit/rn-foundation/measure` | `react` | `measureInWindow`, `measureRelativeTo`, `measureInWindowSync`, `measureRelativeToSync`, `useMeasure` |
| `@zealakit/rn-foundation/viewport` | `react`, `react-native` | `DEFAULT_VIEWPORT_BREAKPOINTS`, `classifyViewport`, `useViewportClass` |
| `@zealakit/rn-foundation/announcer` | `react`, `react-native` | `createAnnouncer`, `useAnnouncer`, `useScreenReaderEnabled` |
| `@zealakit/rn-foundation/app-state` | `react`, `react-native` | `useAppState`, `useAppStateTransition` |

## 3. Core Recipes

### WebView Host + Bundled HTML Canvas

Use `trust: { mode: "localHtml", lockNavigation: true }` for bundled local HTML canvases, or `trust: { mode: "https", allowedOrigins: ["https://editor.example.com"] }` for trusted first-party origins:

```tsx
import { useEffect, useRef } from "react";
import { WebView } from "react-native-webview";
import { useWebViewBridge } from "@zealakit/rn-foundation/webview";
import { WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT } from "@zealakit/rn-foundation/webview-bootstrap";

type WebToHost = {
  saveDraft: { params: { html: string }; result: { savedAt: number } };
};
type HostToWeb = {
  loadDraft: { params: { html: string }; result: { ok: boolean } };
};

export function DocumentCanvas() {
  const webViewRef = useRef<WebView>(null);
  const bridge = useWebViewBridge<WebToHost, HostToWeb>({
    channel: "doc-editor",
    trust: { mode: "localHtml", lockNavigation: true },
    webViewRef,
    onDiagnostic: (ev) => {
      // Payload-free telemetry (kind, channel, sessionId, method, durationMs, errorCode)
      if (ev.kind === "bridge:origin-rejected") {
        console.warn("Blocked message from untrusted origin", ev);
      }
    },
  });

  useEffect(() => {
    return bridge.handle("saveDraft", async ({ html }) => {
      return { savedAt: Date.now() };
    });
  }, [bridge]);

  const props = bridge.composeWebViewProps({
    onLoadEnd: () => {
      // Runs after bridge.webViewProps.onLoadEnd()
    },
  });

  return (
    <WebView
      ref={webViewRef}
      source={{ html: "<!doctype html><html><body><div id='editor'></div></body></html>" }}
      injectedJavaScriptBeforeContentLoaded={WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT}
      {...props}
    />
  );
}
```

### Overlay Stack with React Navigation v7

Pass `active={isFocused}` from React Navigation's `useIsFocused()` to `<OverlayProvider>` so stacked screens in the background never intercept Android hardware back presses:

```tsx
import { useIsFocused } from "@react-navigation/native";
import { View } from "react-native";
import {
  OverlayProvider,
  getBackgroundA11yProps,
  useOverlayLayer,
  useOverlaySnapshot,
} from "@zealakit/rn-foundation/overlay";

export function DetailsScreen() {
  const isFocused = useIsFocused();
  return (
    <OverlayProvider active={isFocused}>
      <DetailsBody />
    </OverlayProvider>
  );
}

function DetailsBody() {
  const { hasModalOverlay } = useOverlaySnapshot();
  return <View {...getBackgroundA11yProps(hasModalOverlay)}>{/* screen content */}</View>;
}
```

### On-Demand Popover Anchoring (`./measure`)

Always add `collapsable={false}` on Android views that you measure so React Native does not flatten them out of the native view hierarchy:

```tsx
import { Pressable, View } from "react-native";
import { useMeasure } from "@zealakit/rn-foundation/measure";

export function ActionTrigger({
  containerRef,
  onOpenMenu,
}: {
  containerRef: React.RefObject<View | null>;
  onOpenMenu: (pos: { x: number; y: number }) => void;
}) {
  const { ref, measureRelativeTo } = useMeasure<View>();

  return (
    <View ref={ref} collapsable={false}>
      <Pressable
        onPress={async () => {
          const rect = await measureRelativeTo(containerRef);
          if (rect) {
            onOpenMenu({ x: rect.x, y: rect.y + rect.height });
          }
        }}
      />
    </View>
  );
}
```

### iPad Split View Master-Detail Layout (`./viewport`)

```tsx
import { useViewportClass } from "@zealakit/rn-foundation/viewport";

export function WorkspaceLayout() {
  const { isExpanded, widthClass, aspect } = useViewportClass();
  // isExpanded === true when window width >= 840 (landscape iPad or full-width iPad)
  return isExpanded ? <TwoPaneView /> : <SinglePaneView />;
}
```

### Keyboard, Announcer, & AppState Transitions

```tsx
import { useKeyboard } from "@zealakit/rn-foundation/keyboard";
import { useAnnouncer, useScreenReaderEnabled } from "@zealakit/rn-foundation/announcer";
import { useAppStateTransition } from "@zealakit/rn-foundation/app-state";

export function FormScreen({ isFocused }: { isFocused: boolean }) {
  const keyboard = useKeyboard({ enabled: isFocused });
  const { announce } = useAnnouncer();
  const screenReaderOn = useScreenReaderEnabled();

  useAppStateTransition({
    onForeground: () => {
      // Fires only on genuine background -> (inactive ->) active wake
      announce("Session refreshed", { delayMs: 150 });
    },
  });

  return null;
}
```

## 4. Troubleshooting & Gotchas

- **Bridge calls reject with `BRIDGE_NOT_READY`:** `request()` and `emit()` fail fast before the WebView completes its `"ready"` ↔ `"ack"` handshake (and after `reset()` or reload). Wait for the WebView to load or trigger actions from user interaction / ready handlers.
- **Bridge calls reject with `BRIDGE_DISPOSED`:** Occurs when calling a disposed bridge or a hook-owned bridge while unmounted/suspended.
- **`http://` origin rejected in development:** Set `allowHttpInDev: true` in `trust` (it still fails closed to `false` in production builds where `__DEV__ === false` or `NODE_ENV === "production"`).
- **Android `<Modal>` back button bypasses `./overlay`:** React Native `<Modal>` owns a separate native Android dialog window. Use JS-rendered overlay containers inside `<OverlayProvider>` for LIFO coordination.
- **Android `measureInWindow` returns `null`:** Ensure the measured `<View>` has `collapsable={false}` and is still mounted when measurement completes.

## 5. Composition Boundaries: WebView vs. Native Components

`@zealakit/rn-foundation` stays vendor-neutral and does not prescribe or bundle third-party UI, editor, or calendar libraries. Choose the integration boundary based on the screen's runtime needs:

- **When to pair `./webview` (`+ ./webview-bootstrap` / `./webview-client`):** Use a scoped WebView canvas when exact web CSS parity, rich web editor plugins, or isolated HTML/JS embeds are required.
- **When to pair native editor, input, or calendar components:** Use native UI components when zero WebView cold-start, native text selection, or native list virtualization matters, and compose them with `@zealakit/rn-foundation` primitives:
  - `./viewport` (`useViewportClass()`) for iPad Split View / Slide Over master-detail layouts.
  - `./overlay` (`useOverlayLayer`) for **JS-rendered** sheets, drawers, and popovers on the LIFO Android back-stack.
  - `./keyboard` (`useKeyboard({ enabled })`) for software-keyboard toolbar adaptation.
  - `./measure` (`useMeasure<View>()` with `collapsable={false}`) for one-shot popover anchoring on static or non-scrolling triggers.
  - `./announcer` (`useAnnouncer()`) for `delayMs`-coalesced screen-reader updates, and `./app-state` (`useAppStateTransition({ onForeground })`) for foreground state refreshes.


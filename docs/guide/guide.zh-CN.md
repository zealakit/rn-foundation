# @zealakit/rn-foundation 集成指南

[English](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.en-US.md) | [Tiếng Việt](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.vi-VN.md) | [中文](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.zh-CN.md) | [Русский](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.ru-RU.md) | [Español](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.es-ES.md) | [日本語](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.ja-JP.md) | [ລາວ](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.lo-LA.md) | [Français](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.fr-FR.md) | [Deutsch](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.de-DE.md)

本指南介绍如何在 Expo（Managed/CNG）与 React Native（`>= 0.79.0`）应用中安装、配置并组合使用 `@zealakit/rn-foundation`（`1.0.0-beta.1`）。

## 1. 安装与 Peer 依赖要求

```bash
pnpm add @zealakit/rn-foundation
```

- **最低运行时要求：** React Native `>= 0.79.0`（Expo SDK 53+ 默认启用 Metro 的 `package.json` `exports` 解析）以及 React `18.2+` 或 `19+`。
- **可选 Peer 依赖：** `react`、`react-native` 与 `react-native-webview` 在 `peerDependenciesMeta` 中均为可选。仅在需要渲染 `<WebView>` 的应用中安装 `react-native-webview`。
- **纯 Web 画布打包产物：** 加载在 WebView 中的 Web 应用仅需引入 `@zealakit/rn-foundation/webview-client`（不导入 React 或 React Native）。

## 2. 子路径参考

| 子路径 | 必需 Peer | 核心导出 |
| --- | --- | --- |
| `@zealakit/rn-foundation` | 无 | `VERSION`、`RnFoundationError`、`isRnFoundationError`、共享类型与桥接类型 |
| `@zealakit/rn-foundation/webview` | `react` | `createWebViewBridge`、`useWebViewBridge` |
| `@zealakit/rn-foundation/webview-bootstrap` | 无 | `WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT` |
| `@zealakit/rn-foundation/webview-client` | 无 | `createWebViewClient` |
| `@zealakit/rn-foundation/overlay` | `react`、`react-native` | `createOverlayStack`、`OverlayProvider`、`useOverlayStack`、`useOverlaySnapshot`、`useOverlayLayer`、`getBackgroundA11yProps` |
| `@zealakit/rn-foundation/keyboard` | `react`、`react-native` | `useKeyboard` |
| `@zealakit/rn-foundation/measure` | `react` | `measureInWindow`、`measureRelativeTo`、`measureInWindowSync`、`measureRelativeToSync`、`useMeasure` |
| `@zealakit/rn-foundation/viewport` | `react`、`react-native` | `DEFAULT_VIEWPORT_BREAKPOINTS`、`classifyViewport`、`useViewportClass` |
| `@zealakit/rn-foundation/announcer` | `react`、`react-native` | `createAnnouncer`、`useAnnouncer`、`useScreenReaderEnabled` |
| `@zealakit/rn-foundation/app-state` | `react`、`react-native` | `useAppState`、`useAppStateTransition` |

## 3. 核心实践方案

### WebView 宿主端 + 内嵌本地 HTML 画布

对于内嵌本地 HTML 画布，使用 `trust: { mode: "localHtml", lockNavigation: true }`；对于受信任的第一方源，使用 `trust: { mode: "https", allowedOrigins: ["https://editor.example.com"] }`：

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

### 结合 React Navigation v7 使用浮层栈

将 React Navigation 的 `useIsFocused()` 返回值作为 `active={isFocused}` 传入 `<OverlayProvider>`，确保位于后台栈中的页面不会拦截 Android 实体返回键：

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

### 按需弹出气泡定位（`./measure`）

在 Android 上务必为待测量的视图添加 `collapsable={false}`，防止 React Native 将其从原生视图层级中拍平移除：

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

### iPad 分屏主从布局（`./viewport`）

```tsx
import { useViewportClass } from "@zealakit/rn-foundation/viewport";

export function WorkspaceLayout() {
  const { isExpanded, widthClass, aspect } = useViewportClass();
  // isExpanded === true when window width >= 840 (landscape iPad or full-width iPad)
  return isExpanded ? <TwoPaneView /> : <SinglePaneView />;
}
```

### Keyboard、Announcer 与 AppState 状态转换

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

## 4. 故障排查与注意事项

- **桥接调用以 `BRIDGE_NOT_READY` 被拒绝：** 在 WebView 完成 `"ready"` ↔ `"ack"` 握手之前（以及调用 `reset()` 或重新加载后），`request()` 和 `emit()` 会快速失败。请等待 WebView 加载完成，或在用户交互 / 就绪回调中触发操作。
- **桥接调用以 `BRIDGE_DISPOSED` 被拒绝：** 调用已销毁（disposed）的桥接实例，或在组件卸载/挂起状态下调用由 Hook 持有的桥接时会触发此错误。
- **开发环境下 `http://` 源被拒绝：** 在 `trust` 中设置 `allowHttpInDev: true`（在 `__DEV__ === false` 或 `NODE_ENV === "production"` 的生产构建中，该项仍会默认失效关闭为 `false`）。
- **Android `<Modal>` 返回键绕过 `./overlay`：** React Native `<Modal>` 拥有独立的 Android 原生对话框窗口。如需 LIFO 统一协调，请在 `<OverlayProvider>` 内使用 JS 渲染的浮层容器。
- **Android 上 `measureInWindow` 返回 `null`：** 请确认被测量的 `<View>` 已设置 `collapsable={false}`，且在测量完成时仍处于挂载状态。

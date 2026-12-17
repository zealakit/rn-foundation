# @zealakit/rn-foundation

[English](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.en-US.md) | [Tiếng Việt](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.vi-VN.md) | [中文](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.zh-CN.md) | [Русский](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.ru-RU.md) | [Español](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.es-ES.md) | [日本語](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.ja-JP.md) | [ລາວ](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.lo-LA.md) | [Français](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.fr-FR.md) | [Deutsch](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.de-DE.md)

![Zealakit RN Foundation cover](https://github.com/zealakit/rn-foundation/blob/main/assets/images/rn-foundation-cover.jpg?raw=true)

面向 Expo（Managed/CNG）与 React Native（`>= 0.79.0`）应用的零 UI、样式无关的 TypeScript 运行时基础库，并附带零依赖的浏览器端 WebView 客户端。

状态：**`1.0.0-beta.1` — beta 预发布版本；在 `1.0.0` 正式发布前 API 可能会发生变更。** 技术规范与架构决策见 [Specs](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/)。

> **说明**
> `@zealakit/rn-foundation` 是 `@zealakit/ui-engine` 在移动端/iPad 侧的对应包。它不是组件库：不包含任何 UI 组件、样式框架（如 NativeWind/Tailwind），也不包含原生模块或 Rust FFI 绑定。

## 文档与规范

请从[集成指南](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.zh-CN.md)和 [Agent Skill](https://github.com/zealakit/rn-foundation/blob/main/skills/rn-foundation.md) 开始。WebView 桥接的线协议（wire protocol）契约定义于 [Protocol v1](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/protocol-v1/protocol-v1.en-US.md)，各模块契约定义于 [Foundation Spec](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/rn-foundation-spec/rn-foundation-spec.en-US.md)。

## 安装

```bash
pnpm add @zealakit/rn-foundation
```

全部三个 peer dependency（`react`、`react-native`、`react-native-webview`）在 `peerDependenciesMeta` 中均标记为 `optional: true`：

- 未使用 `react-native-webview` 的基础 Expo 应用可以无 peer 警告地安装与打包。
- 纯 Web 应用（例如隔离运行的富文本编辑器画布）无需安装 React 或 React Native，即可直接导入 `@zealakit/rn-foundation/webview-client` 和 `@zealakit/rn-foundation`。

## 子路径导出（Subpath Exports）

各子路径严格隔离（子路径之间零交叉导入，根入口 `.` 绝不引入 `react-native` 或 WebView 引导脚本）：

| 子路径 | 用途 | 必需 Peer |
| --- | --- | --- |
| `@zealakit/rn-foundation` | `VERSION`、`RnFoundationError`、`isRnFoundationError`、共享基础类型与桥接协议类型 | 无 |
| `@zealakit/rn-foundation/webview` | 结构化 RN WebView 宿主端桥接（`createWebViewBridge`、`useWebViewBridge`） | `react` |
| `@zealakit/rn-foundation/webview-bootstrap` | 预编译的 ES2019 IIFE 脚本（`WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT`），以 `; true;` 结尾 | 无 |
| `@zealakit/rn-foundation/webview-client` | 零依赖浏览器端 WebView 客户端（`createWebViewClient`） | 无 |
| `@zealakit/rn-foundation/overlay` | 显式工厂 + `<OverlayProvider>` LIFO JS 浮层栈与动态 `BackHandler` | `react`、`react-native` |
| `@zealakit/rn-foundation/keyboard` | 规范化的软键盘状态（`useKeyboard`） | `react`、`react-native` |
| `@zealakit/rn-foundation/measure` | Fabric 优先的 `measureInWindow`、`measureRelativeTo`、同步辅助函数、`useMeasure` | `react` |
| `@zealakit/rn-foundation/viewport` | 窗口宽度分级与宽高比分类器（`classifyViewport`、`useViewportClass`） | `react`、`react-native` |
| `@zealakit/rn-foundation/announcer` | 支持合并且感知后台状态的无障碍播报器（`createAnnouncer`、`useAnnouncer`、`useScreenReaderEnabled`） | `react`、`react-native` |
| `@zealakit/rn-foundation/app-state` | 感知状态转换的 `AppState` Hook（`useAppState`、`useAppStateTransition`） | `react`、`react-native` |

## 架构与信任模型

- **显式状态归属：** 每个有状态运行时（`createOverlayStack`、`createWebViewBridge`、`createAnnouncer`）均由显式调用创建或归属于 React Provider/Hook——不存在模块级可变单例，彻底避免 Fast Refresh 以及 ESM/CJS 双份加载导致的状态分裂（split-brain）问题。
- **跨边界错误标识：** `RnFoundationError` 使用 `Symbol.for("@zealakit/rn-foundation/error-brand")` 标记与自定义 `Symbol.hasInstance`，确保 `err instanceof RnFoundationError` 和 `isRnFoundationError(err)` 跨越 ESM 与 CJS 边界依然有效。
- **WebView 信任策略：** 宿主端桥接强制要求显式配置 `trust` 策略：
  - `mode: "https"`：配置精确的源（origin）白名单（`scheme://host[:port]`，不允许路径或通配符；拒绝 `http://`，除非同时满足 `allowHttpInDev: true` 且 `isDev()` 为 `true`，在生产环境中默认失效关闭为 `false`）。
  - `mode: "localHtml"`：配置 `baseUrl` 或 `lockNavigation: true`（二者不可同时使用）。
- **Wire Protocol v1 安全防护：** 在 `JSON.parse` 之前执行规范前缀过滤（`protocol` + `channel`）和 UTF-8 字节长度上限校验；所有 RPC 帧均由单调递增的 `sessionId` 纪元隔离；在未就绪或已销毁时 `request()` 与 `emit()` 快速失败（fail fast）；`onDiagnostic` 严格不包含业务载荷（payload-free）。

## API 概览

### WebView 桥接（`./webview`、`./webview-bootstrap`、`./webview-client`）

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

将 `{...bridge.webViewProps}`（或 `{...bridge.composeWebViewProps(extra)}`）展开到 `<WebView>`，并传入 `injectedJavaScriptBeforeContentLoaded={WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT}`。

### 浮层栈（`./overlay`）

在单一 LIFO 栈中统一协调 JS 渲染的浮层（自定义底部弹窗、抽屉、弹出气泡、上下文菜单）。`BackHandler` 仅在 `active && interceptingCount > 0` 时挂载，并在每次 `n -> n + 1` 入栈时重新提升优先级，使浮层始终优先于 React Navigation v7 的返回监听器。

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

### Keyboard（`./keyboard`）、Measure（`./measure`）、Viewport（`./viewport`）、Announcer（`./announcer`）、AppState（`./app-state`）

- **`useKeyboard({ enabled })`：** 追踪 `visible`、`phase`（`hidden | showing | shown | hiding`）、`height`、`coordinates`、`duration` 与 `easing`，并在 `AppState` 变为 active 以及 `Dimensions` 变化时自动校准。
- **`useMeasure<View>()`：** 优先使用 Fabric 同步的 `getBoundingClientRect()`，降级时回退至回调形式的 `measureInWindow`，默认 `250ms` 超时返回 `null`，并在卸载或被新测量覆盖时自动取消。
- **`useViewportClass({ breakpoints })`：** 将窗口尺寸归类为 `compact | medium | expanded`（默认断点 `600` / `840`）和 `portrait | landscape | square`，使用预冻结快照实现窗口缩放时的零额外内存分配。
- **`useAnnouncer()` & `useScreenReaderEnabled()`：** 按最新优先（latest-wins）策略合并延迟播报，在切入后台或卸载时自动取消，并为 `AccessibilityInfo.isScreenReaderEnabled()` 防护 Promise 拒绝与事件竞态。
- **`useAppState()` & `useAppStateTransition(options)`：** 区分真正的 `background -> inactive -> active` / `background -> active` 唤醒与 iOS 上短暂的 `active -> inactive -> active` 抖动，且不产生多余渲染。

## 平台边界（非目标）

- **不**覆盖 React Native `<Modal>` 在 Android 原生侧的返回键拦截，也不接管 Android 14+ 的预测性返回手势动画。
- **不**提供 Android 端 60fps 逐帧键盘动画，也不提供 iPadOS 悬浮/分屏键盘的遮挡几何信息。
- **不**持续追踪 `ScrollView`/`FlatList` 内部滚动元素的位置变化。
- **不**内置领域编辑器或查看器（如 `datagrid`、`quill`、`media`、`pdf`）。

## 许可证

MIT

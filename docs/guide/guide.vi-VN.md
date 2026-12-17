# Hướng dẫn tích hợp @zealakit/rn-foundation

[English](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.en-US.md) | [Tiếng Việt](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.vi-VN.md) | [中文](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.zh-CN.md) | [Русский](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.ru-RU.md) | [Español](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.es-ES.md) | [日本語](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.ja-JP.md) | [ລາວ](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.lo-LA.md) | [Français](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.fr-FR.md) | [Deutsch](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.de-DE.md)

Hướng dẫn này trình bày cách cài đặt, cấu hình và kết hợp `@zealakit/rn-foundation` (`1.0.0-beta.1`) trong các ứng dụng Expo (Managed/CNG) và React Native (`>= 0.79.0`).

## 1. Cài đặt & Yêu cầu Peer Dependency

```bash
pnpm add @zealakit/rn-foundation
```

- **Runtime tối thiểu:** React Native `>= 0.79.0` (Expo SDK 53+ đã bật sẵn `package.json` `exports` của Metro theo mặc định) và React `18.2+` hoặc `19+`.
- **Peer dependency tùy chọn:** `react`, `react-native` và `react-native-webview` đều được khai báo tùy chọn trong `peerDependenciesMeta`. Chỉ cần cài `react-native-webview` ở những ứng dụng có render `<WebView>`.
- **Bundle canvas thuần web:** Các ứng dụng web được nạp bên trong WebView chỉ cần `@zealakit/rn-foundation/webview-client` (không import React hay React Native).

## 2. Tham chiếu Subpath

| Subpath | Peer bắt buộc | Các Export chính |
| --- | --- | --- |
| `@zealakit/rn-foundation` | Không có | `VERSION`, `RnFoundationError`, `isRnFoundationError`, các kiểu dùng chung & kiểu cầu nối |
| `@zealakit/rn-foundation/webview` | `react` | `createWebViewBridge`, `useWebViewBridge` |
| `@zealakit/rn-foundation/webview-bootstrap` | Không có | `WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT` |
| `@zealakit/rn-foundation/webview-client` | Không có | `createWebViewClient` |
| `@zealakit/rn-foundation/overlay` | `react`, `react-native` | `createOverlayStack`, `OverlayProvider`, `useOverlayStack`, `useOverlaySnapshot`, `useOverlayLayer`, `getBackgroundA11yProps` |
| `@zealakit/rn-foundation/keyboard` | `react`, `react-native` | `useKeyboard` |
| `@zealakit/rn-foundation/measure` | `react` | `measureInWindow`, `measureRelativeTo`, `measureInWindowSync`, `measureRelativeToSync`, `useMeasure` |
| `@zealakit/rn-foundation/viewport` | `react`, `react-native` | `DEFAULT_VIEWPORT_BREAKPOINTS`, `classifyViewport`, `useViewportClass` |
| `@zealakit/rn-foundation/announcer` | `react`, `react-native` | `createAnnouncer`, `useAnnouncer`, `useScreenReaderEnabled` |
| `@zealakit/rn-foundation/app-state` | `react`, `react-native` | `useAppState`, `useAppStateTransition` |

## 3. Các mẫu tích hợp cốt lõi

### WebView Host + Canvas HTML đóng gói cục bộ

Sử dụng `trust: { mode: "localHtml", lockNavigation: true }` cho các canvas HTML đóng gói cục bộ, hoặc `trust: { mode: "https", allowedOrigins: ["https://editor.example.com"] }` cho các origin chính chủ đáng tin cậy:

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

### Ngăn xếp Overlay với React Navigation v7

Truyền `active={isFocused}` từ `useIsFocused()` của React Navigation vào `<OverlayProvider>` để các màn hình nằm phía dưới trong stack không bao giờ chặn thao tác nhấn nút Back cứng trên Android:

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

### Neo vị trí Popover theo yêu cầu (`./measure`)

Luôn thêm `collapsable={false}` cho các view cần đo trên Android để React Native không làm phẳng (flatten) chúng khỏi cây view gốc:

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

### Bố cục Master-Detail dạng Split View trên iPad (`./viewport`)

```tsx
import { useViewportClass } from "@zealakit/rn-foundation/viewport";

export function WorkspaceLayout() {
  const { isExpanded, widthClass, aspect } = useViewportClass();
  // isExpanded === true when window width >= 840 (landscape iPad or full-width iPad)
  return isExpanded ? <TwoPaneView /> : <SinglePaneView />;
}
```

### Keyboard, Announcer & Chuyển đổi AppState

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

## 4. Xử lý sự cố & Lưu ý thường gặp

- **Lời gọi cầu nối bị reject với `BRIDGE_NOT_READY`:** `request()` và `emit()` báo lỗi ngay (fail fast) trước khi WebView hoàn tất bắt tay `"ready"` ↔ `"ack"` (và sau khi gọi `reset()` hoặc tải lại trang). Hãy chờ WebView tải xong hoặc kích hoạt hành động từ tương tác người dùng / handler khi đã sẵn sàng.
- **Lời gọi cầu nối bị reject với `BRIDGE_DISPOSED`:** Xảy ra khi gọi vào một cầu nối đã bị hủy (disposed) hoặc cầu nối thuộc sở hữu của hook khi component đã unmount hoặc bị tạm ngưng.
- **Origin `http://` bị từ chối trong môi trường phát triển:** Đặt `allowHttpInDev: true` trong `trust` (thiết lập này vẫn tự động đóng an toàn về `false` trong các bản build production khi `__DEV__ === false` hoặc `NODE_ENV === "production"`).
- **Nút Back trên Android của `<Modal>` bỏ qua `./overlay`:** `<Modal>` của React Native sở hữu một cửa sổ dialog native riêng biệt trên Android. Hãy sử dụng các container overlay render bằng JS bên trong `<OverlayProvider>` để điều phối theo thứ tự LIFO.
- **`measureInWindow` trên Android trả về `null`:** Đảm bảo `<View>` được đo có `collapsable={false}` và vẫn còn đang mount khi phép đo hoàn tất.

## 5. Ranh giới kết hợp: WebView vs. Thành phần Native

`@zealakit/rn-foundation` giữ lập trường trung lập với nhà cung cấp, không áp đặt hay đóng gói kèm các thư viện UI, trình soạn thảo hoặc lịch của bên thứ ba. Hãy chọn ranh giới tích hợp dựa trên nhu cầu runtime của màn hình:

- **Khi nào kết hợp `./webview` (`+ ./webview-bootstrap` / `./webview-client`):** Sử dụng canvas WebView có phạm vi giới hạn khi cần độ tương đồng CSS web chính xác, các plugin trình soạn thảo web phong phú hoặc nội dung nhúng HTML/JS cô lập.
- **Khi nào kết hợp các thành phần trình soạn thảo, nhập liệu hoặc lịch native:** Sử dụng thành phần UI native khi cần khởi động nguội không qua WebView, chọn văn bản native hoặc ảo hóa danh sách native, đồng thời kết hợp chúng với các primitive của `@zealakit/rn-foundation`:
  - `./viewport` (`useViewportClass()`) cho bố cục master-detail iPad Split View / Slide Over.
  - `./overlay` (`useOverlayLayer`) cho các sheet, drawer và popover **render bằng JS** trên ngăn xếp nút Back LIFO của Android.
  - `./keyboard` (`useKeyboard({ enabled })`) để thích ứng thanh công cụ với bàn phím ảo.
  - `./measure` (`useMeasure<View>()` với `collapsable={false}`) để neo popover một lần trên các trigger tĩnh hoặc không cuộn.
  - `./announcer` (`useAnnouncer()`) cho các cập nhật trình đọc màn hình gộp theo `delayMs`, và `./app-state` (`useAppStateTransition({ onForeground })`) để làm mới trạng thái khi ứng dụng trở lại foreground.

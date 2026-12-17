# @zealakit/rn-foundation

[English](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.en-US.md) | [Tiếng Việt](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.vi-VN.md) | [中文](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.zh-CN.md) | [Русский](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.ru-RU.md) | [Español](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.es-ES.md) | [日本語](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.ja-JP.md) | [ລາວ](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.lo-LA.md) | [Français](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.fr-FR.md) | [Deutsch](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.de-DE.md)

![Zealakit RN Foundation cover](https://github.com/zealakit/rn-foundation/blob/main/assets/images/rn-foundation-cover.jpg?raw=true)

Nền tảng runtime TypeScript không UI (zero-UI), không phụ thuộc vào thư viện styling dành cho các ứng dụng Expo (Managed/CNG) và React Native (`>= 0.79.0`), đi kèm WebView client phía trình duyệt không phụ thuộc bất kỳ thư viện ngoài nào.

Trạng thái: **`1.0.0-beta.1` — bản phát hành thử nghiệm beta; các API có thể thay đổi cho đến bản `1.0.0`.** Các đặc tả kỹ thuật và quyết định kiến trúc được lưu tại [Specs](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/).

> **Lưu ý**
> `@zealakit/rn-foundation` là phiên bản tương ứng cho di động/iPad của `@zealakit/ui-engine`. Đây không phải là một thư viện component: gói này không cung cấp component giao diện, không đi kèm framework styling (NativeWind/Tailwind), và không có native module hay binding Rust FFI.

## Tài liệu & Đặc tả

Hãy bắt đầu với [Hướng dẫn tích hợp](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.vi-VN.md) và [Agent Skill](https://github.com/zealakit/rn-foundation/blob/main/skills/rn-foundation.md). Đặc tả giao thức truyền tin (wire protocol) cho cầu nối WebView nằm tại [Protocol v1](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/protocol-v1/protocol-v1.en-US.md), và đặc tả các module nằm tại [Foundation Spec](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/rn-foundation-spec/rn-foundation-spec.en-US.md).

## Cài đặt

```bash
pnpm add @zealakit/rn-foundation
```

Cả ba peer dependency (`react`, `react-native`, `react-native-webview`) đều được đánh dấu `optional: true` trong `peerDependenciesMeta`:

- Các ứng dụng Expo cơ bản không dùng `react-native-webview` có thể cài đặt và đóng gói (bundle) mà không gặp cảnh báo peer dependency.
- Các ứng dụng thuần web (chẳng hạn một canvas trình soạn thảo văn bản đa định dạng chạy tách biệt) có thể import `@zealakit/rn-foundation/webview-client` và `@zealakit/rn-foundation` mà không cần cài đặt React hoặc React Native.

## Các Subpath Export

Các subpath được cô lập nghiêm ngặt (không import chéo giữa các subpath, và entry gốc `.` không bao giờ kéo theo `react-native` hay script bootstrap của WebView):

| Subpath | Mục đích | Peer bắt buộc |
| --- | --- | --- |
| `@zealakit/rn-foundation` | `VERSION`, `RnFoundationError`, `isRnFoundationError`, các kiểu dùng chung và kiểu giao thức cầu nối | Không có |
| `@zealakit/rn-foundation/webview` | Cầu nối WebView phía host React Native theo cấu trúc (`createWebViewBridge`, `useWebViewBridge`) | `react` |
| `@zealakit/rn-foundation/webview-bootstrap` | Script IIFE biên dịch sẵn chuẩn ES2019 (`WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT`) kết thúc bằng `; true;` | Không có |
| `@zealakit/rn-foundation/webview-client` | WebView client phía trình duyệt không dependency (`createWebViewClient`) | Không có |
| `@zealakit/rn-foundation/overlay` | Factory tường minh + `<OverlayProvider>` quản lý ngăn xếp overlay JS dạng LIFO & `BackHandler` động | `react`, `react-native` |
| `@zealakit/rn-foundation/keyboard` | Trạng thái bàn phím ảo đã chuẩn hóa (`useKeyboard`) | `react`, `react-native` |
| `@zealakit/rn-foundation/measure` | Ưu tiên Fabric cho `measureInWindow`, `measureRelativeTo`, các hàm đồng bộ, `useMeasure` | `react` |
| `@zealakit/rn-foundation/viewport` | Phân loại lớp độ rộng cửa sổ & tỷ lệ khung hình (`classifyViewport`, `useViewportClass`) | `react`, `react-native` |
| `@zealakit/rn-foundation/announcer` | Trình đọc thông báo hỗ trợ gộp lệnh và nhận biết nền (`createAnnouncer`, `useAnnouncer`, `useScreenReaderEnabled`) | `react`, `react-native` |
| `@zealakit/rn-foundation/app-state` | Các hook `AppState` nhận biết chuyển đổi trạng thái (`useAppState`, `useAppStateTransition`) | `react`, `react-native` |

## Kiến trúc & Mô hình Tin cậy

- **Sở hữu trạng thái tường minh:** Mọi runtime có trạng thái (`createOverlayStack`, `createWebViewBridge`, `createAnnouncer`) đều được khởi tạo tường minh hoặc thuộc quyền sở hữu của một React Provider/hook — không có singleton khả biến ở cấp module, tránh các lỗi Fast Refresh và lỗi tách đôi trạng thái (split-brain) giữa ESM/CJS.
- **Định danh lỗi xuyên ranh giới module:** `RnFoundationError` sử dụng brand `Symbol.for("@zealakit/rn-foundation/error-brand")` cùng `Symbol.hasInstance` tùy chỉnh, giúp `err instanceof RnFoundationError` và `isRnFoundationError(err)` hoạt động chính xác qua cả ranh giới ESM và CJS.
- **Chính sách tin cậy WebView:** Cầu nối phía host bắt buộc phải có chính sách `trust` tường minh:
  - `mode: "https"` với danh sách origin cho phép chính xác (`scheme://host[:port]`, không chứa đường dẫn hay ký tự đại diện; từ chối `http://` trừ khi `allowHttpInDev: true` và `isDev()` trả về `true`, đồng thời tự động đóng an toàn về `false` ở môi trường production).
  - `mode: "localHtml"` đi kèm `baseUrl` hoặc `lockNavigation: true` (không bao giờ dùng đồng thời cả hai).
- **Cơ chế bảo vệ Wire Protocol v1:** Lọc tiền tố chuẩn (`protocol` + `channel`) và giới hạn độ dài byte UTF-8 được chạy trước `JSON.parse`; mọi khung RPC đều được ngăn cách bởi chu kỳ `sessionId` tăng đơn điệu; `request()` và `emit()` báo lỗi ngay lập tức (fail fast) khi chưa sẵn sàng hoặc đã bị hủy; `onDiagnostic` tuyệt đối không chứa payload.

## Tổng quan API

### Cầu nối WebView (`./webview`, `./webview-bootstrap`, `./webview-client`)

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

Trải `{...bridge.webViewProps}` (hoặc `{...bridge.composeWebViewProps(extra)}`) vào `<WebView>` và truyền `injectedJavaScriptBeforeContentLoaded={WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT}`.

### Ngăn xếp Overlay (`./overlay`)

Điều phối các lớp overlay render bằng JS (sheet tùy chỉnh, drawer, popover, context menu) trong một ngăn xếp LIFO duy nhất. `BackHandler` chỉ gắn listener khi `active && interceptingCount > 0` và tái ưu tiên mỗi khi đẩy thêm lớp (`n -> n + 1`) để các overlay luôn nằm trên các listener của React Navigation v7.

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

- **`useKeyboard({ enabled })`:** Theo dõi `visible`, `phase` (`hidden | showing | shown | hiding`), `height`, `coordinates`, `duration` và `easing`, đồng thời tự đối chiếu lại khi `AppState` chuyển sang active hoặc khi `Dimensions` thay đổi.
- **`useMeasure<View>()`:** Ưu tiên `getBoundingClientRect()` đồng bộ của Fabric kèm cơ chế dự phòng callback (`measureInWindow`), thời gian chờ mặc định `250ms` trả về `null`, và tự động hủy khi unmount hoặc có lượt đo mới ghi đè.
- **`useViewportClass({ breakpoints })`:** Phân loại kích thước cửa sổ thành `compact | medium | expanded` (mặc định `600` / `840`) và `portrait | landscape | square` bằng các snapshot đóng băng sẵn để tránh cấp phát bộ nhớ thừa trong mỗi nhịp resize.
- **`useAnnouncer()` & `useScreenReaderEnabled()`:** Gộp các thông báo có độ trễ theo cơ chế mới nhất thắng (latest-wins), tự hủy khi ứng dụng xuống nền hoặc unmount, và bảo vệ `AccessibilityInfo.isScreenReaderEnabled()` trước lỗi reject và xung đột sự kiện (event race).
- **`useAppState()` & `useAppStateTransition(options)`:** Phân biệt lần đánh thức thực sự `background -> inactive -> active` / `background -> active` với hiện tượng nháy tạm thời `active -> inactive -> active` trên iOS mà không gây thêm lần render nào.

## Giới hạn nền tảng (Không nằm trong mục tiêu)

- **Không** ghi đè cơ chế chặn nút Back gốc của `<Modal>` trong React Native trên Android hay hiệu ứng predictive back từ Android 14+.
- **Không** cung cấp animation bàn phím từng khung hình 60fps trên Android hay hình học che khuất của bàn phím nổi/chia đôi trên iPadOS.
- **Không** theo dõi liên tục các phần tử đang cuộn bên trong `ScrollView`/`FlatList`.
- **Không** đóng gói kèm các trình soạn thảo hoặc trình xem chuyên biệt (`datagrid`, `quill`, `media`, `pdf`).

## Giấy phép

MIT

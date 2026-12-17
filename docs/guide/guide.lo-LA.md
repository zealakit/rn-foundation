# ຄູ່ມືການເຊື່ອມຕໍ່ @zealakit/rn-foundation

[English](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.en-US.md) | [Tiếng Việt](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.vi-VN.md) | [中文](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.zh-CN.md) | [Русский](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.ru-RU.md) | [Español](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.es-ES.md) | [日本語](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.ja-JP.md) | [ລາວ](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.lo-LA.md) | [Français](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.fr-FR.md) | [Deutsch](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.de-DE.md)

ຄູ່ມືນີ້ອະທິບາຍວິທີການຕິດຕັ້ງ, ຕັ້ງຄ່າ, ແລະ ປະກອບແອັບ Expo (Managed/CNG) ແລະ React Native (`>= 0.79.0`) ຮ່ວມກັບ `@zealakit/rn-foundation` (`1.0.0-beta.1`).

## 1. ການຕິດຕັ້ງ ແລະ ຂໍ້ກຳນົດ Peer Dependencies

```bash
pnpm add @zealakit/rn-foundation
```

- **Runtime ຂັ້ນຕ່ຳ:** React Native `>= 0.79.0` (Expo SDK 53+ ທີ່ເປີດໃຊ້ Metro `package.json` `exports` ໂດຍຄ່າເລີ່ມຕົ້ນ) ແລະ React `18.2+` ຫຼື `19+`.
- **Optional peers:** `react`, `react-native`, ແລະ `react-native-webview` ລ້ວນແຕ່ເປັນ optional ໃນ `peerDependenciesMeta`. ຕິດຕັ້ງ `react-native-webview` ສະເພາະໃນແອັບທີ່ render `<WebView>`.
- **Pure-web canvas bundles:** ແອັບເວັບທີ່ໂຫຼດພາຍໃນ WebView ຕ້ອງການພຽງ `@zealakit/rn-foundation/webview-client` ເທົ່ານັ້ນ (ບໍ່ມີການ import React / React Native).

## 2. ເອກະສານອ້າງອີງ Subpath

| Subpath | Peers ທີ່ຈຳເປັນ | Key Exports |
| --- | --- | --- |
| `@zealakit/rn-foundation` | ບໍ່ມີ | `VERSION`, `RnFoundationError`, `isRnFoundationError`, shared & bridge types |
| `@zealakit/rn-foundation/webview` | `react` | `createWebViewBridge`, `useWebViewBridge` |
| `@zealakit/rn-foundation/webview-bootstrap` | ບໍ່ມີ | `WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT` |
| `@zealakit/rn-foundation/webview-client` | ບໍ່ມີ | `createWebViewClient` |
| `@zealakit/rn-foundation/overlay` | `react`, `react-native` | `createOverlayStack`, `OverlayProvider`, `useOverlayStack`, `useOverlaySnapshot`, `useOverlayLayer`, `getBackgroundA11yProps` |
| `@zealakit/rn-foundation/keyboard` | `react`, `react-native` | `useKeyboard` |
| `@zealakit/rn-foundation/measure` | `react` | `measureInWindow`, `measureRelativeTo`, `measureInWindowSync`, `measureRelativeToSync`, `useMeasure` |
| `@zealakit/rn-foundation/viewport` | `react`, `react-native` | `DEFAULT_VIEWPORT_BREAKPOINTS`, `classifyViewport`, `useViewportClass` |
| `@zealakit/rn-foundation/announcer` | `react`, `react-native` | `createAnnouncer`, `useAnnouncer`, `useScreenReaderEnabled` |
| `@zealakit/rn-foundation/app-state` | `react`, `react-native` | `useAppState`, `useAppStateTransition` |

## 3. ຕົວຢ່າງການໃຊ້ງານຫຼັກ (Core Recipes)

### WebView Host + Bundled HTML Canvas

ໃຊ້ `trust: { mode: "localHtml", lockNavigation: true }` ສຳລັບ local HTML canvas ທີ່ bundle ມາພ້ອມແອັບ, ຫຼື ໃຊ້ `trust: { mode: "https", allowedOrigins: ["https://editor.example.com"] }` ສຳລັບ first-party origins ທີ່ເຊື່ອຖືໄດ້:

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

### Overlay Stack ຮ່ວມກັບ React Navigation v7

ສົ່ງ `active={isFocused}` ຈາກ `useIsFocused()` ຂອງ React Navigation ເຂົ້າໄປໃນ `<OverlayProvider>` ເພື່ອບໍ່ໃຫ້ໜ້າຈໍທີ່ຊ້ອນຢູ່ດ້ານຫຼັງດັກຈັບການກົດປຸ່ມ hardware back ໃນ Android:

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

### ການຍຶດຕຳແໜ່ງ Popover ແບບ On-Demand (`./measure`)

ໃຫ້ເພີ່ມ `collapsable={false}` ສະເໝີໃນ Android views ທີ່ທ່ານຕ້ອງການວັດແທກ ເພື່ອບໍ່ໃຫ້ React Native ຍຸບມັນອອກຈາກ native view hierarchy:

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

### ໂຄງຮ່າງ iPad Split View ແບບ Master-Detail (`./viewport`)

```tsx
import { useViewportClass } from "@zealakit/rn-foundation/viewport";

export function WorkspaceLayout() {
  const { isExpanded, widthClass, aspect } = useViewportClass();
  // isExpanded === true when window width >= 840 (landscape iPad or full-width iPad)
  return isExpanded ? <TwoPaneView /> : <SinglePaneView />;
}
```

### Keyboard, Announcer, ແລະ AppState Transitions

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

## 4. ການແກ້ໄຂບັນຫາ ແລະ ຂໍ້ຄວນລະວັງ

- **ການເອີ້ນ Bridge ຖືກ reject ດ້ວຍ `BRIDGE_NOT_READY`:** `request()` ແລະ `emit()` ຈະ fail fast ກ່ອນທີ່ WebView ຈະເຮັດ `"ready"` ↔ `"ack"` handshake ສຳເລັດ (ແລະ ຫຼັງຈາກ `reset()` ຫຼື reload). ໃຫ້ລໍຖ້າ WebView ໂຫຼດສຳເລັດ ຫຼື ເອີ້ນໃຊ້ງານຈາກ user interaction / ready handlers.
- **ການເອີ້ນ Bridge ຖືກ reject ດ້ວຍ `BRIDGE_DISPOSED`:** ເກີດຂຶ້ນເມື່ອເອີ້ນໃຊ້ bridge ທີ່ຖືກ dispose ແລ້ວ ຫຼື bridge ທີ່ hook ຄອບຄອງຢູ່ໃນຂະນະທີ່ unmount/suspend.
- **`http://` origin ຖືກປະຕິເສດໃນ development:** ຕັ້ງຄ່າ `allowHttpInDev: true` ໃນ `trust` (ມັນຍັງຄົງ fail closed ເປັນ `false` ໃນ production builds ທີ່ `__DEV__ === false` ຫຼື `NODE_ENV === "production"`).
- **ປຸ່ມ back ຂອງ Android `<Modal>` ຂ້າມຜ່ານ `./overlay`:** React Native `<Modal>` ມີ native Android dialog window ແຍກຕ່າງຫາກ. ໃຫ້ໃຊ້ overlay containers ທີ່ render ດ້ວຍ JS ພາຍໃນ `<OverlayProvider>` ສຳລັບການປະສານງານແບບ LIFO.
- **`measureInWindow` ໃນ Android ຄືນຄ່າ `null`:** ກວດສອບວ່າ `<View>` ທີ່ວັດແທກມີ `collapsable={false}` ແລະ ຍັງຄົງ mount ຢູ່ເມື່ອການວັດແທກສຳເລັດ.

## 5. ຂອບເຂດການປະກອບສ້າງ: WebView ທຽບກັບອົງປະກອບ Native

`@zealakit/rn-foundation` ຮັກສາຄວາມເປັນກາງຕໍ່ຜູ້ໃຫ້ບໍລິການ ແລະ ບໍ່ໄດ້ກຳນົດ ຫຼື ລວມເອົາໄລບຣາຣີ UI, ຕົວແກ້ໄຂຂໍ້ຄວາມ ຫຼື ປະຕິທິນຂອງພາກສ່ວນທີສາມມານຳ. ເລືອກຂອບເຂດການເຊື່ອມຕໍ່ໂດຍອີງໃສ່ຄວາມຕ້ອງການ runtime ຂອງໜ້າຈໍ:

- **ເວລາໃດຄວນຈັບຄູ່ `./webview` (`+ ./webview-bootstrap` / `./webview-client`):** ໃຊ້ຜ້າໃບ WebView ທີ່ຈຳກັດຂອບເຂດ ເມື່ອຕ້ອງການຄວາມເທົ່າທຽມຂອງ CSS ເວັບແບບແນ່ນອນ, plugin ຕົວແກ້ໄຂເວັບທີ່ຫຼາກຫຼາຍ ຫຼື ການຝັງ HTML/JS ທີ່ແຍກສ່ວນ.
- **ເວລາໃດຄວນຈັບຄູ່ອົງປະກອບຕົວແກ້ໄຂ, ການປ້ອນຂໍ້ມູນ ຫຼື ປະຕິທິນແບບ native:** ໃຊ້ອົງປະກອບ UI ແບບ native ເມື່ອຕ້ອງການການເລີ່ມຕົ້ນໂດຍບໍ່ມີ WebView cold-start, ການເລືອກຂໍ້ຄວາມແບບ native ຫຼື ການຈຳລອງລາຍການແບບ native, ແລະ ປະກອບພວກມັນເຂົ້າກັບ primitive ຂອງ `@zealakit/rn-foundation`:
  - `./viewport` (`useViewportClass()`) ສຳລັບໂຄງຮ່າງ master-detail ແບບ iPad Split View / Slide Over.
  - `./overlay` (`useOverlayLayer`) ສຳລັບ sheet, drawer ແລະ popover ທີ່ **render ດ້ວຍ JS** ເທິງ LIFO back-stack ຂອງ Android.
  - `./keyboard` (`useKeyboard({ enabled })`) ສຳລັບການປັບແຖບເຄື່ອງມືຕາມແປ້ນພິມຊອບແວ.
  - `./measure` (`useMeasure<View>()` ພ້ອມ `collapsable={false}`) ສຳລັບການຍຶດຕຳແໜ່ງ popover ຄັ້ງດຽວເທິງ trigger ທີ່ຄົງທີ່ ຫຼື ບໍ່ເລື່ອນ.
  - `./announcer` (`useAnnouncer()`) ສຳລັບການອັບເດດຕົວອ່ານໜ້າຈໍທີ່ຮວມກັນດ້ວຍ `delayMs`, ແລະ `./app-state` (`useAppStateTransition({ onForeground })`) ສຳລັບການໂຫຼດສະຖານະຄືນໃໝ່ເມື່ອກັບສູ່ foreground.

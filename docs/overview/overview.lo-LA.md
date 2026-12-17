# @zealakit/rn-foundation

[English](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.en-US.md) | [Tiếng Việt](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.vi-VN.md) | [中文](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.zh-CN.md) | [Русский](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.ru-RU.md) | [Español](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.es-ES.md) | [日本語](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.ja-JP.md) | [ລາວ](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.lo-LA.md) | [Français](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.fr-FR.md) | [Deutsch](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.de-DE.md)

![Zealakit RN Foundation cover](https://github.com/zealakit/rn-foundation/blob/main/assets/images/rn-foundation-cover.jpg?raw=true)

ພື້ນຖານ TypeScript runtime ແບບ Zero-UI ແລະ ບໍ່ຂຶ້ນກັບລະບົບ styling ສຳລັບແອັບພລິເຄຊັນ Expo (Managed/CNG) ແລະ React Native (`>= 0.79.0`), ພ້ອມດ້ວຍ browser WebView client ທີ່ບໍ່ມີ dependency ເລີຍ.

ສະຖານະ: **`1.0.0-beta.1` — ລຸ້ນທົດສອບ beta pre-release; APIs ອາດມີການປ່ຽນແປງຈົນກວ່າຈະເຖິງ `1.0.0`.** ຂໍ້ກຳນົດດ້ານເຕັກນິກ ແລະ ການຕັດສິນໃຈດ້ານສະຖາປັດຕະຍະກຳແມ່ນຢູ່ໃນ [Specs](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/).

> **ໝາຍເຫດ**
> `@zealakit/rn-foundation` ເປັນຄູ່ຂະໜານສຳລັບມືຖື/iPad ຂອງ `@zealakit/ui-engine`. ມັນບໍ່ແມ່ນ component library: ບໍ່ມີ UI components, ບໍ່ມີ styling framework (NativeWind/Tailwind), ແລະ ບໍ່ມີ native modules ຫຼື Rust FFI bindings.

## ເອກະສານ ແລະ ຂໍ້ກຳນົດ (Specs)

ເລີ່ມຕົ້ນດ້ວຍ [ຄູ່ມືການເຊື່ອມຕໍ່ (Integration Guide)](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.lo-LA.md) ແລະ [Agent Skill](https://github.com/zealakit/rn-foundation/blob/main/skills/rn-foundation.md). ຂໍ້ກຳນົດ wire protocol ສຳລັບ WebView bridge ແມ່ນລະບຸໄວ້ໃນ [Protocol v1](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/protocol-v1/protocol-v1.en-US.md), ແລະ ຂໍ້ກຳນົດຂອງແຕ່ລະໂມດູນຢູ່ໃນ [Foundation Spec](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/rn-foundation-spec/rn-foundation-spec.en-US.md).

## ການຕິດຕັ້ງ

```bash
pnpm add @zealakit/rn-foundation
```

Peer dependencies ທັງສາມຕົວ (`react`, `react-native`, `react-native-webview`) ຖືກກຳນົດເປັນ `optional: true` ໃນ `peerDependenciesMeta`:

- ແອັບ Expo ພື້ນຖານທີ່ບໍ່ມີ `react-native-webview` ສາມາດຕິດຕັ້ງ ແລະ bundle ໄດ້ໂດຍບໍ່ມີຄຳເຕືອນ peer warning.
- ແອັບເວັບລ້ວນ (ເຊັ່ນ rich-text editor canvas ແບບ scoped) ສາມາດ import `@zealakit/rn-foundation/webview-client` ແລະ `@zealakit/rn-foundation` ໂດຍບໍ່ຕ້ອງຕິດຕັ້ງ React ຫຼື React Native.

## Subpath Exports

ແຕ່ລະ subpath ຖືກແຍກອອກຈາກກັນຢ່າງເຂັ້ມງວດ (ບໍ່ມີການ cross-import ລະຫວ່າງ subpaths, ແລະ root `.` ຈະບໍ່ດຶງ `react-native` ຫຼື WebView bootstrap script ເຂົ້າມາເລີຍ):

| Subpath | ຈຸດປະສົງ | Peers ທີ່ຈຳເປັນ |
| --- | --- | --- |
| `@zealakit/rn-foundation` | `VERSION`, `RnFoundationError`, `isRnFoundationError`, ປະເພດຂໍ້ມູນພື້ນຖານ ແລະ bridge protocol types ທີ່ໃຊ້ຮ່ວມກັນ | ບໍ່ມີ |
| `@zealakit/rn-foundation/webview` | Structural RN WebView host bridge (`createWebViewBridge`, `useWebViewBridge`) | `react` |
| `@zealakit/rn-foundation/webview-bootstrap` | ສະຄຣິບ ES2019 IIFE ທີ່ຄອມພາຍລ່ວງໜ້າ (`WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT`) ລົງທ້າຍດ້ວຍ `; true;` | ບໍ່ມີ |
| `@zealakit/rn-foundation/webview-client` | Browser WebView client ແບບບໍ່ມີ dependency (`createWebViewClient`) | ບໍ່ມີ |
| `@zealakit/rn-foundation/overlay` | Explicit factory + `<OverlayProvider>` LIFO JS overlay stack ແລະ `BackHandler` ແບບໄດນາມິກ | `react`, `react-native` |
| `@zealakit/rn-foundation/keyboard` | ສະຖານະ software keyboard ທີ່ປັບມາດຕະຖານແລ້ວ (`useKeyboard`) | `react`, `react-native` |
| `@zealakit/rn-foundation/measure` | Fabric-first `measureInWindow`, `measureRelativeTo`, ຕົວຊ່ວຍແບບ sync, `useMeasure` | `react` |
| `@zealakit/rn-foundation/viewport` | ຕົວຈຳແນກ width-class ແລະ ອັດຕາສ່ວນໜ້າຈໍ (`classifyViewport`, `useViewportClass`) | `react`, `react-native` |
| `@zealakit/rn-foundation/announcer` | ຕົວປະກາດສຽງທີ່ຮວມຄຳສັ່ງ ແລະ ຮັບຮູ້ສະຖານະ background (`createAnnouncer`, `useAnnouncer`, `useScreenReaderEnabled`) | `react`, `react-native` |
| `@zealakit/rn-foundation/app-state` | `AppState` hooks ທີ່ຮັບຮູ້ການປ່ຽນສະຖານະ (`useAppState`, `useAppStateTransition`) | `react`, `react-native` |

## ສະຖາປັດຕະຍະກຳ ແລະ ຮູບແບບຄວາມເຊື່ອຖື (Trust Model)

- **ການເປັນເຈົ້າຂອງ State ຢ່າງຊັດເຈນ:** ທຸກ stateful runtime (`createOverlayStack`, `createWebViewBridge`, `createAnnouncer`) ຖືກສ້າງຂຶ້ນຢ່າງຊັດເຈນ ຫຼື ຖືກຄອບຄອງໂດຍ React Provider/hook — ບໍ່ມີ mutable singletons ລະດັບໂມດູນ, ຊ່ວຍປ້ອງກັນບັກ Fast Refresh ແລະ ບັນຫາ dual ESM/CJS split-brain.
- **ການລະບຸຕົວຕົນ Error ຂ້າມຂອບເຂດ:** `RnFoundationError` ໃຊ້ brand `Symbol.for("@zealakit/rn-foundation/error-brand")` ແລະ `Symbol.hasInstance` ແບບກຳນົດເອງ, ເຮັດໃຫ້ `err instanceof RnFoundationError` ແລະ `isRnFoundationError(err)` ເຮັດວຽກໄດ້ຂ້າມຂອບເຂດ ESM ແລະ CJS.
- **ນະໂຍບາຍຄວາມເຊື່ອຖືຂອງ WebView:** Host bridge ຕ້ອງການນະໂຍບາຍ `trust` ທີ່ຊັດເຈນ:
  - `mode: "https"` ພ້ອມ origin allowlist ແບບກົງກັນທຸກຕົວອັກສອນ (`scheme://host[:port]`, ບໍ່ມີ path ຫຼື wildcard; `http://` ຈະຖືກປະຕິເສດ ເວັ້ນເສຍແຕ່ `allowHttpInDev: true` ແລະ `isDev()` ເປັນ `true`, ໂດຍຈະ fail closed ເປັນ `false` ໃນ production).
  - `mode: "localHtml"` ພ້ອມກັບ `baseUrl` ຫຼື `lockNavigation: true` ຢ່າງໃດຢ່າງໜຶ່ງ (ຫ້າມໃຊ້ທັງສອງພ້ອມກັນ).
- **ມາດຕະການປ້ອງກັນ Wire Protocol v1:** ການກັ່ນຕອງ canonical prefix (`protocol` + `channel`) ແລະ ຂີດຈຳກັດຂະໜາດ UTF-8 byte-length ຈະເຮັດວຽກກ່ອນ `JSON.parse`; ທຸກ RPC frame ຖືກກັ້ນຂອບເຂດດ້ວຍ `sessionId` epoch ທີ່ເພີ່ມຂຶ້ນຕະຫຼອດ; `request()` ແລະ `emit()` ຈະ fail fast ເມື່ອຍັງບໍ່ພ້ອມ ຫຼື ຖືກ dispose ແລ້ວ; `onDiagnostic` ຈະບໍ່ມີ payload ຢ່າງເຂັ້ມງວດ.

## ພາບລວມ API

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

ກະຈາຍ `{...bridge.webViewProps}` (ຫຼື `{...bridge.composeWebViewProps(extra)}`) ລົງໃນ `<WebView>` ແລະ ສົ່ງ `injectedJavaScriptBeforeContentLoaded={WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT}`.

### Overlay Stack (`./overlay`)

ປະສານງານ overlays ທີ່ render ດ້ວຍ JS (custom sheets, drawers, popovers, context menus) ໃນ LIFO stack ດຽວ. `BackHandler` ຈະຕິດຕັ້ງສະເພາະເມື່ອ `active && interceptingCount > 0` ແລະ ຈັດລຳດັບຄວາມສຳຄັນໃໝ່ເມື່ອມີການ push `n -> n + 1` ເພື່ອໃຫ້ overlays ຢູ່ເໜືອ listeners ຂອງ React Navigation v7 ສະເໝີ.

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

- **`useKeyboard({ enabled })`:** ຕິດຕາມ `visible`, `phase` (`hidden | showing | shown | hiding`), `height`, `coordinates`, `duration`, ແລະ `easing`, ພ້ອມປັບສະຖານະໃຫ້ສອດຄ່ອງເມື່ອ `AppState` ກັບມາ active ແລະ ເມື່ອ `Dimensions` ປ່ຽນແປງ.
- **`useMeasure<View>()`:** ໃຫ້ບູລິມະສິດ `getBoundingClientRect()` ແບບ synchronous ຂອງ Fabric ກ່ອນ ໂດຍມີ callback fallback (`measureInWindow`), timeout ຄ່າເລີ່ມຕົ້ນ `250ms` ທີ່ຄືນຄ່າ `null`, ແລະ ຍົກເລີກອັດຕະໂນມັດເມື່ອ unmount ຫຼື ມີການວັດແທກໃໝ່ມາແທນທີ່.
- **`useViewportClass({ breakpoints })`:** ຈຳແນກຂະໜາດໜ້າຈໍເປັນ `compact | medium | expanded` (ຄ່າເລີ່ມຕົ້ນ `600` / `840`) ແລະ `portrait | landscape | square` ໂດຍໃຊ້ pre-frozen snapshots ເພື່ອບໍ່ໃຫ້ເກີດການຈອງໜ່ວຍຄວາມຈຳໃໝ່ໃນແຕ່ລະຮອບ resize.
- **`useAnnouncer()` & `useScreenReaderEnabled()`:** ຮວມຄຳສັ່ງປະກາດທີ່ມີ delay ແບບ latest-wins, ຍົກເລີກເມື່ອເຂົ້າ background ຫຼື unmount, ແລະ ປ້ອງກັນ `AccessibilityInfo.isScreenReaderEnabled()` ຈາກ rejection ແລະ event races.
- **`useAppState()` & `useAppStateTransition(options)`:** ແຍກແຍະການຕື່ນແທ້ຈິງ `background -> inactive -> active` / `background -> active` ອອກຈາກການກະພິບຊົ່ວຄາວ `active -> inactive -> active` ໃນ iOS ໂດຍບໍ່ເພີ່ມ render ເກີນຄວາມຈຳເປັນ.

## ຂອບເຂດຂອງແພລດຟອມ (Non-Goals)

- **ບໍ່** ແທນທີ່ການດັກຈັບປຸ່ມ back ແບບ native ຂອງ React Native `<Modal>` ໃນ Android ຫຼື ແອນິເມຊັນ predictive back ຂອງ Android 14+.
- **ບໍ່** ໃຫ້ບໍລິການ keyboard animation ແບບ 60fps ລາຍເຟຣມໃນ Android ຫຼື ຄ່າ geometry ການບັງໜ້າຈໍຂອງ floating/split keyboard ໃນ iPadOS.
- **ບໍ່** ຕິດຕາມຕຳແໜ່ງອົງປະກອບທີ່ກຳລັງເລື່ອນຢ່າງຕໍ່ເນື່ອງພາຍໃນ `ScrollView`/`FlatList`.
- **ບໍ່** ຮວມ domain editors ຫຼື viewers (`datagrid`, `quill`, `media`, `pdf`).

## ໃບອະນຸຍາດ

MIT

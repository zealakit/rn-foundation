# @zealakit/rn-foundation

[English](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.en-US.md) | [Tiếng Việt](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.vi-VN.md) | [中文](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.zh-CN.md) | [Русский](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.ru-RU.md) | [Español](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.es-ES.md) | [日本語](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.ja-JP.md) | [ລາວ](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.lo-LA.md) | [Français](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.fr-FR.md) | [Deutsch](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.de-DE.md)

![Zealakit RN Foundation cover](https://github.com/zealakit/rn-foundation/blob/main/assets/images/rn-foundation-cover.jpg?raw=true)

Zero-UI-, styling-agnostische TypeScript-Laufzeitgrundlage für Expo- (Managed/CNG) und React-Native-Anwendungen (`>= 0.79.0`), inklusive eines abhängigkeitsfreien Browser-WebView-Clients.

Status: **`1.0.0-beta.1` — Beta-Vorabversion; APIs können sich bis `1.0.0` noch ändern.** Die technischen Spezifikationen und Architekturentscheidungen befinden sich in [Specs](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/).

> **Hinweis**
> `@zealakit/rn-foundation` ist das Mobile-/iPad-Gegenstück zu `@zealakit/ui-engine`. Es ist keine Komponentenbibliothek: Es enthält weder UI-Komponenten noch ein Styling-Framework (NativeWind/Tailwind) und auch keine nativen Module oder Rust-FFI-Bindings.

## Dokumentation & Spezifikationen

Beginnen Sie mit dem [Integrationsleitfaden](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.de-DE.md) und dem [Agent Skill](https://github.com/zealakit/rn-foundation/blob/main/skills/rn-foundation.md). Der Wire-Protocol-Vertrag für die WebView-Bridge ist in [Protocol v1](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/protocol-v1/protocol-v1.en-US.md) spezifiziert, und die Modulverträge finden sich in [Foundation Spec](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/rn-foundation-spec/rn-foundation-spec.en-US.md).

## Installation

```bash
pnpm add @zealakit/rn-foundation
```

Alle drei Peer-Abhängigkeiten (`react`, `react-native`, `react-native-webview`) sind in `peerDependenciesMeta` als `optional: true` markiert:

- Basis-Expo-Apps ohne `react-native-webview` lassen sich ohne Peer-Warnungen installieren und bundlen.
- Reine Web-Apps (z. B. ein isolierter Rich-Text-Editor-Canvas) können `@zealakit/rn-foundation/webview-client` und `@zealakit/rn-foundation` importieren, ohne React oder React Native zu installieren.

## Subpath-Exporte

Subpaths sind strikt isoliert (keine Querimporte zwischen Subpaths, und das Root-Paket `.` zieht niemals `react-native` oder das WebView-Bootstrap-Skript herein):

| Subpath | Zweck | Erforderliche Peers |
| --- | --- | --- |
| `@zealakit/rn-foundation` | `VERSION`, `RnFoundationError`, `isRnFoundationError`, gemeinsame Basis- und Bridge-Protokolltypen | Keine |
| `@zealakit/rn-foundation/webview` | Strukturelle RN-WebView-Host-Bridge (`createWebViewBridge`, `useWebViewBridge`) | `react` |
| `@zealakit/rn-foundation/webview-bootstrap` | Vorkompiliertes ES2019-IIFE-Skript (`WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT`), das mit `; true;` endet | Keine |
| `@zealakit/rn-foundation/webview-client` | Abhängigkeitsfreier Browser-WebView-Client (`createWebViewClient`) | Keine |
| `@zealakit/rn-foundation/overlay` | Explizite Factory + `<OverlayProvider>`, LIFO-JS-Overlay-Stack & dynamischer `BackHandler` | `react`, `react-native` |
| `@zealakit/rn-foundation/keyboard` | Normalisierter Software-Tastaturzustand (`useKeyboard`) | `react`, `react-native` |
| `@zealakit/rn-foundation/measure` | Fabric-first `measureInWindow`, `measureRelativeTo`, synchrone Helfer, `useMeasure` | `react` |
| `@zealakit/rn-foundation/viewport` | Fensterbreitenklassen- & Seitenverhältnis-Klassifikator (`classifyViewport`, `useViewportClass`) | `react`, `react-native` |
| `@zealakit/rn-foundation/announcer` | Koaleszierter, hintergrundbewusster Announcer (`createAnnouncer`, `useAnnouncer`, `useScreenReaderEnabled`) | `react`, `react-native` |
| `@zealakit/rn-foundation/app-state` | Übergangsbewusste `AppState`-Hooks (`useAppState`, `useAppStateTransition`) | `react`, `react-native` |

## Architektur & Vertrauensmodell

- **Explizite Zustandsverantwortung:** Jede zustandsbehaftete Laufzeit (`createOverlayStack`, `createWebViewBridge`, `createAnnouncer`) wird explizit erstellt oder von einem React-Provider/Hook verwaltet — keine veränderlichen Singletons auf Modulebene, was Fast-Refresh-Probleme und Dual-ESM/CJS-Split-Brain-Fehler verhindert.
- **Grenzenübergreifende Fehleridentität:** `RnFoundationError` nutzt ein `Symbol.for("@zealakit/rn-foundation/error-brand")`-Brand und ein benutzerdefiniertes `Symbol.hasInstance`, sodass `err instanceof RnFoundationError` und `isRnFoundationError(err)` über ESM- und CJS-Grenzen hinweg funktionieren.
- **WebView-Vertrauensrichtlinie:** Host-Bridges erfordern eine explizite `trust`-Richtlinie:
  - `mode: "https"` mit exakten Origin-Allowlists (`scheme://host[:port]`, ohne Pfade oder Wildcards; `http://` wird abgelehnt, sofern nicht `allowHttpInDev: true` gesetzt und `isDev()` gleich `true` ist, mit Fail-Closed-Verhalten auf `false` in Produktion).
  - `mode: "localHtml"` mit entweder `baseUrl` oder `lockNavigation: true` (niemals beides).
- **Sicherheitsmechanismen des Wire-Protokolls v1:** Kanonische Präfixfilterung (`protocol` + `channel`) und UTF-8-Bytelängenbegrenzungen laufen vor `JSON.parse`; alle RPC-Frames sind durch monotone `sessionId`-Epochen abgegrenzt; `request()` und `emit()` schlagen sofort fehl, wenn die Bridge nicht bereit oder bereits freigegeben ist; `onDiagnostic` ist strikt payload-frei.

## API-Übersicht

### WebView-Bridge (`./webview`, `./webview-bootstrap`, `./webview-client`)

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

Übergeben Sie `{...bridge.webViewProps}` (oder `{...bridge.composeWebViewProps(extra)}`) per Spread an `<WebView>` und setzen Sie `injectedJavaScriptBeforeContentLoaded={WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT}`.

### Overlay-Stack (`./overlay`)

Koordiniert JS-gerenderte Overlays (benutzerdefinierte Sheets, Drawer, Popovers, Kontextmenüs) in einem einzigen LIFO-Stack. `BackHandler` wird nur registriert, wenn `active && interceptingCount > 0` gilt, und priorisiert sich bei `n -> n + 1`-Pushes neu, damit Overlays über den Listenern von React Navigation v7 bleiben.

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

### Tastatur (`./keyboard`), Messung (`./measure`), Viewport (`./viewport`), Announcer (`./announcer`), AppState (`./app-state`)

- **`useKeyboard({ enabled })`:** Verfolgt `visible`, `phase` (`hidden | showing | shown | hiding`), `height`, `coordinates`, `duration` und `easing` und gleicht den Zustand bei aktivem `AppState` sowie `Dimensions`-Änderungen ab.
- **`useMeasure<View>()`:** Bevorzugt das synchrone Fabric-`getBoundingClientRect()` mit Callback-Fallback (`measureInWindow`), `250ms` Standard-Timeout mit Rückgabe von `null` sowie automatischem Abbruch bei Unmount oder Überschreibung.
- **`useViewportClass({ breakpoints })`:** Klassifiziert Fensterdimensionen in `compact | medium | expanded` (Standardwerte `600` / `840`) und `portrait | landscape | square` anhand vorgefrorener Snapshots für allokationsfreie Resize-Ticks.
- **`useAnnouncer()` & `useScreenReaderEnabled()`:** Führt verzögerte Ansagen nach dem Latest-Wins-Prinzip zusammen, bricht beim Wechsel in den Hintergrund oder beim Unmount ab und schützt `AccessibilityInfo.isScreenReaderEnabled()` vor Ablehnungen und Event-Race-Conditions.
- **`useAppState()` & `useAppStateTransition(options)`:** Unterscheidet echte `background -> inactive -> active`-/ `background -> active`-Aufwachvorgänge von vorübergehendem iOS-Flackern (`active -> inactive -> active`) ohne zusätzliche Renders.

## Plattformgrenzen (Nicht-Ziele)

- Überschreibt **nicht** das native Android-Zurück-Abfangen von React Native `<Modal>` oder die prädiktiven Zurück-Animationen ab Android 14+.
- Bietet **keine** 60fps-Frame-by-Frame-Tastaturanimation unter Android und keine Okklusionsgeometrie für schwebende/geteilte iPadOS-Tastaturen.
- Verfolgt **keine** kontinuierlich scrollenden Elemente innerhalb von `ScrollView`/`FlatList`.
- Enthält **keine** domänenspezifischen Editoren oder Viewer (`datagrid`, `quill`, `media`, `pdf`).

## Lizenz

MIT

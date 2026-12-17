# @zealakit/rn-foundation Integrationsleitfaden

[English](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.en-US.md) | [Tiếng Việt](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.vi-VN.md) | [中文](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.zh-CN.md) | [Русский](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.ru-RU.md) | [Español](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.es-ES.md) | [日本語](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.ja-JP.md) | [ລາວ](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.lo-LA.md) | [Français](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.fr-FR.md) | [Deutsch](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.de-DE.md)

Dieser Leitfaden erklärt, wie Expo- (Managed/CNG) und React-Native-Apps (`>= 0.79.0`) mit `@zealakit/rn-foundation` (`1.0.0-beta.1`) installiert, konfiguriert und aufgebaut werden.

## 1. Installation & Peer-Anforderungen

```bash
pnpm add @zealakit/rn-foundation
```

- **Minimale Laufzeitumgebung:** React Native `>= 0.79.0` (Expo SDK 53+ mit standardmäßig aktiviertem Metro-`package.json`-`exports`) sowie React `18.2+` oder `19+`.
- **Optionale Peers:** `react`, `react-native` und `react-native-webview` sind in `peerDependenciesMeta` alle als optional markiert. Installieren Sie `react-native-webview` nur in Apps, die `<WebView>` rendern.
- **Reine Web-Canvas-Bundles:** Web-Apps, die innerhalb einer WebView geladen werden, benötigen nur `@zealakit/rn-foundation/webview-client` (keine React- / React-Native-Importe).

## 2. Subpath-Referenz

| Subpath | Erforderliche Peers | Wichtige Exporte |
| --- | --- | --- |
| `@zealakit/rn-foundation` | Keine | `VERSION`, `RnFoundationError`, `isRnFoundationError`, gemeinsame & Bridge-Typen |
| `@zealakit/rn-foundation/webview` | `react` | `createWebViewBridge`, `useWebViewBridge` |
| `@zealakit/rn-foundation/webview-bootstrap` | Keine | `WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT` |
| `@zealakit/rn-foundation/webview-client` | Keine | `createWebViewClient` |
| `@zealakit/rn-foundation/overlay` | `react`, `react-native` | `createOverlayStack`, `OverlayProvider`, `useOverlayStack`, `useOverlaySnapshot`, `useOverlayLayer`, `getBackgroundA11yProps` |
| `@zealakit/rn-foundation/keyboard` | `react`, `react-native` | `useKeyboard` |
| `@zealakit/rn-foundation/measure` | `react` | `measureInWindow`, `measureRelativeTo`, `measureInWindowSync`, `measureRelativeToSync`, `useMeasure` |
| `@zealakit/rn-foundation/viewport` | `react`, `react-native` | `DEFAULT_VIEWPORT_BREAKPOINTS`, `classifyViewport`, `useViewportClass` |
| `@zealakit/rn-foundation/announcer` | `react`, `react-native` | `createAnnouncer`, `useAnnouncer`, `useScreenReaderEnabled` |
| `@zealakit/rn-foundation/app-state` | `react`, `react-native` | `useAppState`, `useAppStateTransition` |

## 3. Kernrezepte

### WebView-Host + gebündelter HTML-Canvas

Verwenden Sie `trust: { mode: "localHtml", lockNavigation: true }` für gebündelte lokale HTML-Canvases oder `trust: { mode: "https", allowedOrigins: ["https://editor.example.com"] }` für vertrauenswürdige First-Party-Origins:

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

### Overlay-Stack mit React Navigation v7

Übergeben Sie `active={isFocused}` aus React Navigations `useIsFocused()` an `<OverlayProvider>`, damit gestapelte Screens im Hintergrund niemals Android-Hardware-Zurück-Eingaben abfangen:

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

### Bedarfsabhängige Popover-Verankerung (`./measure`)

Fügen Sie bei Android-Views, die Sie messen, immer `collapsable={false}` hinzu, damit React Native sie nicht aus der nativen View-Hierarchie entfernt:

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

### iPad Split View Master-Detail-Layout (`./viewport`)

```tsx
import { useViewportClass } from "@zealakit/rn-foundation/viewport";

export function WorkspaceLayout() {
  const { isExpanded, widthClass, aspect } = useViewportClass();
  // isExpanded === true when window width >= 840 (landscape iPad or full-width iPad)
  return isExpanded ? <TwoPaneView /> : <SinglePaneView />;
}
```

### Tastatur, Announcer & AppState-Übergänge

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

## 4. Fehlerbehebung & Stolperfallen

- **Bridge-Aufrufe werden mit `BRIDGE_NOT_READY` abgelehnt:** `request()` und `emit()` schlagen sofort fehl, bevor die WebView ihren `"ready"` ↔ `"ack"`-Handshake abgeschlossen hat (sowie nach `reset()` oder einem Neuladen). Warten Sie, bis die WebView geladen ist, oder lösen Sie Aktionen über Benutzerinteraktionen bzw. Ready-Handler aus.
- **Bridge-Aufrufe werden mit `BRIDGE_DISPOSED` abgelehnt:** Tritt auf, wenn eine freigegebene Bridge oder eine von einem Hook verwaltete Bridge im ungemounteten/pausierten Zustand aufgerufen wird.
- **`http://`-Origin wird in der Entwicklung abgelehnt:** Setzen Sie `allowHttpInDev: true` in `trust` (in Produktions-Builds mit `__DEV__ === false` oder `NODE_ENV === "production"` greift weiterhin Fail-Closed mit `false`).
- **Die Android-Zurück-Taste in `<Modal>` umgeht `./overlay`:** React Native `<Modal>` besitzt ein eigenes natives Android-Dialogfenster. Verwenden Sie JS-gerenderte Overlay-Container innerhalb von `<OverlayProvider>` für die LIFO-Koordination.
- **Android `measureInWindow` gibt `null` zurück:** Stellen Sie sicher, dass die gemessene `<View>` `collapsable={false}` hat und beim Abschluss der Messung noch gemountet ist.

## 5. Kompositionsgrenzen: WebView vs. native Komponenten

`@zealakit/rn-foundation` bleibt anbieterneutral und schreibt keine UI-, Editor- oder Kalenderbibliotheken von Drittanbietern vor und bündelt diese auch nicht. Wählen Sie die Integrationsgrenze anhand der Laufzeitanforderungen des jeweiligen Screens:

- **Wann `./webview` (`+ ./webview-bootstrap` / `./webview-client`) kombinieren:** Nutzen Sie einen abgegrenzten WebView-Canvas, wenn exakte Web-CSS-Parität, umfangreiche Web-Editor-Plugins oder isolierte HTML/JS-Einbettungen erforderlich sind.
- **Wann native Editor-, Eingabe- oder Kalenderkomponenten kombinieren:** Nutzen Sie native UI-Komponenten, wenn ein Start ohne WebView-Kaltstart, native Textauswahl oder native Listenvirtualisierung wichtig ist, und kombinieren Sie sie mit den Primitiven von `@zealakit/rn-foundation`:
  - `./viewport` (`useViewportClass()`) für iPad-Split-View-/Slide-Over-Master-Detail-Layouts.
  - `./overlay` (`useOverlayLayer`) für **JS-gerenderte** Sheets, Drawer und Popover auf dem LIFO-Android-Back-Stack.
  - `./keyboard` (`useKeyboard({ enabled })`) zur Anpassung von Werkzeugleisten an die Software-Tastatur.
  - `./measure` (`useMeasure<View>()` mit `collapsable={false}`) für einmaliges Popover-Anchoring an statischen oder nicht scrollenden Triggern.
  - `./announcer` (`useAnnouncer()`) für über `delayMs` gebündelte Screenreader-Aktualisierungen sowie `./app-state` (`useAppStateTransition({ onForeground })`) für Statusaktualisierungen bei Rückkehr in den Vordergrund.

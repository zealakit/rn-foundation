# Guía de integración de @zealakit/rn-foundation

[English](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.en-US.md) | [Tiếng Việt](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.vi-VN.md) | [中文](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.zh-CN.md) | [Русский](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.ru-RU.md) | [Español](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.es-ES.md) | [日本語](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.ja-JP.md) | [ລາວ](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.lo-LA.md) | [Français](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.fr-FR.md) | [Deutsch](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.de-DE.md)

Esta guía explica cómo instalar, configurar y componer aplicaciones Expo (Managed/CNG) y React Native (`>= 0.79.0`) con `@zealakit/rn-foundation` (`1.0.0-beta.1`).

## 1. Instalación y requisitos de dependencias peer

```bash
pnpm add @zealakit/rn-foundation
```

- **Entorno mínimo de ejecución:** React Native `>= 0.79.0` (Expo SDK 53+ con `package.json` `exports` de Metro habilitado por defecto) y React `18.2+` o `19+`.
- **Dependencias peer opcionales:** `react`, `react-native` y `react-native-webview` son opcionales en `peerDependenciesMeta`. Instala `react-native-webview` solo en las aplicaciones que rendericen `<WebView>`.
- **Paquetes de lienzo web puro:** Las aplicaciones web cargadas dentro de un WebView solo necesitan `@zealakit/rn-foundation/webview-client` (cero importaciones de React / React Native).

## 2. Referencia de subrutas

| Subruta | Dependencias peer requeridas | Exportaciones principales |
| --- | --- | --- |
| `@zealakit/rn-foundation` | Ninguna | `VERSION`, `RnFoundationError`, `isRnFoundationError`, tipos compartidos y del puente |
| `@zealakit/rn-foundation/webview` | `react` | `createWebViewBridge`, `useWebViewBridge` |
| `@zealakit/rn-foundation/webview-bootstrap` | Ninguna | `WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT` |
| `@zealakit/rn-foundation/webview-client` | Ninguna | `createWebViewClient` |
| `@zealakit/rn-foundation/overlay` | `react`, `react-native` | `createOverlayStack`, `OverlayProvider`, `useOverlayStack`, `useOverlaySnapshot`, `useOverlayLayer`, `getBackgroundA11yProps` |
| `@zealakit/rn-foundation/keyboard` | `react`, `react-native` | `useKeyboard` |
| `@zealakit/rn-foundation/measure` | `react` | `measureInWindow`, `measureRelativeTo`, `measureInWindowSync`, `measureRelativeToSync`, `useMeasure` |
| `@zealakit/rn-foundation/viewport` | `react`, `react-native` | `DEFAULT_VIEWPORT_BREAKPOINTS`, `classifyViewport`, `useViewportClass` |
| `@zealakit/rn-foundation/announcer` | `react`, `react-native` | `createAnnouncer`, `useAnnouncer`, `useScreenReaderEnabled` |
| `@zealakit/rn-foundation/app-state` | `react`, `react-native` | `useAppState`, `useAppStateTransition` |

## 3. Recetas principales

### Host WebView + lienzo HTML local empaquetado

Usa `trust: { mode: "localHtml", lockNavigation: true }` para lienzos HTML locales empaquetados, o `trust: { mode: "https", allowedOrigins: ["https://editor.example.com"] }` para orígenes propios de confianza:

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

### Pila de overlays con React Navigation v7

Pasa `active={isFocused}` desde `useIsFocused()` de React Navigation a `<OverlayProvider>` para que las pantallas apiladas en segundo plano nunca intercepten las pulsaciones del botón físico atrás de Android:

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

### Anclaje de popover bajo demanda (`./measure`)

Añade siempre `collapsable={false}` en las vistas de Android que midas para que React Native no las aplane fuera de la jerarquía nativa de vistas:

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

### Diseño maestro-detalle para iPad Split View (`./viewport`)

```tsx
import { useViewportClass } from "@zealakit/rn-foundation/viewport";

export function WorkspaceLayout() {
  const { isExpanded, widthClass, aspect } = useViewportClass();
  // isExpanded === true when window width >= 840 (landscape iPad or full-width iPad)
  return isExpanded ? <TwoPaneView /> : <SinglePaneView />;
}
```

### Teclado, anunciador y transiciones de `AppState`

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

## 4. Resolución de problemas y consideraciones

- **Las llamadas al puente se rechazan con `BRIDGE_NOT_READY`:** `request()` y `emit()` fallan rápido antes de que el WebView complete su handshake `"ready"` ↔ `"ack"` (y tras `reset()` o una recarga). Espera a que cargue el WebView o dispara las acciones desde interacciones del usuario o manejadores de estado listo.
- **Las llamadas al puente se rechazan con `BRIDGE_DISPOSED`:** Ocurre al invocar un puente descartado o un puente administrado por un hook mientras está desmontado o suspendido.
- **Origen `http://` rechazado en desarrollo:** Establece `allowHttpInDev: true` en `trust` (sigue fallando de forma segura a `false` en compilaciones de producción donde `__DEV__ === false` o `NODE_ENV === "production"`).
- **El botón atrás de `<Modal>` en Android omite `./overlay`:** El componente `<Modal>` de React Native administra su propia ventana de diálogo nativa de Android. Usa contenedores de overlay renderizados en JS dentro de `<OverlayProvider>` para la coordinación LIFO.
- **`measureInWindow` en Android devuelve `null`:** Asegúrate de que el `<View>` medido tenga `collapsable={false}` y siga montado cuando finalice la medición.

## 5. Límites de composición: WebView frente a componentes nativos

`@zealakit/rn-foundation` se mantiene neutral respecto a proveedores y no prescribe ni incluye bibliotecas de UI, editores o calendarios de terceros. Elige el límite de integración según las necesidades de ejecución de la pantalla:

- **Cuándo combinar con `./webview` (`+ ./webview-bootstrap` / `./webview-client`):** usa un lienzo WebView acotado cuando se requiera paridad exacta de CSS web, plugins avanzados de editor web o incrustaciones HTML/JS aisladas.
- **Cuándo combinar con componentes nativos de editor, entrada o calendario:** usa componentes de UI nativos cuando importen un arranque sin latencia inicial de WebView, la selección de texto nativa o la virtualización nativa de listas, y compónlos con las primitivas de `@zealakit/rn-foundation`:
  - `./viewport` (`useViewportClass()`) para diseños maestro-detalle en iPad Split View / Slide Over.
  - `./overlay` (`useOverlayLayer`) para hojas, cajones y popovers **renderizados en JS** sobre la pila LIFO de retroceso en Android.
  - `./keyboard` (`useKeyboard({ enabled })`) para adaptar barras de herramientas al teclado en pantalla.
  - `./measure` (`useMeasure<View>()` con `collapsable={false}`) para anclaje puntual de popovers en disparadores estáticos o sin desplazamiento.
  - `./announcer` (`useAnnouncer()`) para actualizaciones del lector de pantalla agrupadas mediante `delayMs`, y `./app-state` (`useAppStateTransition({ onForeground })`) para refrescos de estado al volver a primer plano.

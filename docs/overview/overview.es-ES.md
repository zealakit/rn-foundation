# @zealakit/rn-foundation

[English](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.en-US.md) | [Tiếng Việt](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.vi-VN.md) | [中文](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.zh-CN.md) | [Русский](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.ru-RU.md) | [Español](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.es-ES.md) | [日本語](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.ja-JP.md) | [ລາວ](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.lo-LA.md) | [Français](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.fr-FR.md) | [Deutsch](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.de-DE.md)

![Zealakit RN Foundation cover](https://github.com/zealakit/rn-foundation/blob/main/assets/images/rn-foundation-cover.jpg?raw=true)

Base de tiempo de ejecución en TypeScript sin UI e independiente del sistema de estilos para aplicaciones Expo (Managed/CNG) y React Native (`>= 0.79.0`), además de un cliente WebView para navegador sin dependencias.

Estado: **`1.0.0-beta.1` — prelanzamiento beta; las APIs pueden cambiar hasta `1.0.0`.** Las especificaciones técnicas y decisiones de arquitectura se encuentran en [Specs](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/).

> **Nota**
> `@zealakit/rn-foundation` es la contraparte móvil/iPad de `@zealakit/ui-engine`. No es una biblioteca de componentes: no incluye componentes de UI, ningún framework de estilos (NativeWind/Tailwind), ni módulos nativos ni enlaces Rust FFI.

## Documentación y especificaciones

Comienza con la [Guía de integración](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.es-ES.md) y la [Agent Skill](https://github.com/zealakit/rn-foundation/blob/main/skills/rn-foundation.md). El contrato del protocolo de red para el puente WebView está especificado en [Protocol v1](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/protocol-v1/protocol-v1.en-US.md), y los contratos de los módulos se encuentran en [Foundation Spec](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/rn-foundation-spec/rn-foundation-spec.en-US.md).

## Instalación

```bash
pnpm add @zealakit/rn-foundation
```

Las tres dependencias peer (`react`, `react-native`, `react-native-webview`) están marcadas con `optional: true` en `peerDependenciesMeta`:

- Las aplicaciones Expo base sin `react-native-webview` se instalan y empaquetan sin advertencias de dependencias peer.
- Las aplicaciones web puras (como un lienzo aislado de editor de texto enriquecido) pueden importar `@zealakit/rn-foundation/webview-client` y `@zealakit/rn-foundation` sin instalar React ni React Native.

## Exportaciones de subrutas

Las subrutas están estrictamente aisladas (cero importaciones cruzadas entre subrutas, y la raíz `.` nunca arrastra `react-native` ni el script de arranque de WebView):

| Subruta | Propósito | Dependencias peer requeridas |
| --- | --- | --- |
| `@zealakit/rn-foundation` | `VERSION`, `RnFoundationError`, `isRnFoundationError`, tipos base compartidos y del protocolo del puente | Ninguna |
| `@zealakit/rn-foundation/webview` | Puente host estructural para RN WebView (`createWebViewBridge`, `useWebViewBridge`) | `react` |
| `@zealakit/rn-foundation/webview-bootstrap` | Script IIFE precompilado ES2019 (`WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT`) terminado en `; true;` | Ninguna |
| `@zealakit/rn-foundation/webview-client` | Cliente WebView para navegador sin dependencias (`createWebViewClient`) | Ninguna |
| `@zealakit/rn-foundation/overlay` | Fábrica explícita + `<OverlayProvider>`, pila LIFO de overlays JS y `BackHandler` dinámico | `react`, `react-native` |
| `@zealakit/rn-foundation/keyboard` | Estado normalizado del teclado en pantalla (`useKeyboard`) | `react`, `react-native` |
| `@zealakit/rn-foundation/measure` | `measureInWindow` orientado a Fabric, `measureRelativeTo`, helpers síncronos, `useMeasure` | `react` |
| `@zealakit/rn-foundation/viewport` | Clasificador de clase de ancho de ventana y relación de aspecto (`classifyViewport`, `useViewportClass`) | `react`, `react-native` |
| `@zealakit/rn-foundation/announcer` | Anunciador de accesibilidad con coalescencia y control de segundo plano (`createAnnouncer`, `useAnnouncer`, `useScreenReaderEnabled`) | `react`, `react-native` |
| `@zealakit/rn-foundation/app-state` | Hooks de `AppState` conscientes de transiciones (`useAppState`, `useAppStateTransition`) | `react`, `react-native` |

## Arquitectura y modelo de confianza

- **Propiedad explícita del estado:** Cada runtime con estado (`createOverlayStack`, `createWebViewBridge`, `createAnnouncer`) se crea explícitamente o pertenece a un Provider/hook de React — cero singletons mutables a nivel de módulo, lo que evita errores de Fast Refresh y problemas de estado dividido (split-brain) entre ESM y CJS.
- **Identidad de errores entre límites de módulos:** `RnFoundationError` utiliza una marca `Symbol.for("@zealakit/rn-foundation/error-brand")` y un `Symbol.hasInstance` personalizado, por lo que `err instanceof RnFoundationError` e `isRnFoundationError(err)` funcionan a través de límites ESM y CJS.
- **Política de confianza de WebView:** Los puentes host requieren una política `trust` explícita:
  - `mode: "https"` con listas exactas de orígenes permitidos (`scheme://host[:port]`, sin rutas ni comodines; `http://` se rechaza salvo que `allowHttpInDev: true` e `isDev()` sea `true`, fallando de forma segura a `false` en producción).
  - `mode: "localHtml"` con `baseUrl` o con `lockNavigation: true` (nunca ambos).
- **Salvaguardas del protocolo v1:** El filtrado canónico por prefijo (`protocol` + `channel`) y los límites de longitud en bytes UTF-8 se ejecutan antes de `JSON.parse`; todas las tramas RPC se aíslan mediante épocas monotónicas de `sessionId`; `request()` y `emit()` fallan rápido cuando el puente no está listo o fue descartado; `onDiagnostic` es estrictamente libre de payload.

## Resumen de la API

### Puente WebView (`./webview`, `./webview-bootstrap`, `./webview-client`)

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

Propaga `{...bridge.webViewProps}` (o `{...bridge.composeWebViewProps(extra)}`) sobre `<WebView>` y pasa `injectedJavaScriptBeforeContentLoaded={WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT}`.

### Pila de overlays (`./overlay`)

Coordina overlays renderizados en JS (hojas personalizadas, paneles laterales, popovers, menús contextuales) en una única pila LIFO. `BackHandler` se adjunta únicamente cuando `active && interceptingCount > 0` y vuelve a priorizarse en inserciones `n -> n + 1` para que los overlays permanezcan por encima de los listeners de React Navigation v7.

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

### Teclado (`./keyboard`), Medición (`./measure`), Viewport (`./viewport`), Anunciador (`./announcer`), Estado de la app (`./app-state`)

- **`useKeyboard({ enabled })`:** Rastrea `visible`, `phase` (`hidden | showing | shown | hiding`), `height`, `coordinates`, `duration` y `easing`, reconciliando el estado cuando `AppState` pasa a activo o cambia `Dimensions`.
- **`useMeasure<View>()`:** Prefiere `getBoundingClientRect()` síncrono en Fabric con respaldo mediante callback (`measureInWindow`), tiempo de espera por defecto de `250ms` que resuelve a `null` y cancelación automática al desmontar o al ser reemplazado por una nueva llamada.
- **`useViewportClass({ breakpoints })`:** Clasifica las dimensiones de la ventana en `compact | medium | expanded` (valores por defecto `600` / `840`) y `portrait | landscape | square` usando instantáneas precongeladas para redimensionamientos sin asignaciones de memoria.
- **`useAnnouncer()` y `useScreenReaderEnabled()`:** Agrupa los anuncios diferidos con prioridad al último recibido, los cancela al pasar a segundo plano o desmontar y protege `AccessibilityInfo.isScreenReaderEnabled()` frente a rechazos y condiciones de carrera de eventos.
- **`useAppState()` y `useAppStateTransition(options)`:** Distingue activaciones reales `background -> inactive -> active` / `background -> active` de parpadeos transitorios `active -> inactive -> active` en iOS sin renderizados adicionales.

## Límites de plataforma (fuera de alcance)

- **No** sobrescribe la interceptación nativa del botón atrás de Android de `<Modal>` en React Native ni las animaciones predictivas de retroceso de Android 14+.
- **No** proporciona animación de teclado fotograma a fotograma a 60fps en Android ni geometría de oclusión para el teclado flotante o dividido de iPadOS.
- **No** rastrea continuamente elementos en desplazamiento dentro de `ScrollView`/`FlatList`.
- **No** empaqueta editores o visores de dominio (`datagrid`, `quill`, `media`, `pdf`).

## Licencia

MIT

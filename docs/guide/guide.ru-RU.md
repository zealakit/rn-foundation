# Руководство по интеграции @zealakit/rn-foundation

[English](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.en-US.md) | [Tiếng Việt](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.vi-VN.md) | [中文](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.zh-CN.md) | [Русский](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.ru-RU.md) | [Español](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.es-ES.md) | [日本語](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.ja-JP.md) | [ລາວ](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.lo-LA.md) | [Français](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.fr-FR.md) | [Deutsch](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.de-DE.md)

В этом руководстве описано, как установить, настроить и использовать `@zealakit/rn-foundation` (`1.0.0-beta.1`) в приложениях Expo (Managed/CNG) и React Native (`>= 0.79.0`).

## 1. Установка и требования к peer-зависимостям

```bash
pnpm add @zealakit/rn-foundation
```

- **Минимальная среда выполнения:** React Native `>= 0.79.0` (Expo SDK 53+ с поддержкой `package.json` `exports` в Metro по умолчанию) и React `18.2+` или `19+`.
- **Опциональные peer-зависимости:** `react`, `react-native` и `react-native-webview` отмечены как необязательные в `peerDependenciesMeta`. Устанавливайте `react-native-webview` только в тех приложениях, где рендерится `<WebView>`.
- **Чисто веб-сборки холстов:** Веб-приложения, загружаемые внутри WebView, нуждаются только в `@zealakit/rn-foundation/webview-client` (нулевые импорты React / React Native).

## 2. Справочник по подпутям

| Подпуть | Обязательные peer-зависимости | Основные экспорты |
| --- | --- | --- |
| `@zealakit/rn-foundation` | Нет | `VERSION`, `RnFoundationError`, `isRnFoundationError`, общие типы и типы моста |
| `@zealakit/rn-foundation/webview` | `react` | `createWebViewBridge`, `useWebViewBridge` |
| `@zealakit/rn-foundation/webview-bootstrap` | Нет | `WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT` |
| `@zealakit/rn-foundation/webview-client` | Нет | `createWebViewClient` |
| `@zealakit/rn-foundation/overlay` | `react`, `react-native` | `createOverlayStack`, `OverlayProvider`, `useOverlayStack`, `useOverlaySnapshot`, `useOverlayLayer`, `getBackgroundA11yProps` |
| `@zealakit/rn-foundation/keyboard` | `react`, `react-native` | `useKeyboard` |
| `@zealakit/rn-foundation/measure` | `react` | `measureInWindow`, `measureRelativeTo`, `measureInWindowSync`, `measureRelativeToSync`, `useMeasure` |
| `@zealakit/rn-foundation/viewport` | `react`, `react-native` | `DEFAULT_VIEWPORT_BREAKPOINTS`, `classifyViewport`, `useViewportClass` |
| `@zealakit/rn-foundation/announcer` | `react`, `react-native` | `createAnnouncer`, `useAnnouncer`, `useScreenReaderEnabled` |
| `@zealakit/rn-foundation/app-state` | `react`, `react-native` | `useAppState`, `useAppStateTransition` |

## 3. Основные рецепты

### Хост WebView + встроенный локальный HTML-холст

Используйте `trust: { mode: "localHtml", lockNavigation: true }` для встроенных локальных HTML-холстов или `trust: { mode: "https", allowedOrigins: ["https://editor.example.com"] }` для доверенных собственных источников:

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

### Стек оверлеев с React Navigation v7

Передавайте `active={isFocused}` из `useIsFocused()` в React Navigation в `<OverlayProvider>`, чтобы экраны в фоновом стеке никогда не перехватывали аппаратную кнопку «Назад» на Android:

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

### Привязка поповера по запросу (`./measure`)

Всегда добавляйте `collapsable={false}` к измеряемым `<View>` на Android, чтобы React Native не схлопывал их из нативной иерархии представлений:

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

### Разделённый макет Master-Detail для iPad Split View (`./viewport`)

```tsx
import { useViewportClass } from "@zealakit/rn-foundation/viewport";

export function WorkspaceLayout() {
  const { isExpanded, widthClass, aspect } = useViewportClass();
  // isExpanded === true when window width >= 840 (landscape iPad or full-width iPad)
  return isExpanded ? <TwoPaneView /> : <SinglePaneView />;
}
```

### Клавиатура, диктор доступности и переходы `AppState`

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

## 4. Устранение неполадок и особенности

- **Вызовы моста отклоняются с `BRIDGE_NOT_READY`:** `request()` и `emit()` немедленно завершаются ошибкой до завершения рукопожатия `"ready"` ↔ `"ack"` в WebView (а также после `reset()` или перезагрузки). Дождитесь загрузки WebView или запускайте действия из пользовательских событий / обработчиков готовности.
- **Вызовы моста отклоняются с `BRIDGE_DISPOSED`:** Возникает при обращении к уничтоженному мосту или к мосту, принадлежащему хуку, во время размонтирования/приостановки.
- **Источник `http://` отклоняется в режиме разработки:** Установите `allowHttpInDev: true` в `trust` (в продакшен-сборках, где `__DEV__ === false` или `NODE_ENV === "production"`, параметр всё равно безопасно сбрасывается в `false`).
- **Кнопка «Назад» в Android `<Modal>` обходит `./overlay`:** Компонент `<Modal>` из React Native владеет отдельным нативным окном диалога Android. Для LIFO-координации используйте JS-контейнеры оверлеев внутри `<OverlayProvider>`.
- **На Android `measureInWindow` возвращает `null`:** Убедитесь, что у измеряемого `<View>` задано `collapsable={false}` и он всё ещё смонтирован на момент завершения измерения.

## 5. Границы композиции: WebView против нативных компонентов

`@zealakit/rn-foundation` придерживается нейтральности по отношению к поставщикам и не предписывает и не включает в комплект сторонние библиотеки UI, редакторов или календарей. Выбирайте границу интеграции исходя из требований среды выполнения экрана:

- **Когда использовать `./webview` (`+ ./webview-bootstrap` / `./webview-client`):** используйте изолированный холст WebView, когда требуется точное совпадение с веб-CSS, богатые веб-плагины редактора или изолированные HTML/JS-вставки.
- **Когда использовать нативные компоненты редактора, ввода или календаря:** используйте нативные UI-компоненты, когда важны отсутствие холодного старта WebView, нативное выделение текста или нативная виртуализация списков, и комбинируйте их с примитивами `@zealakit/rn-foundation`:
  - `./viewport` (`useViewportClass()`) для макетов master-detail в iPad Split View / Slide Over.
  - `./overlay` (`useOverlayLayer`) для **рендерящихся на JS** штор, боковых панелей и поповеров в LIFO-стеке кнопки «Назад» Android.
  - `./keyboard` (`useKeyboard({ enabled })`) для адаптации панели инструментов к экранной клавиатуре.
  - `./measure` (`useMeasure<View>()` с `collapsable={false}`) для однократного позиционирования поповера относительно статичных или не прокручиваемых триггеров.
  - `./announcer` (`useAnnouncer()`) для объединённых по `delayMs` обновлений скринридера и `./app-state` (`useAppStateTransition({ onForeground })`) для обновления состояния при выходе на передний план.

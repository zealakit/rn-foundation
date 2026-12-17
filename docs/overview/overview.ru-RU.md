# @zealakit/rn-foundation

[English](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.en-US.md) | [Tiếng Việt](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.vi-VN.md) | [中文](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.zh-CN.md) | [Русский](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.ru-RU.md) | [Español](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.es-ES.md) | [日本語](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.ja-JP.md) | [ລາວ](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.lo-LA.md) | [Français](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.fr-FR.md) | [Deutsch](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.de-DE.md)

![Zealakit RN Foundation cover](https://github.com/zealakit/rn-foundation/blob/main/assets/images/rn-foundation-cover.jpg?raw=true)

Не зависящая от UI и фреймворков стилизации TypeScript-основа времени выполнения для приложений Expo (Managed/CNG) и React Native (`>= 0.79.0`), а также браузерный WebView-клиент без зависимостей.

Статус: **`1.0.0-beta.1` — бета-предрелиз; API могут меняться до выхода `1.0.0`.** Технические спецификации и архитектурные решения находятся в [Specs](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/).

> **Примечание**
> `@zealakit/rn-foundation` — это мобильный/iPad-аналог `@zealakit/ui-engine`. Это не библиотека компонентов: пакет не поставляет UI-компоненты, фреймворк стилизации (NativeWind/Tailwind), нативные модули или привязки Rust FFI.

## Документация и спецификации

Начните с [Руководства по интеграции](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.ru-RU.md) и [Agent Skill](https://github.com/zealakit/rn-foundation/blob/main/skills/rn-foundation.md). Контракт сетевого протокола для WebView-моста описан в [Protocol v1](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/protocol-v1/protocol-v1.en-US.md), а контракты модулей — в [Foundation Spec](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/rn-foundation-spec/rn-foundation-spec.en-US.md).

## Установка

```bash
pnpm add @zealakit/rn-foundation
```

Все три peer-зависимости (`react`, `react-native`, `react-native-webview`) помечены как `optional: true` в `peerDependenciesMeta`:

- Базовые приложения Expo без `react-native-webview` устанавливаются и собираются без предупреждений о peer-зависимостях.
- Чисто веб-приложения (например, изолированный холст rich-text-редактора) могут импортировать `@zealakit/rn-foundation/webview-client` и `@zealakit/rn-foundation` без установки React или React Native.

## Экспорты подпутей

Подпути строго изолированы (нулевые перекрёстные импорты между подпутями, а корневой `.` никогда не подтягивает `react-native` или загрузочный скрипт WebView):

| Подпуть | Назначение | Обязательные peer-зависимости |
| --- | --- | --- |
| `@zealakit/rn-foundation` | `VERSION`, `RnFoundationError`, `isRnFoundationError`, общие базовые типы и типы протокола моста | Нет |
| `@zealakit/rn-foundation/webview` | Структурный хост-мост RN WebView (`createWebViewBridge`, `useWebViewBridge`) | `react` |
| `@zealakit/rn-foundation/webview-bootstrap` | Предкомпилированный ES2019 IIFE-скрипт (`WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT`), завершающийся на `; true;` | Нет |
| `@zealakit/rn-foundation/webview-client` | Браузерный WebView-клиент без зависимостей (`createWebViewClient`) | Нет |
| `@zealakit/rn-foundation/overlay` | Явная фабрика + `<OverlayProvider>`, LIFO-стек JS-оверлеев и динамический `BackHandler` | `react`, `react-native` |
| `@zealakit/rn-foundation/keyboard` | Нормализованное состояние экранной клавиатуры (`useKeyboard`) | `react`, `react-native` |
| `@zealakit/rn-foundation/measure` | Fabric-first `measureInWindow`, `measureRelativeTo`, синхронные хелперы, `useMeasure` | `react` |
| `@zealakit/rn-foundation/viewport` | Классификатор ширины окна и соотношения сторон (`classifyViewport`, `useViewportClass`) | `react`, `react-native` |
| `@zealakit/rn-foundation/announcer` | Агрегирующий диктор доступности с учётом фонового режима (`createAnnouncer`, `useAnnouncer`, `useScreenReaderEnabled`) | `react`, `react-native` |
| `@zealakit/rn-foundation/app-state` | Хуки `AppState` с отслеживанием переходов (`useAppState`, `useAppStateTransition`) | `react`, `react-native` |

## Архитектура и модель доверия

- **Явное владение состоянием:** Каждый runtime с состоянием (`createOverlayStack`, `createWebViewBridge`, `createAnnouncer`) создаётся явно или принадлежит React-провайдеру/хуку — никаких изменяемых синглтонов на уровне модулей, что предотвращает ошибки Fast Refresh и рассинхронизацию при двойной загрузке ESM/CJS.
- **Идентичность ошибок между границами модулей:** `RnFoundationError` использует маркер `Symbol.for("@zealakit/rn-foundation/error-brand")` и собственный `Symbol.hasInstance`, поэтому `err instanceof RnFoundationError` и `isRnFoundationError(err)` корректно работают через границы ESM и CJS.
- **Политика доверия WebView:** Хост-мосты требуют явной политики `trust`:
  - `mode: "https"` с точными списками разрешённых источников (`scheme://host[:port]`, без путей и подстановочных знаков; `http://` отклоняется, если только `allowHttpInDev: true` и `isDev()` возвращает `true`, с безопасным отказом в `false` в продакшене).
  - `mode: "localHtml"` либо с `baseUrl`, либо с `lockNavigation: true` (но никогда с обоими сразу).
- **Защитные механизмы протокола v1:** Каноническая фильтрация по префиксу (`protocol` + `channel`) и ограничение длины в байтах UTF-8 выполняются до `JSON.parse`; все RPC-фреймы изолируются монотонными эпохами `sessionId`; `request()` и `emit()` немедленно завершаются ошибкой, если мост не готов или уничтожен; `onDiagnostic` строго не содержит полезной нагрузки.

## Обзор API

### WebView-мост (`./webview`, `./webview-bootstrap`, `./webview-client`)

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

Передайте `{...bridge.webViewProps}` (или `{...bridge.composeWebViewProps(extra)}`) в `<WebView>` и укажите `injectedJavaScriptBeforeContentLoaded={WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT}`.

### Стек оверлеев (`./overlay`)

Координирует оверлеи, рендерящиеся в JS (кастомные шторки, выдвижные панели, поповеры, контекстные меню), в едином LIFO-стеке. `BackHandler` подключается только при `active && interceptingCount > 0` и переназначает приоритет при добавлениях `n -> n + 1`, чтобы оверлеи оставались выше обработчиков React Navigation v7.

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

### Клавиатура (`./keyboard`), Измерения (`./measure`), Вьюпорт (`./viewport`), Диктор (`./announcer`), Состояние приложения (`./app-state`)

- **`useKeyboard({ enabled })`:** Отслеживает `visible`, `phase` (`hidden | showing | shown | hiding`), `height`, `coordinates`, `duration` и `easing`, выполняя синхронизацию при переходе `AppState` в активное состояние и изменении `Dimensions`.
- **`useMeasure<View>()`:** Отдаёт предпочтение синхронному `getBoundingClientRect()` в Fabric с откатом к callback-варианту (`measureInWindow`), тайм-аутом по умолчанию `250ms`, возвращающим `null`, и автоматической отменой при размонтировании или замещении новым запросом.
- **`useViewportClass({ breakpoints })`:** Классифицирует размеры окна по `compact | medium | expanded` (по умолчанию `600` / `840`) и `portrait | landscape | square`, используя заранее замороженные снимки для тиков изменения размера без аллокаций.
- **`useAnnouncer()` и `useScreenReaderEnabled()`:** Объединяет отложенные объявления по принципу «последнее побеждает», отменяет их при уходе в фон или размонтировании и защищает `AccessibilityInfo.isScreenReaderEnabled()` от отклонённых промисов и гонок событий.
- **`useAppState()` и `useAppStateTransition(options)`:** Отличает реальные пробуждения `background -> inactive -> active` / `background -> active` от кратковременного мерцания iOS `active -> inactive -> active` без лишних перерендеров.

## Границы платформы (не входит в цели)

- **Не** переопределяет нативный перехват кнопки «Назад» на Android у `<Modal>` из React Native и предиктивные анимации возврата Android 14+.
- **Не** предоставляет покадровую анимацию клавиатуры на 60fps для Android и геометрию перекрытия плавающей/разделённой клавиатуры iPadOS.
- **Не** отслеживает непрерывно прокручиваемые элементы внутри `ScrollView`/`FlatList`.
- **Не** включает прикладные редакторы или просмотрщики (`datagrid`, `quill`, `media`, `pdf`).

## Лицензия

MIT

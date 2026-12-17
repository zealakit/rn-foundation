# Guide d'intégration @zealakit/rn-foundation

[English](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.en-US.md) | [Tiếng Việt](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.vi-VN.md) | [中文](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.zh-CN.md) | [Русский](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.ru-RU.md) | [Español](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.es-ES.md) | [日本語](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.ja-JP.md) | [ລາວ](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.lo-LA.md) | [Français](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.fr-FR.md) | [Deutsch](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.de-DE.md)

Ce guide explique comment installer, configurer et composer des applications Expo (Managed/CNG) et React Native (`>= 0.79.0`) avec `@zealakit/rn-foundation` (`1.0.0-beta.1`).

## 1. Installation et dépendances homologues

```bash
pnpm add @zealakit/rn-foundation
```

- **Environnement d'exécution minimal :** React Native `>= 0.79.0` (Expo SDK 53+ avec le champ `exports` de `package.json` activé par défaut dans Metro) et React `18.2+` ou `19+`.
- **Dépendances homologues optionnelles :** `react`, `react-native` et `react-native-webview` sont toutes optionnelles dans `peerDependenciesMeta`. N'installez `react-native-webview` que dans les applications qui rendent `<WebView>`.
- **Bundles de canevas purement web :** les applications web chargées dans une WebView n'ont besoin que de `@zealakit/rn-foundation/webview-client` (zéro import React / React Native).

## 2. Référence des sous-chemins

| Sous-chemin | Dépendances homologues requises | Exports principaux |
| --- | --- | --- |
| `@zealakit/rn-foundation` | Aucune | `VERSION`, `RnFoundationError`, `isRnFoundationError`, types partagés et de pont |
| `@zealakit/rn-foundation/webview` | `react` | `createWebViewBridge`, `useWebViewBridge` |
| `@zealakit/rn-foundation/webview-bootstrap` | Aucune | `WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT` |
| `@zealakit/rn-foundation/webview-client` | Aucune | `createWebViewClient` |
| `@zealakit/rn-foundation/overlay` | `react`, `react-native` | `createOverlayStack`, `OverlayProvider`, `useOverlayStack`, `useOverlaySnapshot`, `useOverlayLayer`, `getBackgroundA11yProps` |
| `@zealakit/rn-foundation/keyboard` | `react`, `react-native` | `useKeyboard` |
| `@zealakit/rn-foundation/measure` | `react` | `measureInWindow`, `measureRelativeTo`, `measureInWindowSync`, `measureRelativeToSync`, `useMeasure` |
| `@zealakit/rn-foundation/viewport` | `react`, `react-native` | `DEFAULT_VIEWPORT_BREAKPOINTS`, `classifyViewport`, `useViewportClass` |
| `@zealakit/rn-foundation/announcer` | `react`, `react-native` | `createAnnouncer`, `useAnnouncer`, `useScreenReaderEnabled` |
| `@zealakit/rn-foundation/app-state` | `react`, `react-native` | `useAppState`, `useAppStateTransition` |

## 3. Recettes essentielles

### Hôte WebView + canevas HTML embarqué

Utilisez `trust: { mode: "localHtml", lockNavigation: true }` pour les canevas HTML locaux embarqués, ou `trust: { mode: "https", allowedOrigins: ["https://editor.example.com"] }` pour les origines propriétaires de confiance :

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

### Pile d'overlays avec React Navigation v7

Passez `active={isFocused}` depuis `useIsFocused()` de React Navigation à `<OverlayProvider>` afin que les écrans empilés en arrière-plan n'interceptent jamais les appuis sur le bouton Retour matériel Android :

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

### Ancrage de popover à la demande (`./measure`)

Ajoutez toujours `collapsable={false}` sur les vues Android que vous mesurez afin que React Native ne les aplatisse pas hors de la hiérarchie de vues native :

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

### Disposition maître-détail iPad Split View (`./viewport`)

```tsx
import { useViewportClass } from "@zealakit/rn-foundation/viewport";

export function WorkspaceLayout() {
  const { isExpanded, widthClass, aspect } = useViewportClass();
  // isExpanded === true when window width >= 840 (landscape iPad or full-width iPad)
  return isExpanded ? <TwoPaneView /> : <SinglePaneView />;
}
```

### Clavier, annonceur et transitions AppState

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

## 4. Dépannage et points d'attention

- **Les appels au pont rejettent avec `BRIDGE_NOT_READY` :** `request()` et `emit()` échouent immédiatement avant que la WebView n'ait terminé sa poignée de main `"ready"` ↔ `"ack"` (ainsi qu'après `reset()` ou un rechargement). Attendez le chargement de la WebView ou déclenchez les actions depuis une interaction utilisateur ou des gestionnaires de disponibilité.
- **Les appels au pont rejettent avec `BRIDGE_DISPOSED` :** survient lors d'un appel à un pont libéré ou à un pont détenu par un hook alors que le composant est démonté ou suspendu.
- **Origine `http://` rejetée en développement :** définissez `allowHttpInDev: true` dans `trust` (la valeur retombe automatiquement à `false` en production lorsque `__DEV__ === false` ou `NODE_ENV === "production"`).
- **Le bouton Retour d'Android `<Modal>` contourne `./overlay` :** le `<Modal>` de React Native possède sa propre fenêtre de dialogue native Android. Utilisez des conteneurs d'overlay rendus en JS à l'intérieur d'`<OverlayProvider>` pour la coordination LIFO.
- **`measureInWindow` sur Android renvoie `null` :** vérifiez que la `<View>` mesurée possède `collapsable={false}` et qu'elle est toujours montée lorsque la mesure se termine.

## 5. Frontières de composition : WebView vs composants natifs

`@zealakit/rn-foundation` reste neutre vis-à-vis des fournisseurs et ne prescrit ni n'embarque de bibliothèques UI, d'éditeur ou de calendrier tierces. Choisissez la frontière d'intégration en fonction des besoins d'exécution de l'écran :

- **Quand associer `./webview` (`+ ./webview-bootstrap` / `./webview-client`) :** utilisez un canevas WebView cloisonné lorsqu'une parité CSS web exacte, des plugins d'éditeur web riches ou des intégrations HTML/JS isolées sont nécessaires.
- **Quand associer des composants natifs d'éditeur, de saisie ou de calendrier :** utilisez des composants UI natifs lorsqu'un démarrage sans latence initiale de WebView, la sélection de texte native ou la virtualisation native des listes sont essentiels, et composez-les avec les primitives de `@zealakit/rn-foundation` :
  - `./viewport` (`useViewportClass()`) pour les dispositions maître-détail iPad Split View / Slide Over.
  - `./overlay` (`useOverlayLayer`) pour les feuilles, tiroirs et popovers **rendus en JS** sur la pile de retour LIFO Android.
  - `./keyboard` (`useKeyboard({ enabled })`) pour l'adaptation de la barre d'outils au clavier logiciel.
  - `./measure` (`useMeasure<View>()` avec `collapsable={false}`) pour l'ancrage ponctuel de popovers sur des déclencheurs statiques ou non défilants.
  - `./announcer` (`useAnnouncer()`) pour les mises à jour de lecteur d'écran regroupées via `delayMs`, et `./app-state` (`useAppStateTransition({ onForeground })`) pour les rafraîchissements d'état au retour au premier plan.

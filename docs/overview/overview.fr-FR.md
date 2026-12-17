# @zealakit/rn-foundation

[English](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.en-US.md) | [Tiếng Việt](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.vi-VN.md) | [中文](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.zh-CN.md) | [Русский](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.ru-RU.md) | [Español](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.es-ES.md) | [日本語](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.ja-JP.md) | [ລາວ](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.lo-LA.md) | [Français](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.fr-FR.md) | [Deutsch](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.de-DE.md)

![Zealakit RN Foundation cover](https://github.com/zealakit/rn-foundation/blob/main/assets/images/rn-foundation-cover.jpg?raw=true)

Fondation d'exécution TypeScript sans interface utilisateur (zero-UI) et agnostique du style pour les applications Expo (Managed/CNG) et React Native (`>= 0.79.0`), accompagnée d'un client WebView navigateur sans dépendance.

Statut : **`1.0.0-beta.1` — préversion bêta ; les API peuvent évoluer jusqu'à la version `1.0.0`.** Les spécifications techniques et les décisions d'architecture se trouvent dans [Specs](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/).

> **Note**
> `@zealakit/rn-foundation` est le pendant mobile/iPad de `@zealakit/ui-engine`. Ce n'est pas une bibliothèque de composants : il n'embarque aucun composant UI, aucun framework de style (NativeWind/Tailwind) et aucun module natif ni binding Rust FFI.

## Documentation et spécifications

Commencez par le [Guide d'intégration](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.fr-FR.md) et l'[Agent Skill](https://github.com/zealakit/rn-foundation/blob/main/skills/rn-foundation.md). Le contrat du protocole filaire pour le pont WebView est spécifié dans [Protocol v1](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/protocol-v1/protocol-v1.en-US.md), et les contrats des modules se trouvent dans [Foundation Spec](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/rn-foundation-spec/rn-foundation-spec.en-US.md).

## Installation

```bash
pnpm add @zealakit/rn-foundation
```

Les trois dépendances homologues (`react`, `react-native`, `react-native-webview`) sont marquées `optional: true` dans `peerDependenciesMeta` :

- Les applications Expo de base sans `react-native-webview` s'installent et se compilent sans avertissement de dépendance homologue.
- Les applications purement web (comme un canevas d'éditeur de texte riche isolé) peuvent importer `@zealakit/rn-foundation/webview-client` et `@zealakit/rn-foundation` sans installer React ni React Native.

## Exports par sous-chemin

Les sous-chemins sont strictement isolés (aucun import croisé entre sous-chemins, et la racine `.` n'importe jamais `react-native` ni le script d'amorçage WebView) :

| Sous-chemin | Rôle | Dépendances homologues requises |
| --- | --- | --- |
| `@zealakit/rn-foundation` | `VERSION`, `RnFoundationError`, `isRnFoundationError`, types de base et de protocole de pont partagés | Aucune |
| `@zealakit/rn-foundation/webview` | Pont hôte WebView RN structurel (`createWebViewBridge`, `useWebViewBridge`) | `react` |
| `@zealakit/rn-foundation/webview-bootstrap` | Script IIFE ES2019 précompilé (`WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT`) se terminant par `; true;` | Aucune |
| `@zealakit/rn-foundation/webview-client` | Client WebView navigateur sans dépendance (`createWebViewClient`) | Aucune |
| `@zealakit/rn-foundation/overlay` | Fabrique explicite + `<OverlayProvider>`, pile d'overlays JS LIFO et `BackHandler` dynamique | `react`, `react-native` |
| `@zealakit/rn-foundation/keyboard` | État normalisé du clavier virtuel (`useKeyboard`) | `react`, `react-native` |
| `@zealakit/rn-foundation/measure` | `measureInWindow` et `measureRelativeTo` orientés Fabric, helpers synchrones, `useMeasure` | `react` |
| `@zealakit/rn-foundation/viewport` | Classificateur de classe de largeur et d'orientation de fenêtre (`classifyViewport`, `useViewportClass`) | `react`, `react-native` |
| `@zealakit/rn-foundation/announcer` | Annonceur coalescé sensible à l'arrière-plan (`createAnnouncer`, `useAnnouncer`, `useScreenReaderEnabled`) | `react`, `react-native` |
| `@zealakit/rn-foundation/app-state` | Hooks `AppState` sensibles aux transitions (`useAppState`, `useAppStateTransition`) | `react`, `react-native` |

## Architecture et modèle de confiance

- **Propriété explicite de l'état :** chaque runtime avec état (`createOverlayStack`, `createWebViewBridge`, `createAnnouncer`) est créé explicitement ou détenu par un Provider/hook React — zéro singleton mutable au niveau du module, ce qui évite les bugs de Fast Refresh et de split-brain liés à la coexistence ESM/CJS.
- **Identité d'erreur inter-frontières :** `RnFoundationError` utilise une marque `Symbol.for("@zealakit/rn-foundation/error-brand")` et un `Symbol.hasInstance` personnalisé, afin que `err instanceof RnFoundationError` et `isRnFoundationError(err)` fonctionnent à travers les frontières ESM et CJS.
- **Politique de confiance WebView :** les ponts hôtes exigent une politique `trust` explicite :
  - `mode: "https"` avec listes d'origines autorisées exactes (`scheme://host[:port]`, sans chemins ni jokers ; `http://` est rejeté sauf si `allowHttpInDev: true` et `isDev()` vaut `true`, avec repli sécurisé à `false` en production).
  - `mode: "localHtml"` avec soit `baseUrl`, soit `lockNavigation: true` (jamais les deux).
- **Garde-fous du protocole filaire v1 :** le filtrage par préfixe canonique (`protocol` + `channel`) et les limites de taille en octets UTF-8 s'exécutent avant `JSON.parse` ; toutes les trames RPC sont cloisonnées par des époques `sessionId` monotones ; `request()` et `emit()` échouent immédiatement lorsque le pont n'est pas prêt ou qu'il est libéré ; `onDiagnostic` est strictement dépourvu de charge utile.

## Aperçu des API

### Pont WebView (`./webview`, `./webview-bootstrap`, `./webview-client`)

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

Déployez `{...bridge.webViewProps}` (ou `{...bridge.composeWebViewProps(extra)}`) sur `<WebView>` et passez `injectedJavaScriptBeforeContentLoaded={WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT}`.

### Pile d'overlays (`./overlay`)

Coordonne les overlays rendus en JS (feuilles personnalisées, tiroirs, popovers, menus contextuels) dans une unique pile LIFO. `BackHandler` ne s'attache que lorsque `active && interceptingCount > 0` et réajuste sa priorité lors des empilements `n -> n + 1` afin que les overlays restent au-dessus des écouteurs de React Navigation v7.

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

### Clavier (`./keyboard`), Mesure (`./measure`), Viewport (`./viewport`), Annonceur (`./announcer`), AppState (`./app-state`)

- **`useKeyboard({ enabled })` :** suit `visible`, `phase` (`hidden | showing | shown | hiding`), `height`, `coordinates`, `duration` et `easing`, en se réconciliant lors du retour actif d'`AppState` et des changements de `Dimensions`.
- **`useMeasure<View>()` :** privilégie `getBoundingClientRect()` synchrone de Fabric avec repli par callback (`measureInWindow`), un délai d'expiration par défaut de `250ms` résolvant à `null`, et une annulation automatique au démontage ou au remplacement.
- **`useViewportClass({ breakpoints })` :** classe les dimensions de la fenêtre en `compact | medium | expanded` (seuils par défaut `600` / `840`) et `portrait | landscape | square` à l'aide de snapshots pré-figés pour des ticks de redimensionnement sans allocation.
- **`useAnnouncer()` et `useScreenReaderEnabled()` :** fusionne les annonces différées selon la règle du dernier gagnant, annule lors du passage en arrière-plan ou du démontage, et protège `AccessibilityInfo.isScreenReaderEnabled()` contre les rejets et les conditions de concurrence d'événements.
- **`useAppState()` et `useAppStateTransition(options)` :** distingue les véritables réveils `background -> inactive -> active` / `background -> active` du scintillement transitoire iOS `active -> inactive -> active`, sans aucun rendu supplémentaire.

## Limites de plateforme (hors périmètre)

- Ne remplace **pas** l'interception native du bouton Retour Android de `<Modal>` dans React Native ni les animations de retour prédictif d'Android 14+.
- Ne fournit **pas** d'animation de clavier Android image par image à 60 fps ni la géométrie d'occlusion des claviers flottants/scindés sur iPadOS.
- Ne suit **pas** en continu les éléments défilants dans `ScrollView`/`FlatList`.
- N'embarque **pas** d'éditeurs ou de visionneuses métier (`datagrid`, `quill`, `media`, `pdf`).

## Licence

MIT

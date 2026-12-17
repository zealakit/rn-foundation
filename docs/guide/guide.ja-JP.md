# @zealakit/rn-foundation 統合ガイド

[English](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.en-US.md) | [Tiếng Việt](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.vi-VN.md) | [中文](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.zh-CN.md) | [Русский](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.ru-RU.md) | [Español](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.es-ES.md) | [日本語](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.ja-JP.md) | [ລາວ](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.lo-LA.md) | [Français](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.fr-FR.md) | [Deutsch](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.de-DE.md)

このガイドでは、Expo（Managed/CNG）および React Native（`>= 0.79.0`）アプリケーションに `@zealakit/rn-foundation`（`1.0.0-beta.1`）をインストール、設定、組み込む方法を説明します。

## 1. インストールと Peer 依存関係の要件

```bash
pnpm add @zealakit/rn-foundation
```

- **最小ランタイム:** React Native `>= 0.79.0`（Metro の `package.json` `exports` がデフォルトで有効な Expo SDK 53+）および React `18.2+` または `19+`。
- **オプションの Peer 依存関係:** `react`、`react-native`、`react-native-webview` はすべて `peerDependenciesMeta` でオプション扱いとなっています。`react-native-webview` は `<WebView>` を描画するアプリにのみインストールしてください。
- **純粋な Web キャンバスバンドル:** WebView 内に読み込まれる Web アプリでは `@zealakit/rn-foundation/webview-client` のみが必要です（React / React Native のインポートはゼロ）。

## 2. サブパスリファレンス

| サブパス | 必須 Peer 依存関係 | 主なエクスポート |
| --- | --- | --- |
| `@zealakit/rn-foundation` | なし | `VERSION`, `RnFoundationError`, `isRnFoundationError`, 共通型・ブリッジ型 |
| `@zealakit/rn-foundation/webview` | `react` | `createWebViewBridge`, `useWebViewBridge` |
| `@zealakit/rn-foundation/webview-bootstrap` | なし | `WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT` |
| `@zealakit/rn-foundation/webview-client` | なし | `createWebViewClient` |
| `@zealakit/rn-foundation/overlay` | `react`, `react-native` | `createOverlayStack`, `OverlayProvider`, `useOverlayStack`, `useOverlaySnapshot`, `useOverlayLayer`, `getBackgroundA11yProps` |
| `@zealakit/rn-foundation/keyboard` | `react`, `react-native` | `useKeyboard` |
| `@zealakit/rn-foundation/measure` | `react` | `measureInWindow`, `measureRelativeTo`, `measureInWindowSync`, `measureRelativeToSync`, `useMeasure` |
| `@zealakit/rn-foundation/viewport` | `react`, `react-native` | `DEFAULT_VIEWPORT_BREAKPOINTS`, `classifyViewport`, `useViewportClass` |
| `@zealakit/rn-foundation/announcer` | `react`, `react-native` | `createAnnouncer`, `useAnnouncer`, `useScreenReaderEnabled` |
| `@zealakit/rn-foundation/app-state` | `react`, `react-native` | `useAppState`, `useAppStateTransition` |

## 3. コアレシピ

### WebView ホスト + バンドル済み HTML キャンバス

バンドル済みのローカル HTML キャンバスには `trust: { mode: "localHtml", lockNavigation: true }` を使用し、信頼できるファーストパーティオリジンには `trust: { mode: "https", allowedOrigins: ["https://editor.example.com"] }` を使用します。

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

### React Navigation v7 とのオーバーレイスタック連携

React Navigation の `useIsFocused()` から取得した `active={isFocused}` を `<OverlayProvider>` に渡すことで、背面にスタックされた画面が Android のハードウェア戻るボタンを横取りしないようにします。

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

### オンデマンドのポップオーバーアンカー計測（`./measure`）

Android で計測対象とする View には必ず `collapsable={false}` を指定し、React Native によってネイティブのビュー階層からフラット化（省略）されないようにしてください。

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

### iPad Split View マスター・ディテールレイアウト（`./viewport`）

```tsx
import { useViewportClass } from "@zealakit/rn-foundation/viewport";

export function WorkspaceLayout() {
  const { isExpanded, widthClass, aspect } = useViewportClass();
  // isExpanded === true when window width >= 840 (landscape iPad or full-width iPad)
  return isExpanded ? <TwoPaneView /> : <SinglePaneView />;
}
```

### Keyboard・Announcer・AppState 遷移の組み合わせ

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

## 4. トラブルシューティングと注意点

- **ブリッジ呼び出しが `BRIDGE_NOT_READY` でリジェクトされる:** `request()` および `emit()` は、WebView が `"ready"` ↔ `"ack"` ハンドシェイクを完了する前（および `reset()` やリロード後）に呼び出すと即座に失敗します。WebView の読み込み完了を待つか、ユーザー操作や ready ハンドラからアクションを発火してください。
- **ブリッジ呼び出しが `BRIDGE_DISPOSED` でリジェクトされる:** 破棄済みのブリッジ、またはアンマウント / サスペンド状態のフック所有ブリッジを呼び出した場合に発生します。
- **開発環境で `http://` オリジンが拒否される:** `trust` に `allowHttpInDev: true` を設定してください（`__DEV__ === false` または `NODE_ENV === "production"` の本番ビルドでは引き続き `false` にフェイルクローズされます）。
- **Android の `<Modal>` で戻るボタンが `./overlay` をバイパスする:** React Native の `<Modal>` は独自の Android ネイティブダイアログウィンドウを所有します。LIFO スタックによる統制を行うには、`<OverlayProvider>` 内に JS で描画するオーバーレイコンテナを使用してください。
- **Android で `measureInWindow` が `null` を返す:** 計測対象の `<View>` に `collapsable={false}` が指定されており、計測完了時点でもマウントされたままであることを確認してください。

## 5. 構成境界：WebView とネイティブコンポーネント

`@zealakit/rn-foundation` はベンダー中立を維持しており、サードパーティ製の UI、エディター、またはカレンダーライブラリを指定したり同梱したりしません。画面のランタイム要件に応じて統合境界を選択してください。

- **`./webview`（`+ ./webview-bootstrap` / `./webview-client`）を組み合わせる場合：** 正確な Web CSS の互換性、高機能な Web エディタープラグイン、または分離された HTML/JS 埋め込みが必要な場合は、スコープを限定した WebView キャンバスを使用します。
- **ネイティブのエディター、入力、またはカレンダーコンポーネントを組み合わせる場合：** WebView のコールドスタートなしでの起動、ネイティブのテキスト選択、またはネイティブのリスト仮想化が重要な場合はネイティブ UI コンポーネントを使用し、`@zealakit/rn-foundation` のプリミティブと組み合わせて構成します。
  - `./viewport`（`useViewportClass()`）: iPad Split View / Slide Over のマスター・ディテールレイアウト向け。
  - `./overlay`（`useOverlayLayer`）: Android の LIFO バックスタック上で **JS レンダリング**されるシート、ドロワー、ポップオーバー向け。
  - `./keyboard`（`useKeyboard({ enabled })`）: ソフトウェアキーボードに合わせたツールバーの適応向け。
  - `./measure`（`collapsable={false}` を指定した `useMeasure<View>()`）: 静的またはスクロールしないトリガー上での単発ポップオーバーアンカリング向け。
  - `./announcer`（`useAnnouncer()`）: `delayMs` で集約されたスクリーンリーダー更新向け、および `./app-state`（`useAppStateTransition({ onForeground })`）: フォアグラウンド復帰時の状態リフレッシュ向け。

# @zealakit/rn-foundation

[English](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.en-US.md) | [Tiếng Việt](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.vi-VN.md) | [中文](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.zh-CN.md) | [Русский](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.ru-RU.md) | [Español](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.es-ES.md) | [日本語](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.ja-JP.md) | [ລາວ](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.lo-LA.md) | [Français](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.fr-FR.md) | [Deutsch](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.de-DE.md)

![Zealakit RN Foundation cover](https://github.com/zealakit/rn-foundation/blob/main/assets/images/rn-foundation-cover.jpg?raw=true)

Expo（Managed/CNG）および React Native（`>= 0.79.0`）アプリケーション向けの、UI 非搭載・スタイリング非依存の TypeScript ランタイム基盤と、依存関係ゼロのブラウザ向け WebView クライアントです。

ステータス: **`1.0.0-beta.1` — ベータ版プレリリース。`1.0.0` までは API が変更される可能性があります。** 技術仕様およびアーキテクチャ設計の意思決定は [Specs](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/) に記載されています。

> **Note**
> `@zealakit/rn-foundation` は、`@zealakit/ui-engine` のモバイル / iPad 向けカウンターパートです。コンポーネントライブラリではなく、UI コンポーネント、スタイリングフレームワーク（NativeWind / Tailwind）、ネイティブモジュール、Rust FFI バインディングは一切含みません。

## ドキュメントと仕様

まずは[統合ガイド](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.ja-JP.md)および [Agent Skill](https://github.com/zealakit/rn-foundation/blob/main/skills/rn-foundation.md) をご覧ください。WebView ブリッジのワイヤプロトコル契約は [Protocol v1](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/protocol-v1/protocol-v1.en-US.md) に、各モジュールの契約は [Foundation Spec](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/rn-foundation-spec/rn-foundation-spec.en-US.md) に定義されています。

## インストール

```bash
pnpm add @zealakit/rn-foundation
```

3 つの peerDependencies（`react`、`react-native`、`react-native-webview`）はすべて `peerDependenciesMeta` で `optional: true` として指定されています。

- `react-native-webview` を使用しない基本的な Expo アプリでも、peer 依存関係の警告なしでインストールおよびバンドルできます。
- 純粋な Web アプリ（スコープ化されたリッチテキストエディタキャンバスなど）では、React や React Native をインストールすることなく `@zealakit/rn-foundation/webview-client` および `@zealakit/rn-foundation` をインポートできます。

## サブパスエクスポート

サブパスは厳格に分離されています（サブパス間の相互インポートはゼロであり、ルート `.` が `react-native` や WebView ブートストラップスクリプトを引き込むことはありません）。

| サブパス | 用途 | 必須 Peer 依存関係 |
| --- | --- | --- |
| `@zealakit/rn-foundation` | `VERSION`、`RnFoundationError`、`isRnFoundationError`、共通の基本型およびブリッジプロトコル型 | なし |
| `@zealakit/rn-foundation/webview` | 構造化 RN WebView ホストブリッジ（`createWebViewBridge`、`useWebViewBridge`） | `react` |
| `@zealakit/rn-foundation/webview-bootstrap` | 末尾が `; true;` のプリコンパイル済み ES2019 IIFE スクリプト（`WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT`） | なし |
| `@zealakit/rn-foundation/webview-client` | 依存関係ゼロのブラウザ向け WebView クライアント（`createWebViewClient`） | なし |
| `@zealakit/rn-foundation/overlay` | 明示的ファクトリ + `<OverlayProvider>` LIFO JS オーバーレイスタックおよび動的 `BackHandler` | `react`, `react-native` |
| `@zealakit/rn-foundation/keyboard` | 正規化されたソフトウェアキーボード状態（`useKeyboard`） | `react`, `react-native` |
| `@zealakit/rn-foundation/measure` | Fabric ファーストの `measureInWindow`、`measureRelativeTo`、同期ヘルパー、`useMeasure` | `react` |
| `@zealakit/rn-foundation/viewport` | ウィンドウ幅クラスおよびアスペクト比分類器（`classifyViewport`、`useViewportClass`） | `react`, `react-native` |
| `@zealakit/rn-foundation/announcer` | バックグラウンド対応・統合型アナウンサー（`createAnnouncer`、`useAnnouncer`、`useScreenReaderEnabled`） | `react`, `react-native` |
| `@zealakit/rn-foundation/app-state` | 遷移認識型 `AppState` フック（`useAppState`、`useAppStateTransition`） | `react`, `react-native` |

## アーキテクチャと信頼モデル

- **明示的な状態所有権:** 状態を持つすべてのランタイム（`createOverlayStack`、`createWebViewBridge`、`createAnnouncer`）は明示的に生成するか、React の Provider / フックによって所有されます。モジュールレベルの可変シングルトンを排除することで、Fast Refresh や ESM/CJS デュアルバンドルによるスプリットブレインバグを防止します。
- **境界を越えるエラー識別:** `RnFoundationError` は `Symbol.for("@zealakit/rn-foundation/error-brand")` ブランドとカスタム `Symbol.hasInstance` を使用しており、ESM と CJS の境界を越えても `err instanceof RnFoundationError` および `isRnFoundationError(err)` が正しく動作します。
- **WebView 信頼ポリシー:** ホストブリッジには明示的な `trust` ポリシーの指定が必要です。
  - `mode: "https"`: 完全一致のオリジン許可リスト（`scheme://host[:port]`。パスやワイルドカードは不可）。`http://` は `allowHttpInDev: true` かつ `isDev()` が `true` の場合を除き拒否され、本番環境では安全側（`false`）にフェイルクローズします。
  - `mode: "localHtml"`: `baseUrl` または `lockNavigation: true` のいずれか一方を指定します（両方の同時指定は不可）。
- **ワイヤプロトコル v1 の保護機能:** `JSON.parse` を実行する前に、正規プレフィックスフィルタリング（`protocol` + `channel`）および UTF-8 バイト長上限チェックを実施します。すべての RPC フレームは単調増加する `sessionId` エポックによってフェンス保護されます。`request()` と `emit()` は未準備または破棄済みの場合に即座に失敗（fail fast）し、`onDiagnostic` は厳密にペイロードを含まないテレメトリのみを通知します。

## API 概要

### WebView ブリッジ（`./webview`、`./webview-bootstrap`、`./webview-client`）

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

`{...bridge.webViewProps}`（または `{...bridge.composeWebViewProps(extra)}`）を `<WebView>` にスプレッドし、`injectedJavaScriptBeforeContentLoaded={WEBVIEW_CLIENT_BOOTSTRAP_SCRIPT}` を渡します。

### オーバーレイスタック（`./overlay`）

JS で描画されるオーバーレイ（カスタムシート、ドロワー、ポップオーバー、コンテキストメニューなど）を単一の LIFO スタックで統制します。`BackHandler` は `active && interceptingCount > 0` の場合のみ登録され、`n -> n + 1` のプッシュ時に優先度を再設定することで、React Navigation v7 のリスナーより上位に維持されます。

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

### Keyboard（`./keyboard`）、Measure（`./measure`）、Viewport（`./viewport`）、Announcer（`./announcer`）、AppState（`./app-state`）

- **`useKeyboard({ enabled })`:** `visible`、`phase`（`hidden | showing | shown | hiding`）、`height`、`coordinates`、`duration`、`easing` を追跡し、`AppState` のアクティブ化および `Dimensions` 変更時に状態を整合させます。
- **`useMeasure<View>()`:** Fabric の同期 `getBoundingClientRect()` を優先し、コールバックフォールバック（`measureInWindow`）、`null` を返すデフォルト `250ms` タイムアウト、およびアンマウント / 後続計測による自動キャンセルを備えています。
- **`useViewportClass({ breakpoints })`:** ウィンドウ寸法を `compact | medium | expanded`（デフォルト閾値 `600` / `840`）および `portrait | landscape | square` に分類します。事前にフリーズされたスナップショットを用いることで、リサイズ時のアロケーションをゼロに抑えます。
- **`useAnnouncer()` & `useScreenReaderEnabled()`:** 遅延アナウンスを後勝ち（latest-wins）で統合し、バックグラウンド遷移やアンマウント時にキャンセルします。また、`AccessibilityInfo.isScreenReaderEnabled()` の拒否（rejection）やイベント競合から安全に保護します。
- **`useAppState()` & `useAppStateTransition(options)`:** 本来の `background -> inactive -> active` / `background -> active` 復帰と、iOS 特有の一時的な `active -> inactive -> active` ちらつきを余分な再レンダーなしで判別します。

## プラットフォームの境界（非対象範囲）

- React Native の `<Modal>` による Android ネイティブの戻る操作の横取りや、Android 14 以降の予測型戻る（predictive back）アニメーションは上書き**しません**。
- Android の 60fps フレーム単位キーボードアニメーションや、iPadOS のフローティング / 分割キーボードの遮蔽ジオメトリは提供**しません**。
- `ScrollView` / `FlatList` 内のスクロール中要素を継続的に追跡することは**しません**。
- ドメイン固有のエディタやビューア（`datagrid`、`quill`、`media`、`pdf`）はバンドル**しません**。

## ライセンス

MIT

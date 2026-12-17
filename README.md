# @zealakit/rn-foundation

![Zealakit RN Foundation cover](https://github.com/zealakit/rn-foundation/blob/main/assets/images/rn-foundation-cover.jpg?raw=true)

[English](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.en-US.md) · [Tiếng Việt](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.vi-VN.md) · [中文](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.zh-CN.md) · [Русский](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.ru-RU.md) · [Español](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.es-ES.md) · [日本語](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.ja-JP.md) · [ລາວ](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.lo-LA.md) · [Français](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.fr-FR.md) · [Deutsch](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.de-DE.md)

Zero-UI, styling-agnostic TypeScript runtime foundation for Expo (Managed/CNG) and React Native (`>= 0.79.0`) applications, plus a zero-dependency browser WebView client.

Status: **`1.0.0-beta.1` — beta pre-release; APIs may change until `1.0.0`.**

> **Note**
> `@zealakit/rn-foundation` is a shared non-UI runtime and platform foundation layer for React Native and iPad/mobile apps (the mobile counterpart to `@zealakit/ui-engine`). It ships no UI components, no styling runtime, and no native modules. All three peer dependencies (`react`, `react-native`, `react-native-webview`) are optional in `peerDependenciesMeta`.

## Highlights

- **Typed WebView Bridge (`./webview`, `./webview-bootstrap`, `./webview-client`):** Origin-allowlisted, UTF-8 byte-capped, session-fenced bidirectional RPC & events between React Native and bundled or first-party WebView canvases, including a pre-compiled ES2019 bootstrap script ending in `; true;`.
- **LIFO JS Overlay Stack (`./overlay`):** Explicit factory + `<OverlayProvider>` stack coordinating nested JS overlays with dynamic `BackHandler` attachment (zero listeners when idle) and React Navigation v7 compatibility.
- **Mobile & iPad Runtime Primitives:** Normalized software keyboard state (`./keyboard`), Fabric-first layout measurement (`./measure`), window width-class & aspect breakpoints (`./viewport`), coalesced background-aware accessibility announcer (`./announcer`), and iOS-safe foreground/background transitions (`./app-state`).
- **Zero-Bloat Subpaths:** Zero runtime dependencies, strict subpath isolation, dual ESM + CJS `tsc` output, and cross-format `RnFoundationError` identity via `Symbol.for`.

## Quick Install

```bash
pnpm add @zealakit/rn-foundation
```

## Guides & Specs

- [Overview & API Reference](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.en-US.md)
- [Integration Guide](https://github.com/zealakit/rn-foundation/blob/main/docs/guide/guide.en-US.md)
- [Agent Skill](https://github.com/zealakit/rn-foundation/blob/main/skills/rn-foundation.md)
- [Technical Specs](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/README.md) ([Protocol v1](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/protocol-v1/protocol-v1.en-US.md), [Foundation Spec](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/rn-foundation-spec/rn-foundation-spec.en-US.md), [Decisions](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/decisions/decisions.en-US.md), [BRD](https://github.com/zealakit/rn-foundation/blob/main/docs/specs/brd/brd.en-US.md))

---

### 👉 [Read full documentation](https://github.com/zealakit/rn-foundation/blob/main/docs/overview/overview.en-US.md)

---

## License

MIT

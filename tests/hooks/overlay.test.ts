import assert from "node:assert/strict";
import React from "react";
import { beforeEach, describe, it } from "node:test";
import {
  OverlayProvider,
  createOverlayStack,
  useOverlayLayer,
  useOverlaySnapshot,
  useOverlayStack,
} from "../../src/overlay/index.js";
import { isRnFoundationError } from "../../src/index.js";
import { __mockRn } from "../mocks/react-native.js";
import { renderElement, renderHook } from "../helpers/render-hook.js";

describe("./overlay React hooks & <OverlayProvider>", () => {
  beforeEach(() => {
    __mockRn.reset();
  });

  it("[O1] [O4] [O7] [O9] supports StrictMode remount, external stack precedence, inactive layers, and MISSING_PROVIDER", async () => {
    await assert.rejects(
      async () => {
        await renderHook(() => useOverlayStack());
      },
      (err: unknown) => isRnFoundationError(err) && err.code === "MISSING_PROVIDER",
    );

    let layerState: { isTopmost: boolean; depth: number } = { isTopmost: false, depth: -1 };
    let snapActive = false;

    function LayerProbe({ active }: { active: boolean }) {
      layerState = useOverlayLayer({ label: "sheet", active });
      snapActive = useOverlaySnapshot().active;
      return null;
    }

    const view = await renderElement(
      React.createElement(
        OverlayProvider,
        { active: true },
        React.createElement(LayerProbe, { active: true }),
      ),
      true,
    );

    assert.deepEqual(layerState, { isTopmost: true, depth: 0 });
    assert.equal(snapActive, true);
    assert.equal(__mockRn.getBackListenerCount(), 1);

    await view.rerender(
      React.createElement(
        OverlayProvider,
        { active: true },
        React.createElement(LayerProbe, { active: false }),
      ),
    );
    assert.deepEqual(layerState, { isTopmost: false, depth: -1 });
    assert.equal(__mockRn.getBackListenerCount(), 0);

    await view.unmount();
    assert.equal(__mockRn.getBackListenerCount(), 0);

    // O7: external stack without active prop leaves active state untouched
    const extStack = createOverlayStack({ active: false });
    const extView = await renderElement(
      React.createElement(
        OverlayProvider,
        { stack: extStack },
        React.createElement(LayerProbe, { active: true }),
      ),
    );
    assert.equal(extStack.getSnapshot().active, false);
    assert.equal(__mockRn.getBackListenerCount(), 0);
    await extView.unmount();

    // O7: external stack with active prop syncs & setActive(false -> true) restores interception
    const syncedView = await renderElement(
      React.createElement(
        OverlayProvider,
        { stack: extStack, active: false },
        React.createElement(LayerProbe, { active: true }),
      ),
    );
    assert.equal(extStack.getSnapshot().active, false);
    assert.equal(__mockRn.getBackListenerCount(), 0);
    await syncedView.rerender(
      React.createElement(
        OverlayProvider,
        { stack: extStack, active: true },
        React.createElement(LayerProbe, { active: true }),
      ),
    );
    assert.equal(extStack.getSnapshot().active, true);
    assert.equal(__mockRn.getBackListenerCount(), 1);
    await syncedView.unmount();
    extStack.dispose();

    // B1 / O8 / O9: inline onRequestDismiss & clearing optional props does not loop or re-render unnecessarily
    let renderCount = 0;
    let dismissCount = 0;
    let observedSnapshotModal = false;

    function InlineDismissProbe({ modal }: { modal?: boolean }) {
      renderCount += 1;
      const snap = useOverlaySnapshot();
      observedSnapshotModal = snap.hasModalOverlay;
      useOverlayLayer({
        label: "dialog",
        ...(modal !== undefined ? { modal } : {}),
        onRequestDismiss: () => {
          dismissCount += 1;
        },
      });
      return null;
    }

    const loopView = await renderElement(
      React.createElement(
        OverlayProvider,
        null,
        React.createElement(InlineDismissProbe, { modal: true }),
      ),
    );
    const rendersAfterMount = renderCount;
    assert.equal(rendersAfterMount <= 3, true);
    assert.equal(observedSnapshotModal, true);

    await loopView.rerender(
      React.createElement(OverlayProvider, null, React.createElement(InlineDismissProbe, {})),
    );
    assert.equal(observedSnapshotModal, false);
    assert.equal(__mockRn.triggerHardwareBack(), true);
    assert.equal(dismissCount, 1);
    await loopView.unmount();
  });
});

import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { createOverlayStack, getBackgroundA11yProps } from "../../src/overlay/index.js";
import { __mockRn } from "../mocks/react-native.js";

describe("./overlay core stack & a11y", () => {
  beforeEach(() => {
    __mockRn.reset();
  });

  it("[O2] [O3] [O5] [O6] [O8] [O10] [O11] [P1] coordinates LIFO BackHandler attachment, passthrough/block/dismiss, and terminal dispose", () => {
    const errors: unknown[] = [];
    const stack = createOverlayStack({
      onError: (err) => errors.push(err),
    });

    // P1: idle stack has 0 BackHandler listeners
    assert.equal(__mockRn.getBackListenerCount(), 0);
    const snap0 = stack.getSnapshot();
    assert.equal(stack.getSnapshot(), snap0);

    // Registering passthrough does not attach BackHandler
    const p1 = stack.register({ label: "toast", backPolicy: "passthrough" });
    assert.equal(__mockRn.getBackListenerCount(), 0);
    assert.equal(stack.getSnapshot().hasActiveOverlay, true);
    assert.equal(stack.getSnapshot().isInterceptingBack, false);

    // Registering dismiss attaches BackHandler (0 -> 1)
    let dismissed = 0;
    const d1 = stack.register({
      label: "drawer",
      modal: true,
      backPolicy: "dismiss",
      onRequestDismiss: () => {
        dismissed += 1;
      },
    });
    assert.equal(__mockRn.getBackListenerCount(), 1);
    assert.equal(stack.getSnapshot().hasModalOverlay, true);
    assert.equal(stack.getSnapshot().isInterceptingBack, true);

    // Simulate React Navigation adding a listener after drawer, then pushing block overlay (1 -> 2 re-prioritizes)
    let navPopped = 0;
    const navSub = __mockRn.addExternalBackListener(() => {
      navPopped += 1;
      return true;
    });
    const b1 = stack.register({ label: "confirm", backPolicy: "block" });
    assert.equal(__mockRn.triggerHardwareBack(), true);
    assert.equal(dismissed, 0);
    assert.equal(navPopped, 0);

    // Release block -> drawer handles next back
    b1.release();
    assert.equal(__mockRn.triggerHardwareBack(), true);
    assert.equal(dismissed, 1);

    // Throwing onRequestDismiss routes to onError and returns true
    const throwingHandle = stack.register({
      backPolicy: "dismiss",
      onRequestDismiss: () => {
        throw new Error("dismiss fail");
      },
    });
    assert.equal(__mockRn.triggerHardwareBack(), true);
    assert.equal(errors.length, 1);

    // O2 handle.update({ onRequestDismiss }) skips notify(), while backPolicy updates sync BackHandler
    let notifyCount = 0;
    const unsubNotify = stack.subscribe(() => {
      notifyCount += 1;
    });
    d1.update({
      onRequestDismiss: () => {
        dismissed += 10;
      },
    });
    assert.equal(notifyCount, 0);
    d1.update({ label: "drawer-updated" });
    assert.equal(notifyCount, 1);
    assert.equal(stack.getSnapshot().entries[1]?.modal, true);
    assert.equal(stack.getSnapshot().entries[1]?.backPolicy, "dismiss");

    const tempLayer = stack.register({ label: "temp", backPolicy: "dismiss" });
    notifyCount = 0;
    tempLayer.update({ backPolicy: "passthrough" });
    assert.equal(notifyCount, 1);
    tempLayer.update({ backPolicy: "block" });
    assert.equal(notifyCount, 2);
    assert.equal(__mockRn.triggerHardwareBack(), true);
    assert.equal(dismissed, 1);
    tempLayer.release();
    unsubNotify();

    // Release remaining -> BackHandler detaches (1 -> 0)
    throwingHandle.release();
    d1.release();
    d1.release(); // O5 idempotent
    p1.release();
    navSub.remove();
    assert.equal(__mockRn.getBackListenerCount(), 0);

    // O10 getBackgroundA11yProps returns cached frozen objects
    assert.equal(getBackgroundA11yProps(true), getBackgroundA11yProps(true));
    assert.equal(Object.isFrozen(getBackgroundA11yProps(false)), true);
    assert.deepEqual(getBackgroundA11yProps(true), {
      accessible: false,
      accessibilityElementsHidden: true,
      importantForAccessibility: "no-hide-descendants",
    });
    const inactiveProps = getBackgroundA11yProps(false);
    assert.equal("accessible" in inactiveProps, false);
    assert.deepEqual(inactiveProps, {
      accessibilityElementsHidden: false,
      importantForAccessibility: "auto",
    });

    // O11 dispose is terminal & idempotent; subscribe returns inert Cleanup
    stack.dispose();
    stack.dispose();
    const inertHandle = stack.register({ label: "after" });
    assert.equal(inertHandle.id, "");
    const inertUnsub = stack.subscribe(() => {});
    inertUnsub();
    assert.equal(stack.getSnapshot().entries.length, 0);
  });
});

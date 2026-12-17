import assert from "node:assert/strict";
import { act } from "react";
import { beforeEach, describe, it } from "node:test";
import { useViewportClass } from "../../src/viewport/index.js";
import { __mockRn } from "../mocks/react-native.js";
import { renderHook } from "../helpers/render-hook.js";

describe("./viewport useViewportClass", () => {
  beforeEach(() => {
    __mockRn.reset();
  });

  it("[V3] [V4] [V5] [P2] stabilizes snapshots on pixel drags and removes Dimensions listeners on unmount", async () => {
    __mockRn.setWindowDimensions(390, 844);
    let renderCount = 0;

    const { result, rerender, unmount } = await renderHook(
      (props: { medium: number }) => {
        renderCount += 1;
        return useViewportClass({ breakpoints: { medium: props.medium } });
      },
      { initialProps: { medium: 600 }, strictMode: false },
    );

    const snap1 = result.current;
    assert.equal(snap1.widthClass, "compact");
    assert.equal(__mockRn.getDimensionListenerCount(), 1);
    const rendersBeforeDrag = renderCount;

    // Pixel drag within compact portrait -> same snapshot reference & zero extra renders
    await act(async () => {
      __mockRn.setWindowDimensions(420, 844);
    });
    assert.equal(result.current, snap1);
    assert.equal(renderCount, rendersBeforeDrag);

    // Inline breakpoints object with same primitive values does not churn listener
    await rerender({ medium: 600 });
    assert.equal(__mockRn.getDimensionListenerCount(), 1);

    // Crossing threshold updates snapshot
    await act(async () => {
      __mockRn.setWindowDimensions(900, 600);
    });
    assert.equal(result.current.widthClass, "expanded");
    assert.equal(result.current.aspect, "landscape");

    await unmount();
    assert.equal(__mockRn.getDimensionListenerCount(), 0);
  });
});

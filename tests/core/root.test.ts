import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isDev } from "../../src/shared/env.js";
import { invokeSafe } from "../../src/shared/safe-call.js";
import { RnFoundationError, VERSION, isRnFoundationError } from "../../src/index.js";

describe("root entry (.)", () => {
  it("exports VERSION matching package semver", () => {
    assert.equal(VERSION, "1.0.0-beta.1");
  });

  it("identifies RnFoundationError across Symbol.for brand and Symbol.hasInstance", () => {
    const err = new RnFoundationError("INVALID_ARGUMENT", "bad input", { details: { field: "x" } });
    assert.equal(err instanceof Error, true);
    assert.equal(err instanceof RnFoundationError, true);
    assert.equal(isRnFoundationError(err), true);
    assert.equal(err.code, "INVALID_ARGUMENT");
    assert.deepEqual(err.details, { field: "x" });

    const foreignBranded = new Error("foreign");
    Object.defineProperty(foreignBranded, Symbol.for("@zealakit/rn-foundation/error-brand"), {
      value: true,
      enumerable: false,
    });
    assert.equal(foreignBranded instanceof RnFoundationError, true);
    assert.equal(isRnFoundationError(foreignBranded), true);
    assert.equal(isRnFoundationError(new Error("plain")), false);
    assert.equal(isRnFoundationError(null), false);
  });

  it("resolves isDev() checking __DEV__ before NODE_ENV", () => {
    const g = globalThis as Record<string, unknown>;
    const prevDev = g.__DEV__;
    try {
      g.__DEV__ = false;
      assert.equal(isDev(), false);
      g.__DEV__ = true;
      assert.equal(isDev(), true);
    } finally {
      if (prevDev === undefined) delete g.__DEV__;
      else g.__DEV__ = prevDev;
    }
  });

  it("routes callback errors in invokeSafe to onError without rethrowing", () => {
    const caught: Array<{ error: unknown; module: string; operation: string }> = [];
    invokeSafe(
      () => {
        throw new Error("boom");
      },
      { module: "test", operation: "cb" },
      (error, context) => {
        caught.push({ error, module: context.module, operation: context.operation });
      },
    );
    assert.equal(caught.length, 1);
    assert.equal(caught[0]?.module, "test");
    assert.equal(caught[0]?.operation, "cb");
  });
});

import { createBrowserBridgeClient } from "../internal/bridge/client.js";
import { VERSION } from "../shared/version.js";

type GlobalBootstrapHost = {
  __zealakitRnBridge?:
    | {
        readonly version: string;
        readonly protocolVersion: 1;
        readonly createClient: typeof createBrowserBridgeClient;
      }
    | undefined;
};

const host = globalThis as GlobalBootstrapHost;
if (!host.__zealakitRnBridge || host.__zealakitRnBridge.protocolVersion !== 1) {
  host.__zealakitRnBridge = {
    version: VERSION,
    protocolVersion: 1,
    createClient: createBrowserBridgeClient,
  };
}

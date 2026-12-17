import * as nodeModule from "node:module";
import { pathToFileURL } from "node:url";

const mockPath = new URL("./mocks/react-native.ts", import.meta.url).pathname;
const mockUrl = pathToFileURL(mockPath).href;

if (typeof nodeModule.registerHooks === "function") {
  nodeModule.registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === "react-native") {
        return { url: mockUrl, shortCircuit: true };
      }
      return nextResolve(specifier, context);
    },
  });
} else {
  const hookSource = `
export async function resolve(specifier, context, nextResolve) {
  if (specifier === "react-native") {
    return { url: ${JSON.stringify(mockUrl)}, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
`;
  nodeModule.register(
    `data:text/javascript;base64,${Buffer.from(hookSource).toString("base64")}`,
    import.meta.url,
  );
}

import type { Environment } from "vitest/environments";
import { builtinEnvironments } from "vitest/environments";

// jsdom remplace AbortController/AbortSignal par ses propres classes, que fetch/Request de Node (undici) refusent
// (« Expected signal to be an instance of AbortSignal »). React Query, React Router et le mutator en passent.
// On garde celles de jsdom (le DOM en a besoin) et on apprend à la classe de Node à reconnaître aussi celles de jsdom.
const env: Environment = {
  ...builtinEnvironments.jsdom,
  name: "jsdom-abort-compat",
  async setup(global, options) {
    const NodeSignal = global.AbortSignal as typeof AbortSignal;
    const res = await builtinEnvironments.jsdom.setup(global, options);
    const JsdomSignal = global.AbortSignal as typeof AbortSignal;
    Object.defineProperty(NodeSignal, Symbol.hasInstance, {
      configurable: true,
      value: (v: unknown) => v instanceof JsdomSignal || Function.prototype[Symbol.hasInstance].call(NodeSignal, v),
    });
    return res;
  },
};
export default env;

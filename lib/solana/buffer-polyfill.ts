import { Buffer } from "buffer";

// Anchor and the pm-AMM SDK reference the Node global in the browser.
if (typeof globalThis.Buffer === "undefined") {
  (globalThis as unknown as { Buffer: typeof Buffer }).Buffer = Buffer;
}

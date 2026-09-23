import { defineConfig } from "tsup";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    next: "src/next.ts",
    rsocket: "src/rsocket.ts",
    prp: "src/prp.ts",
    "prp-browser": "src/prp-browser.ts",
    "prp-node": "src/prp-node.ts",
    "prp-rsocket": "src/prp-rsocket.ts",
    "prp-rsocket-browser": "src/prp-rsocket-browser.ts",
    "prp-rsocket-node": "src/prp-rsocket-node.ts",
  },
  format: ["esm", "cjs"],
  dts: true,
  sourcemap: true,
  clean: true,
  treeshake: true,

  //  Next 없는 환경에서도 빌드되게
  external: [
    "next",
    "next/*",
    "buffer",
    "rsocket-core",
    "rsocket-types",
    "rsocket-websocket-client",
    "@byeolnaerim/pure-reactive-protocol",
    "@byeolnaerim/pure-reactive-protocol/*",
  ],
});

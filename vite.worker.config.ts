import { defineConfig } from "vite";

/** Bundles the Workers backend (auth + D1 API) into a single ESM module. */
export default defineConfig({
  build: {
    outDir: "dist-worker",
    emptyOutDir: true,
    target: "es2022",
    minify: "esbuild",
    lib: {
      entry: "server/worker.ts",
      formats: ["es"],
      fileName: () => "worker.js",
    },
    rollupOptions: { external: [] },
  },
});
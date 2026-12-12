import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/* `npm run dev` serves the app only. The API, sign-in and uploads live in the
   worker on 127.0.0.1:8787 (`npx wrangler dev`), so forward them there.
   Without this the dev server answers those paths with HTML and the site
   falls back to the demo board: no banners, no real numbers. */
const WORKER = "http://127.0.0.1:8787";
const toWorker = {
  target: WORKER,
  changeOrigin: true,
  /* the worker refuses writes from another origin, so send its own */
  headers: { origin: WORKER },
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: false,
    proxy: { "/api": toWorker, "/auth": toWorker, "/uploads": toWorker },
  },
  preview: { host: "127.0.0.1", port: 4173 },
});
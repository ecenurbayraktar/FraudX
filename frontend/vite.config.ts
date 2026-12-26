import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "FRAUDX_");
  // The API has no CORS headers, so the browser reaches it through this proxy.
  const proxy = {
    "/api": {
      target: env.FRAUDX_API_URL || "http://127.0.0.1:8001",
      changeOrigin: true,
      rewrite: (url: string) => url.replace(/^\/api/, ""),
    },
  };
  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
    server: { host: "127.0.0.1", port: 5173, proxy },
    preview: { host: "127.0.0.1", port: 4173, proxy },
  };
});

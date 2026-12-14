import { defineConfig } from "astro/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  site: process.env.PUBLIC_SITE_URL || "https://portzero-qf6zfs77.manus.space",
  server: {
    host: true,
    port: 3000,
  },
  build: {
    format: "directory",
  },
  vite: {
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
    server: {
      allowedHosts: true,
    },
  },
});

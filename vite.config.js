import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const apiBase = String(process.env.VITE_API_URL || env.VITE_API_URL || "http://localhost:3000")
    .trim()
    .replace(/\/+$/, "");

  return {
    plugins: [react()],
    // Only explicitly public VITE_* values may be referenced by client code.
    // Server credentials must never be exposed through broad legacy prefixes.
    envPrefix: "VITE_",
    build: {
      // Keep output folder name consistent with existing deployments
      outDir: "build",
      emptyOutDir: true,
      rollupOptions: {
        output: {
          manualChunks: {
            "vendor-react": ["react", "react-dom", "react-router-dom"],
            "vendor-charts": ["recharts"],
            "vendor-supabase": ["@supabase/supabase-js"],
          },
        },
      },
    },
    server: {
      port: 5173,
      // Dev convenience: forward /api/* to backend so relative axios calls work
      proxy: {
        "/api": {
          target: apiBase,
          changeOrigin: true,
        },
      },
    },
  };
});

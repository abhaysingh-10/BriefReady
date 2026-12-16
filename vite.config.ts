import path from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import handler from "./api/analyze";

export default defineConfig(({ mode }) => {
  // Load server-only env vars (never exposed via import.meta.env) for local /api/analyze dev middleware
  const serverEnv = loadEnv(mode, process.cwd(), "");
  if (serverEnv.GROQ_API_KEY && !process.env.GROQ_API_KEY) {
    process.env.GROQ_API_KEY = serverEnv.GROQ_API_KEY;
  }
  if (serverEnv.GROQ_MODEL && !process.env.GROQ_MODEL) {
    process.env.GROQ_MODEL = serverEnv.GROQ_MODEL;
  }

  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: "briefready-local-api-analyze",
        configureServer(server) {
          server.middlewares.use(
            "/api/analyze",
            (req: IncomingMessage, res: ServerResponse) => {
              // Refresh .env in dev mode if updated after server startup
              const freshEnv = loadEnv(mode, process.cwd(), "");
              if (freshEnv.GROQ_API_KEY) {
                process.env.GROQ_API_KEY = freshEnv.GROQ_API_KEY;
              }
              if (freshEnv.GROQ_MODEL) {
                process.env.GROQ_MODEL = freshEnv.GROQ_MODEL;
              }
              void handler(req, res);
            }
          );
        },
      },
    ],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    test: {
      environment: "node",
      include: ["src/**/*.test.ts"],
    },
  };
});

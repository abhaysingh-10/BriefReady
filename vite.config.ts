import path from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import analyzeHandler from "./api/analyze";
import summarizeHandler from "./api/summarize";

export default defineConfig(({ mode }) => {
  // Load server-only env vars (never exposed via import.meta.env) for local /api/* dev middleware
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
        name: "briefready-local-api-middleware",
        configureServer(server) {
          // /api/analyze endpoint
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
              void analyzeHandler(req, res);
            }
          );

          // /api/summarize endpoint
          server.middlewares.use(
            "/api/summarize",
            (req: IncomingMessage, res: ServerResponse) => {
              // Refresh .env in dev mode if updated after server startup
              const freshEnv = loadEnv(mode, process.cwd(), "");
              if (freshEnv.GROQ_API_KEY) {
                process.env.GROQ_API_KEY = freshEnv.GROQ_API_KEY;
              }
              if (freshEnv.GROQ_MODEL) {
                process.env.GROQ_MODEL = freshEnv.GROQ_MODEL;
              }
              void summarizeHandler(req, res);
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

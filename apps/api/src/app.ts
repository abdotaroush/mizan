import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { pinoHttp } from "pino-http";
import { getEnv } from "./config/env.js";
import { createLogger, type Logger } from "./core/logger.js";
import { errorHandler, notFoundHandler } from "./core/http.js";
import type { DbClient } from "./core/db.js";
import { healthRoutes } from "./modules/health/routes.js";
import { authRoutes } from "./modules/auth/routes.js";
import { transactionRoutes } from "./modules/transactions/routes.js";

export interface BuildAppOptions {
  db: DbClient;
  logger?: Logger;
}

export function buildApp({ db, logger = createLogger() }: BuildAppOptions) {
  const env = getEnv();
  const app = express();

  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({
    origin: env.CORS_ORIGIN.split(",").map((s) => s.trim()).filter(Boolean),
    credentials: true,
  }));
  app.use(express.json({ limit: "128kb" }));
  app.use(pinoHttp({ logger, autoLogging: env.NODE_ENV !== "test" }));

  const baseLimiter = rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    max: env.RATE_LIMIT_MAX,
    standardHeaders: true,
    legacyHeaders: false,
  });
  const authLimiter = rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    max: env.AUTH_RATE_LIMIT_MAX,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { code: "RATE_LIMITED", message: "محاولات كثيرة، حاول لاحقًا" } },
  });

  app.use("/api/v1", baseLimiter);
  app.use("/api/v1/auth", authLimiter);
  app.use("/api/v1", healthRoutes());
  app.use("/api/v1", authRoutes(db));
  app.use("/api/v1", transactionRoutes(db));

  app.use(notFoundHandler);
  app.use(errorHandler(logger));

  return app;
}

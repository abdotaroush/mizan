import pino from "pino";
import { getEnv } from "../config/env.js";

export function createLogger() {
  const env = getEnv();
  return pino({
    level: env.NODE_ENV === "test" ? "silent" : env.LOG_LEVEL,
    redact: {
      paths: ["req.headers.authorization", "req.body.password", "req.body.refreshToken", "res.headers"],
      remove: true,
    },
  });
}

export type Logger = ReturnType<typeof createLogger>;

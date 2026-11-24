import { Router } from "express";
import { ok } from "../../core/http.js";

export function healthRoutes(): Router {
  const router = Router();
  router.get("/health", (_req, res) => {
    ok(res, { status: "ok", service: "mizan-api", time: new Date().toISOString() });
  });
  return router;
}

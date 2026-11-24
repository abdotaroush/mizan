import { Router } from "express";
import { z } from "zod";
import { asyncHandler, ok } from "../../core/http.js";
import { requireAuth } from "../../core/middleware/auth.js";
import type { DbClient } from "../../core/db.js";
import * as service from "./service.js";

const registerSchema = z.object({
  email: z.string().email().max(190),
  password: z.string().min(10).max(128),
  displayName: z.string().trim().min(1).max(40).optional(),
});

const loginSchema = z.object({
  email: z.string().email().max(190),
  password: z.string().min(1).max(128),
});

const refreshSchema = z.object({ refreshToken: z.string().min(20).max(2000) });

export function authRoutes(db: DbClient): Router {
  const router = Router();

  router.post("/auth/register", asyncHandler(async (req, res) => {
    const input = registerSchema.parse(req.body);
    const result = await service.register(db, input);
    ok(res, result, 201);
  }));

  router.post("/auth/login", asyncHandler(async (req, res) => {
    const input = loginSchema.parse(req.body);
    const result = await service.login(db, input);
    ok(res, result);
  }));

  router.post("/auth/refresh", asyncHandler(async (req, res) => {
    const { refreshToken } = refreshSchema.parse(req.body);
    const result = await service.refresh(db, refreshToken);
    ok(res, result);
  }));

  router.post("/auth/logout", asyncHandler(async (req, res) => {
    const parsed = refreshSchema.safeParse(req.body);
    if (parsed.success) await service.logout(db, parsed.data.refreshToken);
    ok(res, { ok: true });
  }));

  router.get("/me", requireAuth, asyncHandler(async (req, res) => {
    const user = await service.me(db, req.auth!.id);
    ok(res, { user });
  }));

  return router;
}

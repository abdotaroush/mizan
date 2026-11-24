import type { Request, Response, NextFunction } from "express";
import { unauthorized } from "../errors.js";
import { verifyAccessToken } from "../jwt.js";

export interface AuthUser {
  id: string;
  email: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthUser;
    }
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    next(unauthorized());
    return;
  }
  const token = header.slice("Bearer ".length).trim();
  try {
    const claims = await verifyAccessToken(token);
    req.auth = { id: claims.sub, email: claims.email };
    next();
  } catch {
    next(unauthorized("جلسة غير صالحة"));
  }
}

import { createHash, randomUUID } from "node:crypto";
import { conflict, unauthorized, notFound } from "../../core/errors.js";
import { hashPassword, verifyPassword } from "../../core/password.js";
import { signAccessToken, signRefreshToken, verifyRefreshToken } from "../../core/jwt.js";
import type { DbClient } from "../../core/db.js";
import { getEnv } from "../../config/env.js";
import * as repo from "./repo.js";

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function toIso(v: string | Date): string {
  return v instanceof Date ? v.toISOString() : new Date(v).toISOString();
}

export interface PublicUser {
  id: string;
  email: string;
  displayName: string | null;
  createdAt: string;
  emailVerified: boolean;
}

export interface AuthResult {
  user: PublicUser;
  tokens: { accessToken: string; refreshToken: string; expiresIn: number };
}

function toPublicUser(row: repo.UserRow): PublicUser {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    createdAt: toIso(row.created_at),
    emailVerified: !!row.email_verified,
  };
}

export async function register(db: DbClient, input: { email: string; password: string; displayName?: string }): Promise<AuthResult> {
  const existing = await repo.findUserByEmail(db, input.email.toLowerCase());
  if (existing) throw conflict("البريد الإلكتروني مستخدم بالفعل");

  const id = randomUUID();
  const passwordHash = await hashPassword(input.password);
  await repo.insertUser(db, {
    id,
    email: input.email.toLowerCase(),
    passwordHash,
    displayName: input.displayName?.trim() || null,
  });
  const user = await repo.findUserById(db, id);
  if (!user) throw new Error("User creation failed");
  return issueTokens(db, user);
}

export async function login(db: DbClient, input: { email: string; password: string }): Promise<AuthResult> {
  const user = await repo.findUserByEmail(db, input.email.toLowerCase());
  if (!user) throw unauthorized("بيانات الدخول غير صحيحة");
  const ok = await verifyPassword(input.password, user.password_hash);
  if (!ok) throw unauthorized("بيانات الدخول غير صحيحة");
  return issueTokens(db, user);
}

async function issueTokens(db: DbClient, user: repo.UserRow): Promise<AuthResult> {
  const env = getEnv();
  const sid = randomUUID();
  const accessToken = await signAccessToken({ sub: user.id, email: user.email });
  const refreshToken = await signRefreshToken({ sub: user.id, sid });
  const expiresAt = new Date(Date.now() + env.JWT_REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);
  await repo.insertRefreshSession(db, { id: sid, userId: user.id, tokenHash: sha256(refreshToken), expiresAt });
  // Access token TTL is 15m by default -> 900s. Keep it simple/static for MVP.
  return {
    user: toPublicUser(user),
    tokens: { accessToken, refreshToken, expiresIn: 900 },
  };
}

export async function refresh(db: DbClient, refreshToken: string): Promise<{ tokens: AuthResult["tokens"] }> {
  let claims: { sub: string; sid: string };
  try {
    claims = await verifyRefreshToken(refreshToken);
  } catch {
    throw unauthorized("رمز التحديث غير صالح");
  }
  const session = await repo.findRefreshSessionByHash(db, sha256(refreshToken));
  if (!session || session.revoked_at) throw unauthorized("رمز التحديث غير صالح");
  if (new Date(toIso(session.expires_at)).getTime() < Date.now()) throw unauthorized("انتهت الجلسة");

  await repo.revokeRefreshSession(db, session.id);
  const user = await repo.findUserById(db, claims.sub);
  if (!user) throw unauthorized("المستخدم غير موجود");

  const result = await issueTokens(db, user);
  return { tokens: result.tokens };
}

export async function me(db: DbClient, userId: string): Promise<PublicUser> {
  const user = await repo.findUserById(db, userId);
  if (!user) throw notFound("المستخدم غير موجود");
  return toPublicUser(user);
}

export async function logout(db: DbClient, refreshToken: string): Promise<void> {
  try {
    const claims = await verifyRefreshToken(refreshToken);
    await repo.revokeRefreshSession(db, claims.sid);
  } catch {
    // idempotent logout
  }
}

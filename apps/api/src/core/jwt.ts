import { SignJWT, jwtVerify } from "jose";
import { getEnv } from "../config/env.js";

export interface AccessClaims {
  sub: string;
  email: string;
  type: "access";
}

function secret(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

export async function signAccessToken(claims: { sub: string; email: string }): Promise<string> {
  const env = getEnv();
  return new SignJWT({ email: claims.email, type: "access" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.sub)
    .setIssuedAt()
    .setExpirationTime(env.JWT_ACCESS_TTL)
    .sign(secret(env.JWT_ACCESS_SECRET));
}

export async function verifyAccessToken(token: string): Promise<AccessClaims> {
  const env = getEnv();
  const { payload } = await jwtVerify(token, secret(env.JWT_ACCESS_SECRET));
  if (payload.type !== "access" || typeof payload.sub !== "string" || typeof payload.email !== "string") {
    throw new Error("Invalid access token");
  }
  return { sub: payload.sub, email: payload.email, type: "access" };
}

export async function signRefreshToken(claims: { sub: string; sid: string }): Promise<string> {
  const env = getEnv();
  const exp = `${env.JWT_REFRESH_TTL_DAYS}d`;
  return new SignJWT({ type: "refresh", sid: claims.sid })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.sub)
    .setIssuedAt()
    .setExpirationTime(exp)
    .sign(secret(env.JWT_REFRESH_SECRET));
}

export async function verifyRefreshToken(token: string): Promise<{ sub: string; sid: string }> {
  const env = getEnv();
  const { payload } = await jwtVerify(token, secret(env.JWT_REFRESH_SECRET));
  if (payload.type !== "refresh" || typeof payload.sub !== "string" || typeof payload.sid !== "string") {
    throw new Error("Invalid refresh token");
  }
  return { sub: payload.sub, sid: payload.sid };
}

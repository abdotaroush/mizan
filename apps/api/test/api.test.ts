import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { buildApp } from "../src/app.js";
import { createDb, CORE_SCHEMA_SQL, type DbClient } from "../src/core/db.js";

let db: DbClient;
let app: ReturnType<typeof buildApp>;

beforeAll(async () => {
  db = await createDb();
  await db.exec(CORE_SCHEMA_SQL);
  app = buildApp({ db });
});

afterAll(async () => {
  await db.close();
});

describe("health", () => {
  it("returns ok", async () => {
    const res = await request(app).get("/api/v1/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });
});

describe("auth", () => {
  const email = "test@mizan.app";
  const password = "StrongPass123";
  let accessToken = "";
  let refreshToken = "";

  it("registers a user", async () => {
    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({ email, password, displayName: "Tester" });
    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe(email);
    expect(res.body.tokens.accessToken).toBeTruthy();
    accessToken = res.body.tokens.accessToken;
    refreshToken = res.body.tokens.refreshToken;
  });

  it("rejects duplicate email", async () => {
    const res = await request(app).post("/api/v1/auth/register").send({ email, password });
    expect(res.status).toBe(409);
  });

  it("logs in", async () => {
    const res = await request(app).post("/api/v1/auth/login").send({ email, password });
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(email);
  });

  it("rejects bad password", async () => {
    const res = await request(app).post("/api/v1/auth/login").send({ email, password: "wrong-password" });
    expect(res.status).toBe(401);
  });

  it("returns profile with access token", async () => {
    const res = await request(app).get("/api/v1/me").set("Authorization", `Bearer ${accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(email);
  });

  it("refreshes tokens", async () => {
    const res = await request(app).post("/api/v1/auth/refresh").send({ refreshToken });
    expect(res.status).toBe(200);
    expect(res.body.tokens.accessToken).toBeTruthy();
    expect(res.body.tokens.refreshToken).toBeTruthy();
  });

  it("rejects invalid refresh token", async () => {
    const res = await request(app).post("/api/v1/auth/refresh").send({ refreshToken: "invalid-token-value-1234567890" });
    expect(res.status).toBe(401);
  });
});

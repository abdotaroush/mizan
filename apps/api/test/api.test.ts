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

describe("transactions", () => {
  const email = "tx@mizan.app";
  const password = "StrongPass123";
  let token = "";

  it("registers and creates transaction", async () => {
    const reg = await request(app).post("/api/v1/auth/register").send({ email, password });
    expect(reg.status).toBe(201);
    token = reg.body.tokens.accessToken;

    const create = await request(app)
      .post("/api/v1/transactions")
      .set("Authorization", `Bearer ${token}`)
      .send({
        id: "tx_1",
        type: "expense",
        amountMinor: 12500,
        currency: "LYD",
        accountId: "acc_default",
        categoryId: "cat_food",
        occurredOn: "2026-11-24",
        note: "test",
      });
    expect(create.status).toBe(201);

    const list = await request(app).get("/api/v1/transactions").set("Authorization", `Bearer ${token}`);
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].amountMinor).toBe(12500);
  });

  it("scopes transactions by user", async () => {
    const reg2 = await request(app).post("/api/v1/auth/register").send({ email: "other@mizan.app", password });
    const token2 = reg2.body.tokens.accessToken;
    const list = await request(app).get("/api/v1/transactions").set("Authorization", `Bearer ${token2}`);
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(0);
  });
});

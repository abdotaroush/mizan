import { Router } from "express";
import { z } from "zod";
import { asyncHandler, ok } from "../../core/http.js";
import { requireAuth } from "../../core/middleware/auth.js";
import type { DbClient } from "../../core/db.js";
import { badRequest, notFound } from "../../core/errors.js";

const createSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.enum(["expense", "income", "transfer", "refund"]),
  amountMinor: z.number().int().positive(),
  currency: z.string().length(3),
  accountId: z.string().min(1),
  toAccountId: z.string().nullable().optional(),
  categoryId: z.string().nullable().optional(),
  occurredOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  occurredAt: z.string().optional(),
  note: z.string().max(280).nullable().optional(),
});

export function transactionRoutes(db: DbClient): Router {
  const router = Router();
  router.use(requireAuth);

  router.get("/transactions", asyncHandler(async (req, res) => {
    const userId = req.auth!.id;
    const { rows } = await db.query(
      `SELECT id, type, amount_minor AS "amountMinor", currency, account_id AS "accountId",
              to_account_id AS "toAccountId", category_id AS "categoryId",
              to_char(occurred_on, 'YYYY-MM-DD') AS "occurredOn",
              occurred_at AS "occurredAt", note, version
       FROM transactions WHERE user_id = $1 AND deleted_at IS NULL
       ORDER BY occurred_on DESC, occurred_at DESC LIMIT 200`,
      [userId],
    );
    ok(res, { data: rows });
  }));

  router.post("/transactions", asyncHandler(async (req, res) => {
    const userId = req.auth!.id;
    const input = createSchema.parse(req.body);
    const occurredAt = input.occurredAt ?? `${input.occurredOn}T12:00:00.000Z`;
    await db.query(
      `INSERT INTO transactions (id, user_id, type, amount_minor, currency, account_id, to_account_id, category_id, occurred_on, occurred_at, note)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::date,$10::timestamptz,$11)
       ON CONFLICT (id) DO UPDATE SET
         type=EXCLUDED.type, amount_minor=EXCLUDED.amount_minor, currency=EXCLUDED.currency,
         account_id=EXCLUDED.account_id, to_account_id=EXCLUDED.to_account_id, category_id=EXCLUDED.category_id,
         occurred_on=EXCLUDED.occurred_on, occurred_at=EXCLUDED.occurred_at, note=EXCLUDED.note,
         updated_at=NOW(), version=transactions.version+1, deleted_at=NULL
       WHERE transactions.user_id = EXCLUDED.user_id`,
      [input.id, userId, input.type, input.amountMinor, input.currency, input.accountId, input.toAccountId ?? null, input.categoryId ?? null, input.occurredOn, occurredAt, input.note ?? null],
    );
    ok(res, { ok: true }, 201);
  }));

  router.delete("/transactions/:id", asyncHandler(async (req, res) => {
    const userId = req.auth!.id;
    const id = String(req.params.id);
    const result = await db.query(
      `UPDATE transactions SET deleted_at = NOW(), updated_at = NOW(), version = version + 1
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL RETURNING id`,
      [id, userId],
    );
    if (result.rows.length === 0) throw notFound("المعاملة غير موجودة");
    ok(res, { ok: true });
  }));

  return router;
}

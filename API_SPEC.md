# API_SPEC — Mizan (v1 foundation)

Base URL: `/api/v1`
Content type: `application/json; charset=utf-8`

## Conventions

- Success responses return resource/object or `{ data, meta }` for lists.
- Errors use:
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human readable message",
    "details": {},
    "requestId": "..."
  }
}
```
- All money values are integer minor units.
- Dates: `occurredOn` as `YYYY-MM-DD`, timestamps ISO 8601 UTC.
- Auth: Bearer access token; refresh token via `/auth/refresh`.

## Auth

### POST `/auth/register`
Request: `{ email, password, displayName? }`
Response: `{ user, tokens }`

### POST `/auth/login`
Request: `{ email, password }`
Response: `{ user, tokens }`

### POST `/auth/refresh`
Request: `{ refreshToken }`
Response: `{ tokens }`

### POST `/auth/logout`
Auth required. Invalidates refresh token/session.

### GET `/me`
Auth required. Returns current user profile.

## Health

### GET `/health`
Returns `{ status: "ok", time, version }`.

## Future sync-ready resources (scaffolded / phased)

### Transactions
- `GET /transactions?from=&to=&type=&categoryId=&accountId=&cursor=`
- `POST /transactions`
- `GET /transactions/:id`
- `PATCH /transactions/:id`
- `DELETE /transactions/:id` (soft delete/tombstone)

### Categories
- `GET /categories`
- `POST /categories`
- `PATCH /categories/:id`
- `POST /categories/:id/archive`

### Budgets
- `GET /budgets?periodKey=`
- `PUT /budgets` (upsert by scope/category/period)
- `DELETE /budgets/:id`

### Accounts
- `GET /accounts`
- `POST /accounts`
- `PATCH /accounts/:id`

### Sync (planned, not MVP-complete)
- `POST /sync/push` — idempotent batch upserts with versions/tombstones
- `GET /sync/pull?cursor=` — changes since cursor

## Validation

- All request bodies validated with Zod schemas from shared contracts (or API-local adapters).
- Unknown fields rejected or stripped per endpoint policy; MVP rejects unknown for auth/write endpoints.
- Amounts: safe integer, >0 for transaction/budget limit.
- Currency must be supported.

## Security controls

- Helmet, CORS allowlist, JSON size limit, rate limiting on auth.
- Passwords hashed with argon2/bcrypt (no plaintext).
- JWT access short-lived; refresh token rotatable/stored hashed server-side when DB persistence enabled.
- No secrets in logs or responses.

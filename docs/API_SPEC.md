# API specification

Base path: `/api/v1`. JSON only. The API is a foundation: **only the health endpoint exists.**

## Envelope

| Case    | Shape                                                                                         |
| ------- | --------------------------------------------------------------------------------------------- |
| Success | `{ "data": ... }`                                                                             |
| Failure | `{ "error": { "code": "STRING", "message": "text", "details": [...] } }` (`details` optional) |

| Error code                   | HTTP      | When                                                                  |
| ---------------------------- | --------- | --------------------------------------------------------------------- |
| `VALIDATION_ERROR`           | 400       | Request failed schema validation; `details` lists `{ path, message }` |
| `INVALID_JSON`               | 400       | Malformed JSON body                                                   |
| `UNAUTHORIZED` / `FORBIDDEN` | 401 / 403 | Reserved for Phase 5                                                  |
| `NOT_FOUND`                  | 404       | Unknown route or resource                                             |
| `PAYLOAD_TOO_LARGE`          | 413       | Body over 100 kb                                                      |
| (rate limit)                 | 429       | Too many requests per window                                          |
| `INTERNAL_ERROR`             | 500       | Unexpected error; message is always generic                           |

## Implemented

| Method | Path             | Response                             |
| ------ | ---------------- | ------------------------------------ |
| GET    | `/api/v1/health` | `200 { "data": { "status": "ok" } }` |

## Planned (Phase 5, not implemented)

Authentication (register, login, refresh, logout), account deletion, backup upload/download, sync push/pull with
idempotent operations. Every planned route will enforce per-user data isolation server-side.

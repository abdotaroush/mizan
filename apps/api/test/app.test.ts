import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createApp } from '../src/app';
import { loadEnv } from '../src/config/env';
import { AppError } from '../src/lib/errors';
import { errorHandler } from '../src/middleware/errorHandler';

const testEnv = loadEnv({ NODE_ENV: 'test', LOG_LEVEL: 'silent' });
const app = createApp(testEnv);

describe('env', () => {
  it('applies safe defaults (localhost bind, CORS off)', () => {
    const defaults = loadEnv({});
    expect(defaults.HOST).toBe('127.0.0.1');
    expect(defaults.PORT).toBe(3000);
    expect(defaults.CORS_ORIGINS).toEqual([]);
  });
  it('parses allow-listed origins', () => {
    expect(loadEnv({ CORS_ORIGINS: 'https://a.test, https://b.test' }).CORS_ORIGINS).toEqual([
      'https://a.test',
      'https://b.test',
    ]);
  });
  it('fails fast on invalid values', () => {
    expect(() => loadEnv({ PORT: 'abc' })).toThrow(/Invalid environment configuration/);
    expect(() => loadEnv({ PORT: '99999' })).toThrow();
    expect(() => loadEnv({ NODE_ENV: 'staging' })).toThrow();
  });
});

describe('API foundation', () => {
  it('GET /api/v1/health returns the success envelope', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { status: 'ok' } });
  });
  it('sets security headers and hides x-powered-by', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
  it('unknown routes use the error envelope', async () => {
    const res = await request(app).get('/api/v1/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
  it('malformed JSON is a 400, not a 500', async () => {
    const res = await request(app)
      .post('/api/v1/health')
      .set('Content-Type', 'application/json')
      .send('{bad');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });
  it('oversized bodies are rejected', async () => {
    const res = await request(app)
      .post('/api/v1/health')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ x: 'a'.repeat(200_000) }));
    expect(res.status).toBe(413);
  });
  it('CORS is not enabled by default', async () => {
    const res = await request(app).get('/api/v1/health').set('Origin', 'https://evil.test');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
  it('rate limits excess requests', async () => {
    const limited = createApp(loadEnv({ LOG_LEVEL: 'silent', RATE_LIMIT_MAX: '2' }));
    await request(limited).get('/api/v1/health');
    await request(limited).get('/api/v1/health');
    const res = await request(limited).get('/api/v1/health');
    expect(res.status).toBe(429);
  });
});

describe('errorHandler', () => {
  const buildAppThatThrows = (thrower: () => never) => {
    const testApp = express();
    testApp.get('/boom', () => thrower());
    testApp.use(errorHandler);
    return testApp;
  };
  it('never leaks internals on unexpected errors', async () => {
    const res = await request(
      buildAppThatThrows(() => {
        throw new Error('password=hunter2 SELECT * FROM users');
      }),
    ).get('/boom');
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toMatch(/hunter2|SELECT/);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
  });
  it('maps AppError to its status and code', async () => {
    const res = await request(
      buildAppThatThrows(() => {
        throw new AppError(403, 'FORBIDDEN', 'Not yours');
      }),
    ).get('/boom');
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: { code: 'FORBIDDEN', message: 'Not yours' } });
  });
  it('maps ZodError to a 400 with field paths', async () => {
    const res = await request(
      buildAppThatThrows(() => {
        z.object({ amount: z.number() }).parse({ amount: 'x' });
        throw new Error('unreachable');
      }),
    ).get('/boom');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details[0].path).toBe('amount');
  });
});

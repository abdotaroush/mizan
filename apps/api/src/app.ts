import cors from 'cors';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { pino } from 'pino';
import { pinoHttp } from 'pino-http';
import type { Env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { healthRouter } from './modules/health/health.routes';

export function createApp(env: Env) {
  const app = express();
  const logger = pino({
    level: env.LOG_LEVEL,
    redact: ['req.headers.authorization', 'req.headers.cookie'],
  });

  app.disable('x-powered-by');
  app.use(pinoHttp({ logger }));
  app.use(helmet());

  if (env.CORS_ORIGINS.length > 0) {
    app.use(cors({ origin: env.CORS_ORIGINS }));
  }

  app.use(
    '/api',
    rateLimit({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      limit: env.RATE_LIMIT_MAX,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
    }),
  );
  app.use(express.json({ limit: '100kb' }));

  const versionOneRouter = express.Router();
  versionOneRouter.use('/health', healthRouter);
  app.use('/api/v1', versionOneRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

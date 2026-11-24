import type { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { AppError } from "./errors.js";
import type { Logger } from "./logger.js";

export interface ApiEnvelope<T> {
  data: T;
}

export function ok<T>(res: Response, data: T, status = 200): void {
  res.status(status).json(data);
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    void fn(req, res, next).catch(next);
  };
}

export function notFoundHandler(_req: Request, _res: Response, next: NextFunction): void {
  next(new AppError("NOT_FOUND", "المسار غير موجود", 404));
}

export function errorHandler(logger: Logger) {
  return (err: unknown, req: Request, res: Response, _next: NextFunction): void => {
    const requestId = (req.headers["x-request-id"] as string | undefined) ?? undefined;

    if (err instanceof AppError) {
      if (err.status >= 500) logger.error({ err, requestId }, "app error");
      res.status(err.status).json({
        error: { code: err.code, message: err.message, details: err.details, requestId },
      });
      return;
    }

    if (err instanceof ZodError) {
      res.status(400).json({
        error: {
          code: "VALIDATION_ERROR",
          message: "بيانات غير صالحة",
          details: err.flatten(),
          requestId,
        },
      });
      return;
    }

    logger.error({ err, requestId }, "unhandled error");
    res.status(500).json({
      error: {
        code: "INTERNAL_ERROR",
        message: "حدث خطأ داخلي",
        requestId,
      },
    });
  };
}

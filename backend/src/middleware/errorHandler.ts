import type { Request, Response, NextFunction } from 'express';
import { isProd } from '../config/env.js';

export class AppError extends Error {
  statusCode: number;
  code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export const errorHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: err.code,
      message: err.message,
    });
    return;
  }

  console.error('[API Error]', err);

  const message =
    !isProd && err instanceof Error
      ? err.message
      : 'An unexpected server error occurred. Please try again.';

  res.status(500).json({
    error: 'INTERNAL_SERVER_ERROR',
    message,
  });
};

import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ZodError } from 'zod';
import multer from 'multer';

export function asyncHandler(
  handler: (req: Request, res: Response, next: NextFunction) => unknown | Promise<unknown>
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({ error: 'Route not found.' });
}

export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (res.headersSent) return;

  if (error instanceof ZodError) {
    res.status(400).json({
      error: 'Invalid request payload.',
      details: error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
    return;
  }

  if (error instanceof multer.MulterError) {
    const message =
      error.code === 'LIMIT_FILE_SIZE'
        ? 'One of the uploaded files exceeds the allowed size.'
        : error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE'
          ? 'Too many files were uploaded.'
          : 'The upload could not be processed.';
    res.status(400).json({ error: message });
    return;
  }

  const httpError = error as {
    status?: number;
    statusCode?: number;
    type?: string;
    message?: string;
  };
  const status = httpError.statusCode ?? httpError.status;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    res.status(status).json({
      error:
        httpError.type === 'entity.parse.failed'
          ? 'Request body is not valid JSON.'
          : httpError.message || 'Invalid request.',
    });
    return;
  }

  console.error(error);
  res.status(500).json({ error: 'Internal server error.' });
}

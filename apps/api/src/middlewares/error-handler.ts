import { Request, Response } from 'express';

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
): void {
  console.error(`[Error] ${err.name}: ${err.message}`);

  const apiError: ApiError = {
    code: 'INTERNAL_ERROR',
    message: 'An unexpected error occurred',
  };

  if (err instanceof SyntaxError && 'body' in err) {
    apiError.code = 'INVALID_JSON';
    apiError.message = 'Invalid JSON in request body';
    res.status(400).json({ error: apiError });
    return;
  }

  res.status(500).json({ error: apiError });
}

export function notFoundHandler(_req: Request, res: Response): void {
  const apiError: ApiError = {
    code: 'NOT_FOUND',
    message: 'The requested resource was not found',
  };
  res.status(404).json({ error: apiError });
}

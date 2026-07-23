import { Request, Response, NextFunction } from 'express';
import { MulterError } from 'multer';

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof MulterError) {
    return res.status(400).json({ message: `Upload error: ${err.message}` });
  }
  if (err instanceof Error) {
    // eslint-disable-next-line no-console
    console.error(err);
    return res.status(500).json({ message: err.message || 'Internal server error' });
  }
  // eslint-disable-next-line no-console
  console.error(err);
  return res.status(500).json({ message: 'Internal server error' });
}

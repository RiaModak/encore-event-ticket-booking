import { Request, Response, NextFunction } from 'express';
import { verifyAuthToken } from '../security.ts';
import { AppError, AuthTokenPayload } from '../types.ts';

export interface AuthenticatedRequest extends Request {
  user?: AuthTokenPayload;
}

export function createAuthMiddleware(jwtSecret: string) {
  function requireAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      next(new AppError(401, 'Authentication required. Please sign in to continue.'));
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      next(new AppError(401, 'Authentication token is missing.'));
      return;
    }

    try {
      req.user = verifyAuthToken(token, jwtSecret);
      next();
    } catch (err) {
      next(err);
    }
  }

  function requireAdmin(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
    if (!req.user) {
      next(new AppError(401, 'Authentication required.'));
      return;
    }
    if (req.user.role !== 'admin') {
      next(new AppError(403, 'Box Office Administrator privileges are required for this action.'));
      return;
    }
    next();
  }

  return { requireAuth, requireAdmin };
}

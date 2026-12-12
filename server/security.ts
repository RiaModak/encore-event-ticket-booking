import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { AuthTokenPayload, AppError } from './types.ts';

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

export function resolveJwtSecret(overrideSecret?: string): string {
  if (overrideSecret && overrideSecret.trim().length > 0) {
    return overrideSecret;
  }
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length > 0) {
    return process.env.JWT_SECRET;
  }
  return EPHEMERAL_FALLBACK_SECRET;
}

/**
 * Hashes a plaintext password using Node's scrypt with a unique 16-byte salt.
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derivedKey}`;
}

/**
 * Verifies a plaintext password against a stored `salt:hash` string in constant time.
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) {
    return false;
  }
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) {
    return false;
  }
  const keyBuffer = Buffer.from(keyHex, 'hex');
  const derivedBuffer = crypto.scryptSync(password, salt, 64);
  if (keyBuffer.length !== derivedBuffer.length) {
    return false;
  }
  return crypto.timingSafeEqual(keyBuffer, derivedBuffer);
}

export function signAuthToken(payload: AuthTokenPayload, secret: string): string {
  return jwt.sign(payload, secret, { expiresIn: '12h' });
}

export function verifyAuthToken(token: string, secret: string): AuthTokenPayload {
  try {
    const decoded = jwt.verify(token, secret);
    if (typeof decoded === 'string' || !decoded || typeof decoded.sub !== 'number') {
      throw new AppError(401, 'Invalid authentication token.');
    }
    return {
      sub: decoded.sub,
      email: String(decoded.email),
      name: String(decoded.name),
      role: decoded.role === 'admin' ? 'admin' : 'user',
    };
  } catch {
    throw new AppError(401, 'Authentication token is invalid or expired.');
  }
}

import crypto from 'crypto';
import type Database from 'better-sqlite3';
import { hashPassword, signAuthToken, verifyPassword } from '../security.ts';
import { AppError, PublicUser, UserRecord } from '../types.ts';

function toPublicUser(row: UserRecord): PublicUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    createdAt: row.created_at,
  };
}

function validateEmail(email: unknown): string {
  if (typeof email !== 'string') {
    throw new AppError(400, 'A valid email address is required.');
  }
  const normalized = email.trim().toLowerCase();
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailPattern.test(normalized)) {
    throw new AppError(400, 'Please enter a valid email address.');
  }
  return normalized;
}

function validatePassword(password: unknown): string {
  if (typeof password !== 'string' || password.length < 6) {
    throw new AppError(400, 'Password must be at least 6 characters long.');
  }
  return password;
}

function validateName(name: unknown): string {
  if (typeof name !== 'string' || name.trim().length < 2) {
    throw new AppError(400, 'Full name must be at least 2 characters long.');
  }
  return name.trim();
}

function constantTimeEquals(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export class AuthService {
  private readonly db: Database.Database;
  private readonly jwtSecret: string;

  constructor(db: Database.Database, jwtSecret: string) {
    this.db = db;
    this.jwtSecret = jwtSecret;
  }

  public register(input: { name?: unknown; email?: unknown; password?: unknown }): {
    token: string;
    user: PublicUser;
  } {
    const name = validateName(input.name);
    const email = validateEmail(input.email);
    const password = validatePassword(input.password);

    const existing = this.db.prepare('SELECT id FROM users WHERE email = ?').get(email) as
      | { id: number }
      | undefined;
    if (existing) {
      throw new AppError(409, 'An account with this email address already exists.');
    }

    const passwordHash = hashPassword(password);
    const createdAt = new Date().toISOString();

    const result = this.db
      .prepare('INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(name, email, passwordHash, 'user', createdAt);

    const created = this.db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(Number(result.lastInsertRowid)) as UserRecord;

    const user = toPublicUser(created);
    const token = signAuthToken(
      { sub: user.id, email: user.email, name: user.name, role: user.role },
      this.jwtSecret
    );

    return { token, user };
  }

  public login(input: { email?: unknown; password?: unknown }): {
    token: string;
    user: PublicUser;
  } {
    const email = validateEmail(input.email);
    if (typeof input.password !== 'string' || input.password.length === 0) {
      throw new AppError(400, 'Password is required.');
    }
    const password = input.password;

    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode && email === 'admin@encore.box' && constantTimeEquals(password, envPasscode)) {
      let adminRecord = this.db.prepare('SELECT * FROM users WHERE email = ?').get(email) as
        | UserRecord
        | undefined;
      if (!adminRecord) {
        const now = new Date().toISOString();
        const hash = hashPassword(envPasscode);
        const info = this.db
          .prepare('INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)')
          .run('Box Office Admin', email, hash, 'admin', now);
        adminRecord = this.db
          .prepare('SELECT * FROM users WHERE id = ?')
          .get(Number(info.lastInsertRowid)) as UserRecord;
      } else if (adminRecord.role !== 'admin') {
        this.db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(adminRecord.id);
        adminRecord = this.db.prepare('SELECT * FROM users WHERE id = ?').get(adminRecord.id) as UserRecord;
      }

      const user = toPublicUser(adminRecord);
      const token = signAuthToken(
        { sub: user.id, email: user.email, name: user.name, role: user.role },
        this.jwtSecret
      );
      return { token, user };
    }

    const record = this.db.prepare('SELECT * FROM users WHERE email = ?').get(email) as UserRecord | undefined;
    if (!record || !verifyPassword(password, record.password_hash)) {
      throw new AppError(401, 'Invalid email or password.');
    }

    const user = toPublicUser(record);
    const token = signAuthToken(
      { sub: user.id, email: user.email, name: user.name, role: user.role },
      this.jwtSecret
    );

    return { token, user };
  }

  public getUserById(userId: number): PublicUser {
    const record = this.db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as UserRecord | undefined;
    if (!record) {
      throw new AppError(404, 'User account not found.');
    }
    return toPublicUser(record);
  }

  public getAdminStatus(): { isClaimed: boolean; usesEnvOverride: boolean } {
    const usesEnvOverride = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    const adminRow = this.db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'").get() as {
      count: number;
    };
    return {
      isClaimed: usesEnvOverride || adminRow.count > 0,
      usesEnvOverride,
    };
  }

  public claimFirstRunAdmin(input: { name?: unknown; email?: unknown; password?: unknown }): {
    token: string;
    user: PublicUser;
  } {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      throw new AppError(403, 'Box Office Admin is managed via server environment configuration.');
    }

    const name = validateName(input.name);
    const email = validateEmail(input.email);
    const password = validatePassword(input.password);
    const passwordHash = hashPassword(password);
    const createdAt = new Date().toISOString();

    const txn = this.db.transaction(() => {
      const existingAdmins = this.db
        .prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'")
        .get() as { count: number };

      if (existingAdmins.count > 0) {
        throw new AppError(403, 'Box Office Admin has already been claimed.');
      }

      const existingEmail = this.db.prepare('SELECT id FROM users WHERE email = ?').get(email) as
        | { id: number }
        | undefined;
      if (existingEmail) {
        throw new AppError(409, 'This email is already registered to a patron account. Use a dedicated admin email.');
      }

      const info = this.db
        .prepare('INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(name, email, passwordHash, 'admin', createdAt);

      return this.db
        .prepare('SELECT * FROM users WHERE id = ?')
        .get(Number(info.lastInsertRowid)) as UserRecord;
    });

    const adminRecord = txn.immediate();
    const user = toPublicUser(adminRecord);
    const token = signAuthToken(
      { sub: user.id, email: user.email, name: user.name, role: user.role },
      this.jwtSecret
    );

    return { token, user };
  }
}

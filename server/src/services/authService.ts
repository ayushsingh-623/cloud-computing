import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { db } from '../config/database.ts';
import { env } from '../config/environment.ts';
import { toPublicUser, type PublicUser, type UserRecord } from '../models/types.ts';
import { AppError } from '../utils/errors.ts';
import { logger } from '../utils/logger.ts';
import { seedDemoWorkspace } from '../utils/seedDemoData.ts';
import { s3Service } from './s3Service.ts';

const BCRYPT_ROUNDS = 10;

export interface AuthTokenPayload {
  sub: string;
  email: string;
}

export function signSessionToken(user: UserRecord): string {
  const payload: AuthTokenPayload = { sub: user.id, email: user.email };
  return jwt.sign(payload, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
    issuer: 'cloudvault-api',
  });
}

export function verifySessionToken(token: string): AuthTokenPayload {
  try {
    const decoded = jwt.verify(token, env.jwtSecret, {
      issuer: 'cloudvault-api',
    }) as AuthTokenPayload;
    if (!decoded || typeof decoded.sub !== 'string') {
      throw new AppError(401, 'Invalid session token.', 'UNAUTHORIZED');
    }
    return decoded;
  } catch {
    throw new AppError(401, 'Session expired or invalid. Please sign in again.', 'UNAUTHORIZED');
  }
}

export const authService = {
  async register(params: {
    name: string;
    email: string;
    password: string;
    includeStarterFiles?: boolean;
  }): Promise<{ user: PublicUser; token: string }> {
    const normalizedEmail = params.email.trim().toLowerCase();
    const cleanName = params.name.trim().replace(/\s+/g, ' ');

    const existing = db.data.users.find((u) => u.email === normalizedEmail);
    if (existing) {
      throw new AppError(409, 'An account with this email already exists.', 'EMAIL_EXISTS');
    }

    const passwordHash = await bcrypt.hash(params.password, BCRYPT_ROUNDS);
    const now = new Date().toISOString();
    const user: UserRecord = {
      id: crypto.randomUUID(),
      name: cleanName,
      email: normalizedEmail,
      passwordHash,
      avatarUrl: null,
      storageLimit: env.defaultStorageLimitBytes,
      storageUsed: 0,
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    };

    db.data.users.push(user);
    db.persist();

    if (params.includeStarterFiles) {
      seedDemoWorkspace(user.id);
    }

    const token = signSessionToken(user);
    logger.info('User registered', { userId: user.id });
    return { user: toPublicUser(user), token };
  },

  async login(params: {
    email: string;
    password: string;
  }): Promise<{ user: PublicUser; token: string }> {
    const normalizedEmail = params.email.trim().toLowerCase();
    const user = db.data.users.find((u) => u.email === normalizedEmail);

    if (!user) {
      // Constant-time mitigation against user enumeration
      await bcrypt.compare(params.password, '$2b$10$CwTycUXWue0Thq9StjUM0uJ8M7yO5jV9h9m.v4i0dZ2n2t2h2n2qK');
      throw new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    const valid = await bcrypt.compare(params.password, user.passwordHash);
    if (!valid) {
      throw new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    db.recalculateUserStorage(user.id);
    const token = signSessionToken(user);
    logger.info('User signed in', { userId: user.id });
    return { user: toPublicUser(user), token };
  },

  /**
   * Provisions an isolated personal sandbox workspace with real sample assets.
   * No static shared credentials are used or returned.
   */
  async createDemoSession(): Promise<{ user: PublicUser; token: string }> {
    // Keep sandbox store tidy by pruning demo users older than 48h (up to max 25 kept)
    const demoUsers = db.data.users.filter((u) => u.isDemo);
    if (demoUsers.length > 20) {
      const oldest = demoUsers
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
        .slice(0, demoUsers.length - 15);
      const staleIds = new Set(oldest.map((u) => u.id));
      for (const file of db.data.files) {
        if (staleIds.has(file.owner)) {
          try {
            s3Service.deleteObject(file.objectKey);
          } catch {
            // ignore cleanup error
          }
        }
      }
      db.data.users = db.data.users.filter((u) => !staleIds.has(u.id));
      db.data.folders = db.data.folders.filter((f) => !staleIds.has(f.owner));
      db.data.files = db.data.files.filter((f) => !staleIds.has(f.owner));
      db.data.shares = db.data.shares.filter((s) => !staleIds.has(s.owner));
    }

    const id = crypto.randomUUID();
    const shortTag = id.slice(0, 6);
    const ephemeralSecret = crypto.randomBytes(24).toString('base64url');
    const passwordHash = await bcrypt.hash(ephemeralSecret, 8);
    const now = new Date().toISOString();

    const user: UserRecord = {
      id,
      name: 'Aarav Sharma',
      email: `aarav.sharma+${shortTag}@cloudvault.in`,
      passwordHash,
      avatarUrl: '/src/assets/images/avatar_workspace_owner_1796480692441.jpg',
      storageLimit: env.defaultStorageLimitBytes,
      storageUsed: 0,
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    };

    db.data.users.push(user);
    seedDemoWorkspace(user.id);

    const token = signSessionToken(user);
    logger.info('Sandbox workspace session started', { userId: user.id });
    return { user: toPublicUser(user), token };
  },

  getProfile(userId: string): PublicUser {
    const user = db.data.users.find((u) => u.id === userId);
    if (!user) {
      throw new AppError(404, 'User profile not found.', 'USER_NOT_FOUND');
    }
    db.recalculateUserStorage(userId);
    return toPublicUser(user);
  },

  async updateProfile(
    userId: string,
    updates: { name?: string; currentPassword?: string; newPassword?: string }
  ): Promise<PublicUser> {
    const user = db.data.users.find((u) => u.id === userId);
    if (!user) {
      throw new AppError(404, 'User profile not found.', 'USER_NOT_FOUND');
    }

    if (updates.name !== undefined) {
      const cleanName = updates.name.trim().replace(/\s+/g, ' ');
      if (cleanName.length < 2 || cleanName.length > 80) {
        throw new AppError(400, 'Name must be between 2 and 80 characters.', 'INVALID_NAME');
      }
      user.name = cleanName;
    }

    if (updates.newPassword) {
      if (user.isDemo) {
        throw new AppError(
          400,
          'Demo sandbox accounts cannot change passwords. Register a personal account instead.',
          'DEMO_ACCOUNT_RESTRICTED'
        );
      }
      if (!updates.currentPassword) {
        throw new AppError(400, 'Current password is required to set a new password.', 'CURRENT_PASSWORD_REQUIRED');
      }
      const matches = await bcrypt.compare(updates.currentPassword, user.passwordHash);
      if (!matches) {
        throw new AppError(401, 'Current password is incorrect.', 'INVALID_CREDENTIALS');
      }
      user.passwordHash = await bcrypt.hash(updates.newPassword, BCRYPT_ROUNDS);
    }

    user.updatedAt = new Date().toISOString();
    db.persist();
    return toPublicUser(user);
  },
};

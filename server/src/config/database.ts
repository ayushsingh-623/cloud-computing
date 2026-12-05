import fs from 'node:fs';
import path from 'node:path';
import { env } from './environment.ts';
import type { DatabaseSchema } from '../models/types.ts';

const EMPTY_DB: DatabaseSchema = {
  users: [],
  folders: [],
  files: [],
  shares: [],
  pendingUploads: [],
};

class LocalDocumentStore {
  private state: DatabaseSchema = structuredClone(EMPTY_DB);
  private initialized = false;

  public init(): void {
    if (this.initialized) return;
    fs.mkdirSync(env.dataDir, { recursive: true });
    fs.mkdirSync(env.objectsDir, { recursive: true });

    if (fs.existsSync(env.dbFilePath)) {
      try {
        const raw = fs.readFileSync(env.dbFilePath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
        this.state = {
          users: Array.isArray(parsed.users) ? parsed.users : [],
          folders: Array.isArray(parsed.folders) ? parsed.folders : [],
          files: Array.isArray(parsed.files) ? parsed.files : [],
          shares: Array.isArray(parsed.shares) ? parsed.shares : [],
          pendingUploads: Array.isArray(parsed.pendingUploads) ? parsed.pendingUploads : [],
        };
      } catch {
        this.state = structuredClone(EMPTY_DB);
        this.persist();
      }
    } else {
      this.state = structuredClone(EMPTY_DB);
      this.persist();
    }

    this.pruneExpiredPendingUploads();
    this.initialized = true;
  }

  public get data(): DatabaseSchema {
    if (!this.initialized) this.init();
    return this.state;
  }

  public persist(): void {
    fs.mkdirSync(path.dirname(env.dbFilePath), { recursive: true });
    const tempPath = `${env.dbFilePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(this.state, null, 2), 'utf8');
    fs.renameSync(tempPath, env.dbFilePath);
  }

  public recalculateUserStorage(userId: string): number {
    const total = this.state.files
      .filter((f) => f.owner === userId)
      .reduce((acc, f) => acc + f.fileSize, 0);
    const user = this.state.users.find((u) => u.id === userId);
    if (user) {
      user.storageUsed = total;
      user.updatedAt = new Date().toISOString();
    }
    return total;
  }

  public pruneExpiredPendingUploads(): void {
    const now = Date.now();
    const before = this.state.pendingUploads.length;
    this.state.pendingUploads = this.state.pendingUploads.filter(
      (p) => new Date(p.expiresAt).getTime() > now - 10 * 60 * 1000
    );
    if (this.state.pendingUploads.length !== before) {
      this.persist();
    }
  }

  public getDriverInfo() {
    return {
      databaseDriver: env.mongodbUri ? 'MongoDB Atlas (configured)' : 'Local JSON Document Store',
      storageDriver: env.awsS3Bucket ? 'Amazon S3 (private bucket)' : 'Private Local Object Store (HMAC pre-signed)',
      awsRegion: env.awsRegion,
      s3BucketConfigured: Boolean(env.awsS3Bucket),
      cloudWatchLogGroup: env.awsCloudWatchLogGroup,
      presignedUrlTtlSeconds: env.presignedUrlTtlSeconds,
      maxFileSizeBytes: env.maxFileSizeBytes,
    };
  }
}

export const db = new LocalDocumentStore();

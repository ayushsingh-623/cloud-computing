import crypto from 'node:crypto';
import path from 'node:path';

export type FileCategory = 'document' | 'image' | 'video' | 'audio' | 'other';

const FALLBACK_JWT_SECRET = crypto.randomBytes(32).toString('hex');
const FALLBACK_SIGNING_SECRET = crypto.randomBytes(32).toString('hex');

const parsePositiveInt = (raw: string | undefined, fallback: number): number => {
  const parsed = raw ? Number.parseInt(raw, 10) : Number.NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  port: parsePositiveInt(process.env.PORT, 3000),
  appUrl: process.env.APP_URL || '',
  clientOrigin: process.env.CLIENT_ORIGIN || '',
  jwtSecret: process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16
    ? process.env.JWT_SECRET.trim()
    : FALLBACK_JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  uploadSigningSecret:
    process.env.UPLOAD_SIGNING_SECRET && process.env.UPLOAD_SIGNING_SECRET.trim().length >= 16
      ? process.env.UPLOAD_SIGNING_SECRET.trim()
      : FALLBACK_SIGNING_SECRET,
  presignedUrlTtlSeconds: parsePositiveInt(process.env.PRESIGNED_URL_TTL_SECONDS, 300),
  defaultStorageLimitBytes: parsePositiveInt(
    process.env.DEFAULT_STORAGE_LIMIT_BYTES,
    5 * 1024 * 1024 * 1024 // 5 GB
  ),
  maxFileSizeBytes: parsePositiveInt(
    process.env.MAX_FILE_SIZE_BYTES,
    50 * 1024 * 1024 // 50 MB per object
  ),
  mongodbUri: process.env.MONGODB_URI || '',
  awsRegion: process.env.AWS_REGION || 'ap-south-1',
  awsS3Bucket: process.env.AWS_S3_BUCKET || '',
  awsCloudWatchLogGroup: process.env.AWS_CLOUDWATCH_LOG_GROUP || '/cloudvault/backend',
  dataDir: path.resolve(process.cwd(), 'data'),
  objectsDir: path.resolve(process.cwd(), 'data', 'objects'),
  dbFilePath: path.resolve(process.cwd(), 'data', 'cloudvault-db.json'),
  cookieName: 'cv_session',
};

export const ALLOWED_MIME_TYPES = new Set<string>([
  // Documents
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
  'application/xml',
  'text/xml',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/rtf',
  // Images (SVG intentionally kept attachment-only on download, never rendered inline)
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/bmp',
  'image/tiff',
  // Videos
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-msvideo',
  'video/x-matroska',
  // Audio
  'audio/mpeg',
  'audio/wav',
  'audio/x-wav',
  'audio/ogg',
  'audio/webm',
  'audio/aac',
  'audio/flac',
  'audio/mp4',
  // Archives & code/other
  'application/zip',
  'application/x-zip-compressed',
  'application/gzip',
  'application/x-tar',
  'application/x-7z-compressed',
  'application/yaml',
  'text/yaml',
  'application/octet-stream',
]);

// MIME types safe to preview inline inside an authenticated/signed image/audio/video/pdf/text frame
export const SAFE_INLINE_MIME_TYPES = new Set<string>([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
  'video/mp4',
  'video/webm',
  'audio/mpeg',
  'audio/wav',
  'audio/x-wav',
  'audio/ogg',
  'audio/webm',
  'audio/mp4',
]);

export function classifyFileCategory(mimeType: string, fileName: string): FileCategory {
  const mime = mimeType.toLowerCase();
  const ext = path.extname(fileName).toLowerCase();

  if (mime.startsWith('image/') || ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif'].includes(ext)) {
    return 'image';
  }
  if (mime.startsWith('video/') || ['.mp4', '.webm', '.mov', '.avi', '.mkv'].includes(ext)) {
    return 'video';
  }
  if (mime.startsWith('audio/') || ['.mp3', '.wav', '.ogg', '.aac', '.flac', '.m4a'].includes(ext)) {
    return 'audio';
  }
  if (
    mime === 'application/pdf' ||
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    mime.includes('word') ||
    mime.includes('excel') ||
    mime.includes('spreadsheet') ||
    mime.includes('powerpoint') ||
    mime.includes('presentation') ||
    ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.md', '.csv', '.json', '.rtf'].includes(ext)
  ) {
    return 'document';
  }
  return 'other';
}

export function isAllowedUpload(mimeType: string, fileName: string): boolean {
  const normalized = (mimeType || 'application/octet-stream').split(';')[0].trim().toLowerCase();
  const ext = path.extname(fileName).toLowerCase();
  // Block active executable/script web types
  const blockedExts = new Set(['.exe', '.bat', '.cmd', '.sh', '.msi', '.dll', '.html', '.htm', '.svg', '.js', '.mjs', '.cjs', '.php', '.jsp']);
  if (blockedExts.has(ext)) {
    return false;
  }
  if (ALLOWED_MIME_TYPES.has(normalized)) {
    return true;
  }
  // Allow common text/document extensions when browser sends empty MIME
  const allowedFallbackExts = new Set(['.md', '.csv', '.txt', '.json', '.pdf', '.yaml', '.yml', '.log', '.zip', '.jpg', '.jpeg', '.png', '.webp', '.mp4', '.mp3', '.wav', '.docx', '.xlsx', '.pptx']);
  return normalized === '' && allowedFallbackExts.has(ext);
}

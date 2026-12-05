import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(80, 'Name is too long.'),
  email: z.string().trim().email('Please enter a valid email address.').max(160),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(128, 'Password is too long.')
    .regex(/[A-Za-z]/, 'Password must include at least one letter.')
    .regex(/[0-9]/, 'Password must include at least one number.'),
  includeStarterFiles: z.boolean().optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(160),
  password: z.string().min(1, 'Password is required.').max(128),
});

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(80).optional(),
    currentPassword: z.string().max(128).optional(),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters.')
      .max(128)
      .regex(/[A-Za-z]/, 'New password must include at least one letter.')
      .regex(/[0-9]/, 'New password must include at least one number.')
      .optional(),
  })
  .refine((v) => v.name !== undefined || v.newPassword !== undefined, {
    message: 'Provide at least one field to update.',
  });

export const uploadUrlSchema = z.object({
  fileName: z.string().trim().min(1, 'File name is required.').max(220),
  mimeType: z.string().trim().max(120).default('application/octet-stream'),
  fileSize: z.number().int().positive('File size must be positive.'),
  folder: z.string().uuid().nullable().optional(),
});

export const completeUploadSchema = z.object({
  uploadId: z.string().uuid('Valid uploadId is required.'),
});

export const renameSchema = z.object({
  name: z.string().trim().min(1, 'Name cannot be empty.').max(180),
});

export const moveFileSchema = z.object({
  folder: z.string().uuid().nullable(),
});

export const starSchema = z.object({
  isStarred: z.boolean().optional(),
});

export const createFolderSchema = z.object({
  name: z.string().trim().min(1, 'Folder name is required.').max(80),
  parentId: z.string().uuid().nullable().optional(),
});

export const createShareSchema = z.object({
  fileId: z.string().uuid('Valid fileId is required.'),
  expiresInHours: z.number().min(1).max(24 * 30).default(72),
  maxDownloads: z.number().int().min(1).max(1000).nullable().optional(),
});

export const listFilesQuerySchema = z.object({
  view: z.enum(['all', 'recent', 'starred', 'trash']).optional(),
  folder: z.string().optional(),
  search: z.string().max(120).optional(),
  category: z.enum(['all', 'document', 'image', 'video', 'audio', 'other']).optional(),
  dateRange: z.enum(['all', 'today', '7d', '30d']).optional(),
  sortBy: z.enum(['name', 'size', 'date']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
});

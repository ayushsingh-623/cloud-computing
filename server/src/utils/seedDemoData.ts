import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db } from '../config/database.ts';
import { classifyFileCategory } from '../config/environment.ts';
import type { FileRecord, FolderRecord, ShareRecord } from '../models/types.ts';
import { s3Service } from '../services/s3Service.ts';
import { buildObjectKey, generateShareToken, hashToken } from './sanitize.ts';

function readSampleAsset(fileName: string): Buffer | null {
  const candidates = [
    path.resolve(process.cwd(), 'src', 'assets', 'images', fileName),
    path.resolve(process.cwd(), 'dist', 'src', 'assets', 'images', fileName),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return fs.readFileSync(candidate);
    }
  }
  return null;
}

/**
 * Generates a valid minimal single-page PDF containing readable text.
 */
function buildSamplePdf(title: string, lines: string[]): Buffer {
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const textOps = [
    'BT',
    '/F1 18 Tf',
    '54 740 Td',
    `(${esc(title)}) Tj`,
    '/F1 11 Tf',
    '0 -28 Td',
    ...lines.flatMap((line) => [`(${esc(line)}) Tj`, '0 -18 Td']),
    'ET',
  ].join('\n');

  const objects: string[] = [];
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objects.push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  objects.push(
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n'
  );
  objects.push(
    `4 0 obj\n<< /Length ${Buffer.byteLength(textOps, 'utf8')} >>\nstream\n${textOps}\nendstream\nendobj\n`
  );
  objects.push('5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefStart = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

/**
 * Generates a short, pleasant 2.5-second warm sine-chord WAV audio buffer.
 */
function buildSampleWav(): Buffer {
  const sampleRate = 22050;
  const durationSec = 2.5;
  const numSamples = Math.floor(sampleRate * durationSec);
  const dataSize = numSamples * 2;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // Mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  const freqs = [261.63, 329.63, 392.0, 493.88]; // Cmaj7 gentle ambient pad
  for (let i = 0; i < numSamples; i += 1) {
    const t = i / sampleRate;
    const attack = Math.min(1, t / 0.15);
    const release = Math.min(1, (durationSec - t) / 0.6);
    const envAmp = attack * release * 0.22;
    let sample = 0;
    for (const f of freqs) {
      sample += Math.sin(2 * Math.PI * f * t) / freqs.length;
    }
    const clamped = Math.max(-1, Math.min(1, sample * envAmp));
    buffer.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }
  return buffer;
}

const daysAgo = (days: number, hoursOffset = 0): string =>
  new Date(Date.now() - (days * 24 + hoursOffset) * 3600 * 1000).toISOString();

export function seedDemoWorkspace(ownerId: string): void {
  const designFolderId = crypto.randomUUID();
  const architectureFolderId = crypto.randomUUID();
  const financeFolderId = crypto.randomUUID();
  const mediaFolderId = crypto.randomUUID();

  const folders: FolderRecord[] = [
    {
      id: designFolderId,
      owner: ownerId,
      name: 'Design Assets',
      parentId: null,
      createdAt: daysAgo(18),
      updatedAt: daysAgo(1),
    },
    {
      id: architectureFolderId,
      owner: ownerId,
      name: 'Engineering Docs',
      parentId: null,
      createdAt: daysAgo(24),
      updatedAt: daysAgo(2),
    },
    {
      id: financeFolderId,
      owner: ownerId,
      name: 'FY 2026-27 Finance',
      parentId: null,
      createdAt: daysAgo(12),
      updatedAt: daysAgo(3),
    },
    {
      id: mediaFolderId,
      owner: ownerId,
      name: 'Brand Media',
      parentId: designFolderId,
      createdAt: daysAgo(9),
      updatedAt: daysAgo(1, 5),
    },
  ];

  db.data.folders.push(...folders);

  const addFile = (opts: {
    name: string;
    mimeType: string;
    buffer: Buffer;
    folder: string | null;
    isStarred?: boolean;
    isDeleted?: boolean;
    uploadedDaysAgo: number;
    accessedDaysAgo?: number;
  }): FileRecord => {
    const objectKey = buildObjectKey(ownerId, opts.name);
    const written = s3Service.writeObject(objectKey, opts.buffer);
    const uploadedAt = daysAgo(opts.uploadedDaysAgo);
    const record: FileRecord = {
      id: crypto.randomUUID(),
      owner: ownerId,
      originalName: opts.name,
      objectKey,
      mimeType: opts.mimeType,
      fileSize: written.size,
      fileCategory: classifyFileCategory(opts.mimeType, opts.name),
      folder: opts.folder,
      isStarred: Boolean(opts.isStarred),
      isDeleted: Boolean(opts.isDeleted),
      deletedAt: opts.isDeleted ? daysAgo(Math.max(0, opts.uploadedDaysAgo - 2)) : null,
      lastAccessedAt: daysAgo(opts.accessedDaysAgo ?? opts.uploadedDaysAgo),
      uploadedAt,
      updatedAt: uploadedAt,
      etag: written.etag,
    };
    db.data.files.push(record);
    return record;
  };

  const hqImage = readSampleAsset('sample_architecture_hq_1796480691366.jpg');
  const hwImage = readSampleAsset('sample_product_hardware_1796480692153.jpg');
  const alpineImage = readSampleAsset('sample_alpine_campaign_1796480692319.jpg');

  const pdfSpec = buildSamplePdf('CloudVault India Architecture Brief (ap-south-1)', [
    'Version 2.4  |  5 Dec 2026 (IST)  |  Platform Engineering, Bengaluru & Mumbai',
    '',
    '1. India-First Cloud Residency',
    'Primary object storage and ECS Fargate workloads run in AWS Mumbai (ap-south-1)',
    'with cross-region disaster recovery readiness in Hyderabad (ap-south-2).',
    '',
    '2. Direct-to-S3 Pre-Signed Transfers',
    '- S3 buckets remain strictly private with Block Public Access enabled.',
    '- Upload URLs expire after 300 seconds and enforce size and MIME policies.',
    '- Object keys use server-generated UUIDs rather than raw uploaded filenames.',
    '- Backend verifies HeadObject integrity prior to committing file metadata.',
    '',
    '3. Security & DPDP-Aligned Controls',
    '- Least-privilege IAM task execution roles with zero static credentials.',
    '- Passwords hashed with bcrypt; session tokens issued as HttpOnly cookies.',
    '- Structured JSON logs routed to Amazon CloudWatch with secret redaction.',
    '- Share links store SHA-256 token hashes with configurable expiry windows.',
  ]);

  const archDocMd = Buffer.from(
    `# CloudVault Mumbai Infrastructure Runbook

## Production Topology (India)
- **Edge**: Amazon CloudFront India POPs (Mumbai, Delhi, Chennai, Bengaluru)
- **Ingress**: Application Load Balancer (HTTPS/TLS 1.3 termination)
- **Compute**: Amazon ECS on AWS Fargate in \`ap-south-1\` (Mumbai, 2+ AZs)
- **Database**: MongoDB Atlas M10 cluster hosted in \`ap-south-1\` with VPC peering
- **Object Storage**: Private Amazon S3 bucket in Mumbai (SSE-S3 AES-256 encryption)
- **Monitoring**: Amazon CloudWatch Logs (\`/cloudvault/backend\`) + ALB health alarms

## Pre-Signed Upload Checklist
1. Authenticate caller via JWT session validation.
2. Check MIME allowlist and per-user storage quota.
3. Generate 5-minute pre-signed \`PUT\` URL tied to \`users/<ownerId>/<uuid>.<ext>\`.
4. Client streams binary payload directly to S3.
5. Client triggers \`POST /api/files/complete-upload\`.
6. Server calls \`HeadObject\` to verify actual stored size and ETag before saving metadata.

## Soft-Delete Policy
- Deleting a file sets \`isDeleted: true\` and retains the S3 object.
- Permanent deletion executes \`DeleteObject\` and reclaims user storage quota.
`,
    'utf8'
  );

  const revenueCsv = Buffer.from(
    `month,aws_region,city_hub,active_workspaces,storage_gb,shared_links_created,inr_billing
2026-07,ap-south-1,Mumbai,412,1840.5,1290,148500
2026-08,ap-south-1,Bengaluru,468,2195.2,1485,172400
2026-09,ap-south-2,Hyderabad,529,2640.0,1742,198900
2026-10,ap-south-1,Pune,604,3124.8,2038,231200
2026-11,ap-south-1,Delhi NCR,688,3692.4,2410,268750
2026-12,ap-south-1,Mumbai,742,4118.9,2695,296400
`,
    'utf8'
  );

  const ecsConfigJson = Buffer.from(
    JSON.stringify(
      {
        family: 'cloudvault-api-task',
        networkMode: 'awsvpc',
        requiresCompatibilities: ['FARGATE'],
        cpu: '512',
        memory: '1024',
        containerDefinitions: [
          {
            name: 'cloudvault-api',
            portMappings: [{ containerPort: 3000, protocol: 'tcp' }],
            environment: [
              { name: 'NODE_ENV', value: 'production' },
              { name: 'AWS_REGION', value: 'ap-south-1' },
              { name: 'PRESIGNED_URL_TTL_SECONDS', value: '300' },
            ],
            logConfiguration: {
              logDriver: 'awslogs',
              options: {
                'awslogs-group': '/cloudvault/backend',
                'awslogs-region': 'ap-south-1',
                'awslogs-stream-prefix': 'ecs',
              },
            },
          },
        ],
      },
      null,
      2
    ),
    'utf8'
  );

  const releaseNotesTxt = Buffer.from(
    `CloudVault India Release 2.4.0 Notes
====================================
Date: 5 December 2026 (IST)

Highlights:
- Defaulted AWS object storage and ECS Fargate templates to Mumbai (ap-south-1)
- Added English (India) and Hindi (हिन्दी) language preference with IST formatting
- Added one-click WhatsApp/message copy for expiring public share links
- Added soft-delete Trash bin with single-click restore and permanent purge
- Added full light and dark workspace themes with WCAG AA contrast
`,
    'utf8'
  );

  const oldDraftTxt = Buffer.from(
    `Draft GST & TDS vendor checklist (superseded by FY 2026-27 Q3 final report).\nSafe to remove from Trash once finance sign-off completes.\n`,
    'utf8'
  );

  const sampleArchiveStub = Buffer.from(
    'PK\x05\x06' + '\x00'.repeat(18) + 'CloudVault Mumbai Backup Manifest Bundle v2.4',
    'binary'
  );

  const fSpec = addFile({
    name: 'CloudVault_India_Architecture_Brief.pdf',
    mimeType: 'application/pdf',
    buffer: pdfSpec,
    folder: null,
    isStarred: true,
    uploadedDaysAgo: 0,
    accessedDaysAgo: 0,
  });

  if (hqImage) {
    addFile({
      name: 'Mumbai_HQ_Facade_Dusk.jpg',
      mimeType: 'image/jpeg',
      buffer: hqImage,
      folder: designFolderId,
      isStarred: true,
      uploadedDaysAgo: 1,
      accessedDaysAgo: 0,
    });
  }

  let hwRecord: FileRecord | null = null;
  if (hwImage) {
    hwRecord = addFile({
      name: 'Audio_Dial_Studio_Render.jpg',
      mimeType: 'image/jpeg',
      buffer: hwImage,
      folder: designFolderId,
      isStarred: true,
      uploadedDaysAgo: 2,
      accessedDaysAgo: 1,
    });
  }

  if (alpineImage) {
    addFile({
      name: 'Himalayan_Campaign_Hero.jpg',
      mimeType: 'image/jpeg',
      buffer: alpineImage,
      folder: mediaFolderId,
      isStarred: false,
      uploadedDaysAgo: 3,
      accessedDaysAgo: 1,
    });
  }

  addFile({
    name: 'ECS_Mumbai_Runbook.md',
    mimeType: 'text/markdown',
    buffer: archDocMd,
    folder: architectureFolderId,
    isStarred: true,
    uploadedDaysAgo: 2,
    accessedDaysAgo: 0,
  });

  addFile({
    name: 'task-definition-ap-south-1.json',
    mimeType: 'application/json',
    buffer: ecsConfigJson,
    folder: architectureFolderId,
    isStarred: false,
    uploadedDaysAgo: 4,
    accessedDaysAgo: 2,
  });

  addFile({
    name: 'FY27_Q3_Storage_Metrics.csv',
    mimeType: 'text/csv',
    buffer: revenueCsv,
    folder: financeFolderId,
    isStarred: false,
    uploadedDaysAgo: 3,
    accessedDaysAgo: 2,
  });

  addFile({
    name: 'Product_Chime_Ambient.wav',
    mimeType: 'audio/wav',
    buffer: buildSampleWav(),
    folder: null,
    isStarred: false,
    uploadedDaysAgo: 5,
    accessedDaysAgo: 3,
  });

  addFile({
    name: 'Release_Notes_v2.4.txt',
    mimeType: 'text/plain',
    buffer: releaseNotesTxt,
    folder: null,
    isStarred: false,
    uploadedDaysAgo: 6,
    accessedDaysAgo: 4,
  });

  addFile({
    name: 'IAM_Policy_Bundle.zip',
    mimeType: 'application/zip',
    buffer: sampleArchiveStub,
    folder: architectureFolderId,
    isStarred: false,
    uploadedDaysAgo: 8,
    accessedDaysAgo: 6,
  });

  // Soft-deleted trash examples
  addFile({
    name: 'Vendor_GST_Draft_v1.txt',
    mimeType: 'text/plain',
    buffer: oldDraftTxt,
    folder: financeFolderId,
    isDeleted: true,
    uploadedDaysAgo: 14,
  });

  addFile({
    name: 'Legacy_FY25_Export.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('fy,aws_region,total_gb\nFY2025-26,ap-south-1,942.0\nFY2025-26,ap-south-2,518.4\n', 'utf8'),
    folder: null,
    isDeleted: true,
    uploadedDaysAgo: 21,
  });

  // Seed 2 realistic active share records (token hashed with SHA-256)
  const shareToken1 = generateShareToken();
  const share1: ShareRecord = {
    id: crypto.randomUUID(),
    file: fSpec.id,
    owner: ownerId,
    tokenHash: hashToken(shareToken1),
    tokenPreview: `${shareToken1.slice(0, 6)}...${shareToken1.slice(-4)}`,
    expiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
    isRevoked: false,
    downloadCount: 4,
    maxDownloads: 25,
    createdAt: daysAgo(1),
  };
  db.data.shares.push(share1);

  if (hwRecord) {
    const shareToken2 = generateShareToken();
    const share2: ShareRecord = {
      id: crypto.randomUUID(),
      file: hwRecord.id,
      owner: ownerId,
      tokenHash: hashToken(shareToken2),
      tokenPreview: `${shareToken2.slice(0, 6)}...${shareToken2.slice(-4)}`,
      expiresAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
      isRevoked: false,
      downloadCount: 2,
      maxDownloads: null,
      createdAt: daysAgo(0, 8),
    };
    db.data.shares.push(share2);
  }

  db.recalculateUserStorage(ownerId);
  db.persist();
}

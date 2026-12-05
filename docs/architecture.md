# CloudVault Architecture

## Target AWS Production Topology

```text
React SPA (CloudFront + Private S3 Static Hosting)
        |
        v
Application Load Balancer (HTTPS / TLS 1.3)
        |
        v
Amazon ECS — AWS Fargate (Docker containers, non-root)
        |
        +------------------------+
        |                        |
        v                        v
MongoDB Atlas             Private Amazon S3 Bucket
(User, Folder, File,      (UUID keys under users/*,
 Share metadata)           Block Public Access ON)

Logging & Alarms: Amazon CloudWatch Logs (/cloudvault/backend)
Secrets:          AWS Secrets Manager (injected via ECS execution role)
Registry:         Amazon ECR
```

## Security Controls

1. **Private Object Keys**: User filenames are sanitized for display only. Objects are stored at `users/<ownerId>/<uuid>.<ext>` with strict path confinement (`path.resolve` + trailing `path.sep` verification).
2. **Pre-Signed Transfer Validation**: Every upload URL enforces a 5-minute TTL, MIME allowlist (blocking executables, HTML, SVG, and script files), 50 MB max size, and user storage quota.
3. **Hashed Share Tokens**: Share links use 256-bit `crypto.randomBytes(32)` tokens; only SHA-256 digests are persisted and compared via `crypto.timingSafeEqual`.
4. **Safe Content Delivery**: Signed downloads set `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`, and RFC 5987 `Content-Disposition` headers.
5. **Log Redaction**: Structured JSON logs redact `password`, `token`, `authorization`, `cookie`, `uploadUrl`, `downloadUrl`, `signature`, and `secret` keys before output.

## Database Collections & Recommended MongoDB Indexes

- **User**: `email` (unique), `createdAt`
- **Folder**: `{ owner: 1, parentId: 1, name: 1 }` (unique per parent)
- **File**: `{ owner: 1, isDeleted: 1, folder: 1 }`, `{ owner: 1, isStarred: 1 }`, `{ owner: 1, originalName: 'text' }`, `{ owner: 1, lastAccessedAt: -1 }`
- **Share**: `tokenHash` (unique), `{ owner: 1, createdAt: -1 }`, `{ file: 1, isRevoked: 1 }`, `expiresAt`

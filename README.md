# CloudVault — Cloud-Based File Storage & Sharing Platform

CloudVault is a full-stack cloud file storage and sharing application built with React, Tailwind CSS, Express.js, TypeScript, and a private object-storage architecture designed for Amazon S3, Amazon ECS (Fargate), MongoDB Atlas, and Amazon CloudWatch.

## Key Modules

- **Authentication**: Registration, login, logout, profile updates, password changes (`bcryptjs`), JWT session authentication (`HttpOnly; Secure; SameSite=None; Partitioned` cookies with CSRF origin/header verification plus in-memory Bearer token support), and isolated demo sandbox provisioning.
- **Dashboard**: Total files, storage consumed, available quota, shared/starred counts, proportional file-category breakdown (`Documents`, `Images`, `Videos`, `Audio`, `Other`), recent image preview strip, and recent activity table.
- **File & Folder Management**: Nested folders, breadcrumb navigation, list/grid toggle, search, category/date filters, sorting by name/size/date, starring, renaming, moving, and safe inline preview for images, PDFs, audio, video, and plain text/JSON/CSV/Markdown.
- **Pre-Signed Upload & Download Workflow**:
  1. Client requests a short-lived pre-signed upload URL (`POST /api/files/upload-url`).
  2. Server authenticates, validates MIME type, single-file size limit (50 MB), and user storage quota, and issues an HMAC-signed `PUT` URL targeting a unique UUID object key (`users/<ownerId>/<uuid>.<ext>`).
  3. Client streams binary bytes directly to the signed endpoint with live upload progress.
  4. Client calls `POST /api/files/complete-upload`; server verifies the stored object (`headObject`) before committing metadata.
  5. Downloads and previews require ownership or valid share token verification and issue short-lived signed `GET` URLs.
- **Expiring File Sharing**: Cryptographically random 32-byte tokens stored strictly as SHA-256 hashes (`crypto.timingSafeEqual` verification), configurable expiration windows, optional download limits, instant revocation, and public viewer (`/s/:token`).
- **Trash & Recovery**: Soft deletion preserves the stored binary object so files can be restored cleanly. Permanent deletion removes the object and reclaims storage quota.
- **Observability**: Structured JSON logs formatted for Amazon CloudWatch with automatic redaction of passwords, tokens, cookies, and pre-signed URLs.

## Running Locally

```bash
npm install
npm run dev
```

The server listens on `http://localhost:3000`. Copy `.env.example` to `.env` to configure optional MongoDB Atlas and AWS S3 production settings. Without external credentials configured, CloudVault runs out of the box using a local atomic JSON document store (`data/cloudvault-db.json`) and a path-confined private local object store (`data/objects/`).

## Documentation

- [`docs/architecture.md`](docs/architecture.md) — System topology, data models, and security controls
- [`docs/api-documentation.md`](docs/api-documentation.md) — Complete REST API reference
- [`docs/deployment-guide.md`](docs/deployment-guide.md) — Docker, ECR, ECS Fargate, ALB, and S3 deployment steps

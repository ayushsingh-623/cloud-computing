# CloudVault REST API Documentation

All API responses follow a consistent envelope:

- Success: `{ "success": true, "message": "...", "data": { ... } }`
- Error: `{ "success": false, "error": { "code": "...", "message": "...", "details": [...] } }`

State-changing cookie-authenticated requests must include `X-Requested-With: XMLHttpRequest` (or a matching same-origin `Origin` header).

## Authentication

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | Public | Register a new user account |
| POST | `/api/auth/login` | Public | Authenticate with email & password |
| POST | `/api/auth/demo` | Public | Provision an isolated sandbox workspace |
| POST | `/api/auth/logout` | Public | Clear active session cookie |
| GET | `/api/auth/profile` | Required | Get current user profile and driver info |
| PATCH | `/api/auth/profile` | Required | Update display name or password |

## Files & Folders

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/files` | Required | List files (`view`, `folder`, `search`, `category`, `dateRange`, `sortBy`, `sortOrder`) |
| POST | `/api/files/upload-url` | Required | Request short-lived pre-signed `PUT` upload URL |
| POST | `/api/files/complete-upload` | Required | Verify uploaded object (`headObject`) and commit metadata |
| GET | `/api/files/:id` | Required | Fetch single file metadata |
| GET | `/api/files/:id/download-url` | Required | Issue temporary signed `GET` download or `?mode=inline` preview URL |
| PATCH | `/api/files/:id/rename` | Required | Rename file display name |
| PATCH | `/api/files/:id/move` | Required | Move file to another folder (or `null` for root) |
| PATCH | `/api/files/:id/star` | Required | Toggle or set starred flag |
| DELETE | `/api/files/:id` | Required | Soft-delete file to Trash (object retained) |
| PATCH | `/api/files/:id/restore` | Required | Restore soft-deleted file from Trash |
| DELETE | `/api/files/:id/permanent` | Required | Permanently delete metadata, object, and share links |
| DELETE | `/api/files/trash/empty` | Required | Permanently purge all trashed files |
| GET | `/api/folders` | Required | List all folders for current user |
| POST | `/api/folders` | Required | Create a folder (`name`, optional `parentId`) |
| PATCH | `/api/folders/:id` | Required | Rename a folder |
| DELETE | `/api/folders/:id` | Required | Remove folder (moves contained files to Trash) |

## Sharing

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| POST | `/api/shares` | Required | Create expiring share link (`fileId`, `expiresInHours`, optional `maxDownloads`) |
| GET | `/api/shares` | Required | List user's share links (optional `?fileId=`) |
| DELETE | `/api/shares/:id` | Required | Revoke an active share link |
| GET | `/api/shares/:token` | Public | Validate token and inspect shared file metadata |
| GET | `/api/shares/:token/download-url` | Public | Generate temporary download URL for valid share |

## Dashboard & Health

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/dashboard/stats` | Required | Storage metrics, counts, and category breakdown |
| GET | `/api/dashboard/recent-files` | Required | Most recently accessed active files (`?limit=8`) |
| GET | `/api/health` | Public | Service health check for ALB / ECS Fargate |

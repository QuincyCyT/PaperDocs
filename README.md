# PaperlessLink

Central paper document management for a small office: upload, organize, search, share, and retrieve digital records from one repository.

PaperlessLink is now a **full-stack application**:

- **Frontend** — React 19, TypeScript, Vite 8, Tailwind CSS 4.
- **Backend** — Node.js, Express 5, TypeScript, file uploads, JSON metadata storage, and scrypt-hashed credentials.
- **Server-enforced authorization** — document access, management rights, and administrator actions are checked by the API, not just the UI.

## Features

- **Document repository** with table and tile views, sorting, and per-category/access-scope filters.
- **Upload** single or multiple files with drag-and-drop, folder assignment, access policy, tags, and description. Files are stored on the server.
- **Organization** with department folders, bulk move, bulk trash/restore, per-user stars, and confirmed permanent deletion.
- **Sharing** with organization-wide, department-only, or restricted access plus per-user view/organize grants.
- **Audit trail** for uploads, retrievals, access changes, organization, folder creation, and user administration.
- **User administration** for administrators: add accounts, change roles, and suspend/restore access.
- **Authentication** with server-validated passwords, remember-me sessions, and administrator-assisted password help.
- **Persistence** so uploads, edits, users, and activity survive restarts and are shared between browsers.
- **Accessibility**: keyboard-operable views, focus-managed dialogs, labeled controls, visible focus states, and reduced-motion support.
- **Responsive layout** with a mobile navigation drawer and slide-in document inspector.
- **Single-server production mode**: the built frontend is served by the API.

## Demo accounts

The seeded account password is **`paperless123`** (configurable with `DEMO_PASSWORD`). Sign in with any of these accounts:

| Name             | Email                             | Role            | Department             |
| ---------------- | --------------------------------- | --------------- | ---------------------- |
| Elena Navarro    | `e.navarro@paperlesslink.local`   | Administrator   | Records Administration |
| Marcus Tan       | `m.tan@paperlesslink.local`       | Department Lead | Finance & Payroll      |
| Priya Mendoza    | `p.mendoza@paperlesslink.local`   | Department Lead | Human Resources        |
| David Reyes      | `d.reyes@paperlesslink.local`     | Staff           | Operations             |
| Claire Alcantara | `c.alcantara@paperlesslink.local` | Department Lead | Legal & Compliance     |

The demo opens signed out. Use the account menu to switch users (demo-only, can be disabled) or reset the seeded repository.

## Getting started

Requires Node.js **20.19+** (20.x line) or **22.12+**.

```bash
npm install
npm run dev
```

`npm run dev` starts both processes:

- Frontend: <http://localhost:3000>
- API: <http://localhost:4000>

The Vite dev server proxies `/api` to the backend, so no frontend URL configuration is required during development.

### Configuration

Defaults work without any configuration. To customize the API, copy `backend/.env.example` to `backend/.env` and adjust:

| Variable            | Default                 | Purpose                                                     |
| ------------------- | ----------------------- | ----------------------------------------------------------- |
| `PORT`              | `4000`                  | API port.                                                   |
| `CLIENT_ORIGIN`     | `http://localhost:3000` | Allowed CORS origins, comma-separated.                      |
| `DATA_DIR`          | `backend/data`          | Metadata directory (relative to `backend/`).                |
| `UPLOADS_DIR`       | `backend/uploads`       | Uploaded binary directory (relative to `backend/`).         |
| `DEMO_PASSWORD`     | `paperless123`          | Password for seeded accounts and accounts added through UI. |
| `SESSION_TTL_HOURS` | `12`                    | Session lifetime.                                           |
| `ALLOW_DEMO_SWITCH` | `true`                  | Enables the account-switch menu endpoint.                   |
| `ALLOW_DEMO_RESET`  | `true`                  | Enables the reset-demo endpoint.                            |
| `MAX_UPLOAD_MB`     | `25`                    | Maximum size per uploaded file.                             |
| `MAX_UPLOAD_FILES`  | `10`                    | Maximum files per upload request.                           |

The login page validates credentials against the API and supports remember-me sessions. Demo passwords are not displayed in the UI; use the seeded accounts above or the password configured through `DEMO_PASSWORD`.

### Production build

```bash
npm run build
npm start
```

`npm start` serves the built frontend from `frontend/dist` and the API from the same Express server at <http://localhost:4000>. Set `CLIENT_ORIGIN` to the deployed origin if you host the frontend separately.

### Scripts

| Command                | Description                                                      |
| ---------------------- | ---------------------------------------------------------------- |
| `npm run dev`          | Start the API and Vite dev server together.                      |
| `npm run dev:backend`  | Start only the API with watch mode.                              |
| `npm run dev:frontend` | Start only the Vite dev server.                                  |
| `npm run build`        | Type-check and build the frontend, then compile the backend.     |
| `npm start`            | Run the compiled API (also serves `frontend/dist` when present). |
| `npm run typecheck`    | Type-check both workspaces.                                      |
| `npm test`             | Run frontend Vitest and backend Node test suites.                |
| `npm run test:watch`   | Run frontend tests in watch mode.                                |
| `npm run format`       | Format the repository with Prettier.                             |
| `npm run format:check` | Verify formatting (used by CI).                                  |
| `npm run clean`        | Remove build output directories.                                 |

## Project structure

```text
backend/
  src/
    app.ts                 Express app, CORS, static frontend serving
    index.ts               Server bootstrap and graceful shutdown
    config.ts              Environment configuration
    auth.ts                Password hashing, sessions, auth middleware
    access.ts              Server-side access/management rules and helpers
    store.ts               JSON repository store and atomic writes
    snapshot.ts            User-scoped repository snapshot
    types.ts               Backend domain types
    data/seedData.ts       Seeded users, folders, documents, activity
    routes/
      auth.ts              Login, logout, demo account switching, directory
      users.ts             Administrator user management
      folders.ts           Folder creation
      documents.ts         Upload, download, access, organize, trash, delete
      repository.ts        Snapshot and demo reset
    *.test.ts              Backend unit tests
  data/                    Generated metadata (gitignored)
  uploads/                 Generated uploaded binaries (gitignored)

frontend/
  src/
    api/client.ts          Typed API client and session token storage
    components/            Reusable UI and views
    hooks/useRepository.ts Server-backed repository state
    types/dms.ts           Shared client domain types
    utils/                 Formatting, filters, access display, record IDs
    App.tsx                Screen composition and view state
    test/                  Shared test factories
  dist/                    Production build (gitignored)
```

## Data and persistence

- Repository metadata is stored in `backend/data/repository.json`.
- Uploaded files are stored in `backend/uploads/` using generated document IDs.
- Metadata writes use a temporary file plus rename to avoid partial JSON.
- Seeded documents have no real binary. Downloading one produces a plain-text record summary with its metadata.
- **Reset Demo Data** (or `POST /api/repository/reset`) restores the seed repository and deletes uploaded binaries.
- Sessions are held in API memory, so restarting the API signs everyone out.

## API overview

All routes except health, login, and the public directory require an `Authorization: Bearer <token>` header. Media URLs can also use `?token=` because browser preview elements cannot set headers.

| Method   | Route                         | Purpose                                      |
| -------- | ----------------------------- | -------------------------------------------- |
| `GET`    | `/api/health`                 | Health check.                                |
| `GET`    | `/api/auth/users`             | Public active-account directory for sign-in. |
| `POST`   | `/api/auth/login`             | Validate email/password and issue a token.   |
| `GET`    | `/api/auth/me`                | Current account.                             |
| `POST`   | `/api/auth/logout`            | Invalidate the current token.                |
| `POST`   | `/api/auth/switch/:userId`    | Demo-only account switch.                    |
| `GET`    | `/api/repository`             | Accessible snapshot for the current user.    |
| `POST`   | `/api/repository/reset`       | Demo-only reseed.                            |
| `POST`   | `/api/folders`                | Create a folder.                             |
| `POST`   | `/api/users`                  | Administrator: add an account.               |
| `PATCH`  | `/api/users/:id`              | Administrator: change role/status.           |
| `POST`   | `/api/documents`              | Multipart upload.                            |
| `GET`    | `/api/documents/:id/file`     | Stream the binary or a metadata summary.     |
| `PATCH`  | `/api/documents/:id/access`   | Update access scope and grants.              |
| `PATCH`  | `/api/documents/:id/organize` | Update title, folder, tags, description.     |
| `POST`   | `/api/documents/:id/star`     | Toggle the current user's bookmark.          |
| `POST`   | `/api/documents/:id/trash`    | Move to Trash.                               |
| `POST`   | `/api/documents/:id/restore`  | Restore from Trash.                          |
| `POST`   | `/api/documents/:id/retrieve` | Record a retrieval.                          |
| `DELETE` | `/api/documents/:id`          | Permanently delete a trashed record.         |
| `POST`   | `/api/documents/bulk-move`    | Move multiple records.                       |
| `POST`   | `/api/documents/bulk-trash`   | Trash or restore multiple records.           |
| `POST`   | `/api/documents/bulk-delete`  | Permanently delete multiple records.         |

## Security notes

Implemented:

- Passwords are hashed with scrypt and compared using timing-safe equality.
- Bearer sessions expire after `SESSION_TTL_HOURS`; suspended accounts lose access immediately.
- Passwords are never written to browser storage. Only opaque session tokens are stored.
- Document visibility, edit rights, bulk actions, and user administration are enforced by the API.
- Upload limits, filename sanitization for on-disk paths, and generic 404s for inaccessible records.
- Login rate limiting per IP/email (10 attempts per minute).
- CORS restricted to configured origins.

Still required before production:

- **HTTPS** and secure token storage. Tokens currently live in `localStorage` when “Remember me” is enabled, otherwise in `sessionStorage`; media URLs include them as a query parameter.
- **Disable demo switches and reset** (`ALLOW_DEMO_SWITCH=false`, `ALLOW_DEMO_RESET=false`) and rotate `DEMO_PASSWORD`.
- **Database and object storage** (PostgreSQL + S3-compatible storage) instead of single-process JSON and local disk.
- **Malware scanning, encryption at rest, versioning, retention automation, legal hold, and backups.**
- **Pagination/indexed search** for large repositories.
- **CSRF/XSS hardening, audit-log immutability, and centralized monitoring.**

## License

Private project. Add a license before distributing.

---
trigger: always_on
description: Architecture, database, security, and UI rules for TestCaseMgmtApp
---

# TestCaseMgmtApp — Architecture & Engineering Rules

## 1. Tech Stack & Pinned Versions
- **Workspace Root:** `C:\Prog\TestCaseMgmtApp`
- **Backend:** ASP.NET Core Web API targeting **`net11.0`** (.NET SDK `11.0.100`).
- **ORM & Database:** Entity Framework Core **`11.0.0`** with MS SQL Server (`Microsoft.EntityFrameworkCore.SqlServer`).
- **API Docs (Development):** Enable OpenAPI with an interactive test UI (Swagger UI or Scalar) in Development for endpoint verification.
- **Frontend:** React + Vite + TypeScript + Tailwind CSS + Lucide React icons (Node.js `24.12.0`).
- **Folder Structure:**
  - `/backend` — ASP.NET Core Web API project (`TestCaseMgmt.Api`)
  - `/frontend` — Vite React TypeScript app

## 2. Configuration, Database & Deployment Readiness
- **Never hardcode** connection strings, JWT secrets, or upload paths in source code.
- Store local dev settings ONLY in `backend/appsettings.Development.json`:
  - `ConnectionStrings:DefaultConnection`:
    `Server=localhost;Database=TestCaseManagerDb;Trusted_Connection=True;TrustServerCertificate=True;`
  - `Storage:UploadsPath`: `C:\TestCaseManagerData\Uploads` (strictly **outside** the repository folder so deployments never overwrite or expose files).
- Keep `backend/appsettings.json` environment-agnostic with empty/placeholder connection and storage values so deploying to an internal server (IIS/Kestrel with SQL Authentication or a configured app-pool identity) only requires updating `appsettings.Production.json` or environment variables.
- Manage ALL schema changes exclusively via EF Core Migrations (`dotnet ef migrations add` / `dotnet ef database update`).

## 3. Core Data Modeling Rules (Strict)
- **Multi-Project Isolation:**
  - `Projects.Code` must be unique, uppercase, 2–10 alphanumeric chars (e.g., `CORE`, `PAY`), backed by a **unique index**.
  - `Projects.NextCaseNumber` (int, default `1`) generates human-readable keys like `PAY-101`.
  - **Concurrency-Safe Case Numbering:** When creating a test case (Slice 2+), increment `NextCaseNumber` atomically in SQL Server using a single `UPDATE Projects SET NextCaseNumber = NextCaseNumber + 1 OUTPUT DELETED.NextCaseNumber WHERE Id = @projectId` inside the transaction, and enforce a **unique index** on `TestCases(ProjectId, CaseNumber)`.
- **Infinite Module Nesting (Single Table):**
  - Use ONE self-referencing `Modules` table (`Id`, `ProjectId`, `ParentId` nullable FK to `Modules.Id`, `Name`, `Description`, `SortOrder`, `DeletedAt`, `CreatedAt`).
  - NEVER create separate `SubModules` or `SubSubModules` tables.
  - **Sibling Uniqueness:** Add a SQL Server **filtered unique index** on `Modules(ProjectId, ParentId, Name) WHERE DeletedAt IS NULL` so duplicate sibling names cannot exist (and path-based Excel/CSV imports stay deterministic).
  - **Tree Loading Strategy:** Load all active modules for a project in a single query (`WHERE ProjectId = @projectId`) and assemble the nested tree in C# memory. Do NOT use recursive CTEs for standard tree reads.
  - **Recursion Only Where Needed:** Use a Recursive CTE (or verified ancestor walk) strictly for:
    1. Server-side **cycle detection** before moving/reparenting a module (target `ParentId` must not be the module itself or any of its descendants).
    2. **Cascading soft-delete** of a module and all of its descendants.
- **SQL Server Cascade Safety:** Configure `DeleteBehavior.Restrict` (or `NoAction`) on self-referencing `Modules.ParentId` and any multi-path foreign keys (`CreatedBy`, `AssignedTo`, `ProjectId`) so migrations never fail with SQL Server "multiple cascade paths" errors.
- **Soft Delete:** Use nullable `DeletedAt` (`DateTime?`) on `Projects`, `Modules`, and `TestCases` with EF Core Global Query Filters (`DeletedAt == null`). Note for Trash Restore (Slice 4): if a restored module conflicts with an existing active sibling name, automatically append ` (Restored)` (or numeric suffix).
- **Optimistic Concurrency (Slice 2+):** Add a SQL Server `[Timestamp]` `byte[] RowVersion` column on `TestCases` so concurrent edits return `409 Conflict` instead of silently overwriting each other.
- **Test Run Snapshots (Slice 3+):** `TestRunItems` must store a frozen JSON snapshot (`SnapshotJson`) of title, preconditions, and steps when the run is created so future edits never alter historical results.

## 4. Security, Auth & Uploads
- Hash passwords using `ASP.NET Core Identity PasswordHasher<User>` or BCrypt. Authenticate API requests with JWT Bearer tokens.
- Include `MustChangePassword` (`bool`) on `Users`. Seeded local admin accounts MUST set `MustChangePassword = true` and require a password change on first login before accessing normal endpoints (except `POST /api/auth/change-password` and `GET /api/auth/me`).
- Enforce Project-level RBAC (`Admin`, `QALead`, `Tester`, `Viewer`).
- Use EF Core LINQ or strictly parameterized SQL only; never concatenate user input into SQL strings.
- **Uploads (Slice 3+):** Validate allowed MIME types/extensions (e.g., PNG, JPEG, WebP) and max file size (e.g., 5 MB). Save with generated GUID filenames under `Storage:UploadsPath` and serve ONLY through an authenticated API endpoint (`GET /api/attachments/{id}`), never as public static files.
- Configure Development CORS to allow only the Vite dev server origin (`http://localhost:5173`).

## 5. Corporate UI/UX Standards
- Clean, high-density enterprise aesthetic inspired by TestRail and Qase (neutral slate/white surfaces, crisp borders, indigo accents, clear status pills: Green=Pass, Red=Fail, Amber=Blocked, Gray=Untested).
- **3-Pane Repository Workspace:**
  - Top bar: Global Project Switcher dropdown, primary navigation (`Repository`, `Test Runs`, `Dashboard`, `Trash`), and user menu.
  - Left pane (scrollable/resizable): Collapsible nested module tree with expand/collapse chevrons, live case-count badges (`0` in Slice 1b until Slice 2 adds `TestCases`), inline `+` to create child sub-modules, and context menu (`Rename`, `Add Sub-module`, `Move`, `Delete`).
  - Center pane: Full clickable breadcrumb path, search/filter bar, toggle between **Nested View** (selected module + sub-modules) and **Folder View** (selected module only), and inline Quick-Add Case input (Slice 2).
  - Right slide-over drawer (Slice 2): View/edit test case details and steps without losing scroll position in the tree.

## 6. Delivery Roadmap & Execution Workflow
- Always present an Implementation Plan and wait for explicit approval before writing code for any slice.
- Work strictly one vertical slice at a time:
  - **Slice 1a:** Backend foundation (schema, migration, seeder, auth + forced password change, projects, module tree API).
  - **Slice 1b:** Frontend shell (login + change-password modal, project dashboard, 3-pane workspace with infinite module tree).
  - **Slice 2:** Test cases, plain steps (defer `SharedSteps` to a later phase), `RowVersion` concurrency, simple `TestCaseHistory`, right slide-over drawer, quick-add, Nested/Folder toggle, priority/type/tags.
  - **Slice 3:** Test runs, JSON snapshots, execution statuses, clipboard paste-to-upload screenshots.
  - **Slice 4:** Dashboard metrics, Trash Bin with recursive restore, user management, and path-aware CSV/Excel import-export *(import can be moved right after Slice 2 if migrating existing Excel suites early)*.
- After every slice, verify `dotnet build` (and `npm run build` for frontend slices) passes with zero errors.

## 7. Additional Rules
- **Module name length:** `Modules.Name` is `nvarchar(200)` and required, so it can be part of the filtered unique index.
- **Secrets in git:** Add `backend/appsettings.Development.json` to `.gitignore`. Commit a `backend/appsettings.Development.example.json` with placeholder values instead.
- **Cascading soft-delete:** When a module is soft-deleted, set the same `DeletedAt` timestamp on the module and all its descendants (and their test cases), so a later "restore branch" restores only what was deleted together.
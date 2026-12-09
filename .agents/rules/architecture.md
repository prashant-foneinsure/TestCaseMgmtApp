---
trigger: always_on
description: Core architecture, database modeling, security, and UI rules for TestCaseMgmtApp (QA + Requirements + Work Items ALM)
---

# TestCaseMgmtApp — Architecture & Engineering Rules

## 1. Tech Stack & Pinned Versions
- **Workspace Root:** `C:\Prog\TestCaseMgmtApp`
- **Target Scale:** ~35–40 internal users (QA, Developers, Leads, Viewers).
- **Backend (`/backend`):** ASP.NET Core Web API (`TestCaseMgmt.Api`) targeting **`net11.0`** (.NET SDK `11.0.100`).
- **ORM & Database:** Entity Framework Core **`11.0.0`** with MS SQL Server (`Microsoft.EntityFrameworkCore.SqlServer`, `Microsoft.EntityFrameworkCore.Design`).
- **API Docs (Development):** OpenAPI + Scalar UI enabled in Development (`http://127.0.0.1:5220/scalar/v1`).
- **Frontend (`/frontend`):** React + Vite + TypeScript + Tailwind CSS + Lucide React (Node.js `24.12.0`).
- **Local Dev Routing:** Backend listens on `http://127.0.0.1:5220`; Vite dev server runs on `http://127.0.0.1:5173` and proxies `/api` to `http://127.0.0.1:5220` (avoiding Windows `localhost` IPv6 issues).

## 2. Configuration, Database & Deployment Readiness
- **Never hardcode** connection strings, JWT secrets, or file upload paths in source code.
- Local dev settings live ONLY in `backend/appsettings.Development.json` (gitignored):
  - `ConnectionStrings:DefaultConnection`:
    `Server=localhost;Database=TestCaseManagerDb;Trusted_Connection=True;TrustServerCertificate=True;`
  - `Storage:UploadsPath`: External directory strictly **outside** the repository folder (e.g., `C:\TestCaseManagerData\Uploads`).
- Keep `backend/appsettings.json` environment-agnostic with placeholder keys so deploying to an internal server (IIS/Kestrel + SQL Server using SQL Auth or a configured App Pool identity) requires only a config swap in `appsettings.Production.json` or environment variables.
- Manage ALL schema and data migrations exclusively via EF Core Migrations (`dotnet ef migrations add` / `dotnet ef database update`).

## 3. Core Data Modeling Rules (Strict)

### 3.1 Multi-Project Isolation & Human-Readable Key Format
- `Projects.Code` is unique, uppercase, 2–10 alphanumeric chars (e.g., `CORE`, `PAY`), enforced by a **unique index**.
- **Two Separate Atomic Counters & Key Formats (Zero Collisions):**
  - **Work Items (Epics, Requirements, Stories, Tasks, Bugs):** `{Project.Code}-{WorkItemNumber}` (e.g., `CORE-123`).
    - Backed by `Projects.NextWorkItemNumber` (int, default `1`).
    - Increment atomically in SQL inside a transaction:
      `UPDATE Projects SET NextWorkItemNumber = NextWorkItemNumber + 1 OUTPUT DELETED.NextWorkItemNumber WHERE Id = @projectId`
    - Enforce a **unique index** on `WorkItems(ProjectId, WorkItemNumber)`.
    - One shared key sequence across all work item types so reclassifying a Task into a Bug or Story never changes its key.
  - **Test Cases:** `{Project.Code}-TC{CaseNumber}` (e.g., `CORE-TC123`).
    - Backed by `Projects.NextCaseNumber` (int, default `1`) with the same atomic `UPDATE ... OUTPUT DELETED.NextCaseNumber` pattern.
    - Enforce a **unique index** on `TestCases(ProjectId, CaseNumber)`.
    - **Slice 6a Key Migration Rule:** Before inserting any `WorkItems`, update test-case key generation to `{Code}-TC{CaseNumber}` and run a one-time EF Core migration SQL backfill rewriting existing `TestCases.CaseKey` values from `{Code}-{CaseNumber}` to `{Code}-TC{CaseNumber}`. Leave existing `TestRunItems.CaseKeySnapshot` rows untouched to preserve historical run immutability.

### 3.2 QA Domain (Completed in Slices 1–4)
- **Infinite Module Nesting (Single Table):**
  - `Modules.Name` is `nvarchar(200)` and required, so it can be part of the filtered unique index.
  - A cascading soft-delete sets the same `DeletedAt` timestamp on the module and all its descendants (and their test cases), so "restore branch" restores only what was deleted together.
  - ONE self-referencing `Modules` table (`Id`, `ProjectId`, `ParentId`, `Name`, `Description`, `SortOrder`, `DeletedAt`, `CreatedAt`). NEVER create separate `SubModules` or `SubSubModules` tables.
  - Filtered unique index on `Modules(ProjectId, ParentId, Name) WHERE DeletedAt IS NULL`. On Trash restore, auto-append ` (Restored)` if a sibling name collision occurs.
  - Load all active modules for a project in a single query and assemble the nested tree in C# memory. Use Recursive CTEs strictly for (1) move cycle prevention and (2) cascading soft-delete.
- **Test Cases & Steps:**
  - `TestCases` uses `[Timestamp] byte[] RowVersion` (return `409 Conflict` on stale edits), `TestCaseHistory`, and plain ordered `TestSteps` (`ExpectedResult` is optional/nullable; `SharedSteps` remains deferred).
- **Test Runs & Frozen Snapshots:**
  - `TestRunItems` stores frozen snapshots (`ModulePathSnapshot`, `CaseKeySnapshot`, `TitleSnapshot`, `PreconditionsSnapshot`, `StepsJsonSnapshot`, `PrioritySnapshot`) so edits to master test cases never alter historical execution records.

### 3.3 Unified Work Items & Traceability Domain (Slices 6–9)
- **Single Unified `WorkItems` Table (No Separate Requirements Table):**
  - Store Epics, Requirements, Stories, Tasks, and Bugs in ONE `WorkItems` table with:
    - `Id`, `ProjectId`, `WorkItemNumber`, `WorkItemKey` (`CORE-123`)
    - `Type`: `Epic` | `Requirement` | `Story` | `Task` | `Bug`
    - `ParentId`: nullable self-referencing FK to `WorkItems.Id` (`DeleteBehavior.Restrict`) enabling `Epic -> Requirement/Story -> Task/Bug` hierarchies with server-side cycle prevention on reparenting.
    - `Title`, `Description` (nullable), `AcceptanceCriteria` (nullable — used primarily by Requirements/Stories)
    - `Status` (fixed v1 workflow): `Backlog` | `ToDo` | `InProgress` | `InReview` | `Done`
    - `Priority`: `Low` | `Medium` | `High` | `Critical`
    - `AssigneeUserId` (nullable FK to `Users`), `CreatedByUserId`, `UpdatedByUserId`
    - `RowVersion` (`[Timestamp] byte[]`) — mandatory optimistic concurrency check returning `409 Conflict` on simultaneous edits or Kanban drag-and-drop updates.
    - `CreatedAt`, `UpdatedAt`, `DeletedAt` (soft-delete with Global Query Filter `DeletedAt == null`).
  - **Do NOT share the `Modules` tree with Requirements or Work Items.** Requirements use their own `WorkItems.ParentId` hierarchy and connect to test cases via explicit links.
- **Status History & Comments (Slice 6a):**
  - `WorkItemHistory`: `Id`, `WorkItemId`, `ChangedByUserId`, `ChangedAt`, `FieldName`, `OldValue`, `NewValue`, `Summary` — must record who moved or edited a ticket and when.
  - `WorkItemComments`: `Id`, `WorkItemId`, `AuthorUserId`, `Body`, `CreatedAt`, `UpdatedAt`, `DeletedAt` — lightweight discussion thread on every work item.
- **Strict Foreign Key Traceability (NO Polymorphic TargetType/TargetId Link Tables):**
  - `WorkItemTestCases` (Slice 7): Strict many-to-many join table (`WorkItemId`, `TestCaseId`, `CreatedByUserId`, `CreatedAt`) with composite PK `(WorkItemId, TestCaseId)` and `DeleteBehavior.Restrict` on both FKs. Powers Requirement ↔ Test Case links and coverage indicators.
  - `TestRunItems.LinkedWorkItemId` (Slice 8): Nullable FK directly on `TestRunItems` referencing `WorkItems.Id` (`DeleteBehavior.Restrict`). Placed on `TestRunItems` (NOT on `WorkItems`) so multiple failed test run items across different runs can link to the same open Bug.
  - **Fail -> Bug Rule (One-Click, Never Automatic):** Failing a test in a Test Run MUST NOT auto-create bugs silently. Instead, offer a one-click **"Create Bug"** action pre-filled with failure notes, test case link, and run screenshots, AND detect open bugs already linked to that test case to offer **"Link to Existing Bug"**.

### 3.4 SQL Server Safety & Soft Deletes
- Configure `DeleteBehavior.Restrict` (or `NoAction`) on all self-referencing FKs (`Modules.ParentId`, `WorkItems.ParentId`) and multi-path foreign keys (`ProjectId`, `CreatedByUserId`, `UpdatedByUserId`, `AssigneeUserId`, `LinkedWorkItemId`) to avoid SQL Server "multiple cascade paths" migration errors.
- Apply EF Core Global Query Filters (`DeletedAt == null`) on `Projects`, `Modules`, `TestCases`, `TestRuns`, `WorkItems`, and `WorkItemComments` (keeping `TestRunItems` filtered only by `TestRun`/`Project` soft-delete so frozen run history stays intact).

## 4. Security, Auth & RBAC
- Use EF Core LINQ or strictly parameterized SQL only; never concatenate user input into SQL strings.
- **Authentication:** Username-based login (`Users.Username` required and unique; `Users.Email` optional/nullable), passwords hashed with `PasswordHasher<User>` (or BCrypt), JWT Bearer tokens. Enforce `MustChangePassword` on seeded/reset accounts.
- **Project-Level RBAC:**
  - `Admin`: Full project control (settings, members, work items, test repo, runs, trash).
  - `QALead`: Full QA repo, runs, trash restore, and work item management.
  - `Tester`: Create/edit test cases, execute runs, log/edit bugs and work items, comment.
  - `Developer` *(added in Slice 6a)*: Create/edit/transition work items and comment; read-only access to Test Repository and Test Runs (cannot alter test repository structure or QA settings).
  - `Viewer`: Read-only access across the project.
  - System `Admin` users retain full access across all projects.
- **Attachments:** Validate MIME type/extension (`png`, `jpg`, `jpeg`, `webp`) and max size, store randomized GUID filenames under `Storage:UploadsPath`, and serve strictly through authenticated API endpoints (`GET /api/attachments/{id}`).
- Restrict Development CORS strictly to local Vite origins (`http://127.0.0.1:5173`, `http://localhost:5173`).

## 5. Corporate UI/UX & 2-Level Navigation Architecture
- Clean, high-density enterprise aesthetic (slate/white surfaces, crisp borders, indigo primary accents, clear semantic status pills).
- **Level 1 — Top Bar (Global Context & Product Pillars):**
  - Left: App Brand + Global Project Switcher dropdown (`CORE`, `PORTAL`, etc.).
  - Center-Left Product Pillar Switcher:
    - **Requirements** (Requirement tree `Epic -> Requirement/Story` + test coverage indicators)
    - **Issues** (Unified work-item list + Kanban board)
    - **Testing** (Existing QA suite: Repository, Test Runs, Dashboard, Trash)
  - Right: Team, Users (Admin), and User Menu.
- **Level 2 — Slim Collapsible Left Icon Rail + Pillar Context Sidebar:**
  - Keep the far-left pillar sub-navigation rail slim (`~56px` icon-only with tooltips, collapsible/expandable) so wide tables and trees remain comfortable on 13"–14" laptop screens.
  - **Testing Pillar Rail:** `Repository`, `Test Runs`, `Dashboard`, `Trash` (pairing `Repository` with the collapsible `Modules` tree).
  - **Requirements Pillar Rail:** `Requirement Tree` / `Coverage` views.
  - **Issues Pillar Rail:** `All Issues` (List), `Board` (Kanban — Slice 9), quick filters (`Bugs`, `My Issues`).
- **Right Slide-Over Drawers:** Inspect and edit test cases or work items (details, acceptance criteria, linked items, comments, history) without losing scroll position in trees, lists, or boards.

## 6. Scope Guardrails (Deferred Out of v1)
To keep maintenance sustainable, do **NOT** build these in Slices 5–9 unless explicitly requested later:
- `WorkItemLinks` (`Blocks`, `Relates`, `Duplicates`) — defer until after Slice 9.
- Sprints / iterations, story points / velocity charts, Gantt charts, time tracking.
- Custom per-project workflows or custom dynamic fields.
- Email/Slack/push notifications.
- Per-work-item-type permission matrices.
- `SharedSteps` in Test Cases.

## 7. Delivery Roadmap & Execution Workflow
- Always start a new slice by presenting an **Implementation Plan** and waiting for explicit approval before writing code.
- Work strictly one vertical slice per session.
- Verify `dotnet build` (backend) and `npx tsc --noEmit && npm run build` (frontend) pass with zero errors before finishing any slice.

### Slice Status & Sequence
- **Slices 1a–4b (Completed):** Auth (username login), Multi-Project, Infinite Module Tree, Test Case Repository (history, concurrency, optional step expected results), Test Runs (frozen snapshots, clipboard screenshots), Dashboard, Trash Restore, User/Member Management, Bulk "Paste from AI" & Excel/CSV Import/Export.
- **Slice 5 (Next — Frontend Only):** Navigation refactor — top-bar Product Pillars (`Testing`, `Requirements`, `Issues`) + slim collapsible left icon rail for `Testing` sub-views (`Repository`, `Test Runs`, `Dashboard`, `Trash`) + clean placeholders for `Requirements` and `Issues`.
- **Slice 6a (Backend):** `WorkItems`, `WorkItemHistory`, `WorkItemComments`, `Projects.NextWorkItemNumber`, `RowVersion` concurrency, `Developer` project role, `TestCases.CaseKey` backfill to `{Code}-TC{Number}`, and Work Items REST APIs.
- **Slice 6b (Frontend):** **Issues** pillar list view (search, filters, inline status/assignee updates) + right slide-over detail drawer with acceptance criteria, comments, and status history.
- **Slice 7 (Full Stack):** `WorkItemTestCases` join table + **Requirements** pillar tree (`Epic -> Requirement/Story`), test-case link picker, and coverage indicators (pass/fail/uncovered).
- **Slice 8 (Full Stack):** `TestRunItems.LinkedWorkItemId` + Test Run execution runner **Fail -> Create Bug / Link Existing Bug** flow pre-filled with failure notes and screenshots.
- **Slice 9 (Frontend + Minor Backend if needed):** Fixed-status Kanban Board (`Backlog`, `ToDo`, `InProgress`, `InReview`, `Done`) with drag-and-drop and `409 Conflict` `RowVersion` handling.
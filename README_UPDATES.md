# BCAS Library Management System — Weekly Update & Change Log

This document tracks the complete, chronological development history of the **BCAS Library Management System** (`bcas-library-webapp`), organized into weekly release sprints from the initial baseline through the current week.

> **Timezone Reference:** Exact build/deployment timestamps are recorded in **PST (UTC-08:00)**.  
> For local setup and Cloudflare Workers deployment instructions, see [`README.md`](./README.md).

---

## Weekly Release Summary

| Release Window | Date Range | Focus & Highlights | Key Modules / Routes | Migrations |
| :--- | :--- | :--- | :--- | :--- |
| **Pre-Sprint Baseline** | Prior to Nov 23, 2026 | Core schema, Book catalog, QR circulation, Public kiosk, RBAC, School Years, CSV Import, Violations, Activity Logs & Delete Archive | `/`, `/borrow`, `/user/*`, `/api/time` | `001`–`007` |
| **Weekly Update 1** | **Nov 23 – Nov 28, 2026** | Separate **Borrow** & **Return** Transaction Submenus, **Additional Library Materials** (Magazines, Journals, Newspapers, Theses, Other), **Login Page Redesign** & **BCAS Logo Branding** | `/`, `/user/transactions/borrow`, `/user/transactions/return`, `/user/books`, `lib/materials.ts` | `008` |
| **Weekly Update 2** | **Nov 29 – Dec 5, 2026** | **Monthly & Year Overall Reports**, Comparative **Bar Graphs**, **Maps & Globes** Materials, **20-Minute Auto-Logout**, **Book Cover Image Upload**, **Login Attempt Limiting** & Login Cleanup | `/`, `/user/reports`, `/user/books`, `/user/scan`, `/borrow`, `lib/reports-period.ts`, `lib/book-covers.ts`, `hooks/use-idle-logout.ts`, `app/auth/actions.ts` | `009`, `010` |
| **Weekly Update 3** | **Dec 6, 2026** *(Current Week)* | Reusable **Shelf Locations & Separated Sections**, **Learning Resources by Grade Level**, **Unified System Dashboard Overhaul**, **Dev Server Cold-Boot Stability Fix** & Weekly Changelog | `/user`, `/user/learning-resources`, `/user/settings?tab=shelf-locations`, `/user/books`, `components/dashboard/*` | `011`, `012` |

---

## Pre-Sprint Baseline (Prior to November 23, 2026)

**Migrations:** `001_initial_schema.sql` through `007_fix_school_year_rpc.sql`

Before the weekly feature sprints began, the foundational platform established core library operations:
- **001 — Core Schema & Catalog**: PostgreSQL tables (`books`, `classifications`, `students`, `borrowing_transactions`, `library_visits`, `notifications`, `staff`), reporting views, QR scanner/label printing (`/user/scan`), and staff workspace layout (`/user/layout.tsx`).
- **002 — Self-Service Kiosk**: Anonymous RLS policies enabling student self-service lookup and borrowing at `/borrow`.
- **003 — Cascading Book Deletion**: Updated `borrowing_transactions.book_id` foreign key to `ON DELETE CASCADE` so retired titles can be cleanly removed.
- **004 — RBAC, School Years, Bulk Import & Excel Reports**: Added `Admin` / `Librarian` / `Staff` role permissions (`lib/permissions.ts`), School Year management (`/user/settings`), CSV bulk import (`/user/import`), live print previews, and multi-sheet `.xlsx` exports (`lib/reports-excel.ts`).
- **005 — Activity Audit Logs, Archive & Server Clock**: Added full audit logging (`/user/logs`), soft-delete archive with restore (`/user/archive`), transaction staff attribution (`handled_by_*`), and server-anchored time synchronization (`/api/time`, `lib/server-clock.ts`).
- **006 — Student Violation Policy**: Replaced monetary fines with configurable warning and progressive borrowing-ban escalation rules (`lib/supabase/violations.ts`).
- **007 — School Year RPC Hardening**: Hardened `set_active_school_year()` with explicit `WHERE` clauses and safe summary calculations.

---

## Weekly Update 1 — November 23 – November 28, 2026

**Sprint Theme:** *Circulation Workflow Separation, Expanded Library Materials & Login Branding*  
**Database Migration:** `supabase/migrations/008_additional_material_types.sql`

### 1. Dedicated Borrow & Return Transaction Submenus
- Restructured the sidebar **Transactions** item into an expandable group with three focused routes:
  - **All Transactions** (`/user/transactions`)
  - **Borrow** (`/user/transactions/borrow`)
  - **Return** (`/user/transactions/return`)
- Created `components/transactions/transaction-subnav.tsx` for quick switching between transaction desks, allowing staff to focus on checkouts or returns without filter clutter.

### 2. Additional Library Materials Catalog Expansion
- Expanded the library collection beyond books to support **Magazines**, **Journals**, **Newspapers**, **Theses**, and **Other Materials**.
- Added `lib/materials.ts` defining canonical material metadata: plural labels, format-appropriate creator fields (*Author*, *Publisher / Editor*, *Researcher(s) / Author*, *Publication / Publisher*), tailored notes placeholders, and badge styles.
- Built a zero-migration `[Material: ...]` notes-tag fallback so non-book material types persist cleanly even before executing SQL enum updates.

### 3. Login Page Redesign & Official BCAS Logo Branding
- Updated the staff login screen (`/`) with the custom BCAS campus background (`/assets/aistudio/image_d364d63c.png`) paired with a clean contrast overlay.
- Refined the sign-in form back to a streamlined, low-clutter centered card layout for fast daily access.
- Replaced the generic book icon emblem with the official BCAS logo (`/assets/aistudio/pngfind.com-kiss-logo-png-5961706_26a4cb6e.png`), sized cleanly for desktop and mobile displays.

### Files Updated in Week 1
- `app/user/layout.tsx`, `components/transactions/transaction-subnav.tsx`
- `app/user/transactions/page.tsx`, `app/user/transactions/borrow/page.tsx`, `app/user/transactions/return/page.tsx`
- `lib/materials.ts`, `lib/supabase/books.ts`, `lib/supabase/transactions.ts`, `app/user/books/page.tsx`
- `app/page.tsx`, `public/assets/aistudio/image_d364d63c.png`, `public/assets/aistudio/pngfind.com-kiss-logo-png-5961706_26a4cb6e.png`
- `supabase/migrations/008_additional_material_types.sql`

---

## Weekly Update 2 — November 29 – December 5, 2026

**Sprint Theme:** *Period Analytics, Bar Graphs, Maps/Globes, Visual Covers & Account Security*  
**Database Migrations:** `supabase/migrations/009_maps_and_globes_material_types.sql`, `supabase/migrations/010_book_cover_image.sql`

### 1. Monthly Report Generation
- Added live **Monthly Report** generation (`components/reports/monthly-report-section.tsx`, `lib/reports-period.ts`) for any selected month and year.
- Includes calendar-week activity buckets (Days 1–7 through 29–end), month-over-month activity deltas, material-type share, classification breakdown, top borrowing students, top titles, printable layout, and complete monthly transaction ledger.

### 2. Year Overall Report & Comparative Bar Graphs
- Added **Year Overall Report** (`components/reports/year-overall-report-section.tsx`) comparing all **12 months (Jan–Dec)** and **52 calendar weeks** for any year.
- Integrated interactive grouped **Bar Graphs** (`components/charts/grouped-bar-chart-card.tsx` via Recharts) comparing **Borrowed**, **Returned**, and **Overdue** volume per month and per week, alongside peak period detection and averages.

### 3. Maps & Globes Material Support
- Expanded `LIBRARY_MATERIAL_TYPES` and Postgres enum `material_type` to include **Map** and **Globe** (`009_maps_and_globes_material_types.sql`), completing the full 8-type catalog: `Book`, `Magazine`, `Journal`, `Newspaper`, `Map`, `Globe`, `Thesis`, and `Other Material`.

### 4. Automatic 20-Minute Idle Logout
- Configured automatic session timeout at **20 minutes of inactivity** (`hooks/use-idle-logout.ts`, `IDLE_TIMEOUT_MINUTES = 20`).
- Anchored the idle timer to the server clock (`getServerNowMs` + monotonic `performance.now()`) monitoring mouse, keyboard, scroll, touch, wheel, and tab visibility events.

### 5. Book Front Cover Image Upload & Display
- Created `lib/book-covers.ts` and added front-cover upload, live preview, and removal in the Add/Edit Material form (`/user/books`).
- Validates uploaded files (`JPG`, `PNG`, `WebP`, `GIF`, max `8 MB`), resizes and compresses via Canvas (`420×600` max, WebP/JPEG data URI under ~195 KB), sanitizes image URLs, and falls back transparently to `[Cover:...]` notes encoding if migration `010` is pending.
- Displayed cover thumbnails across **Library Materials** (`/user/books`), **QR Scan** (`/user/scan`), and public **Borrow** (`/borrow`) views, and preserved covers on archive restore.

### 6. Server-Side Login Attempt Limiting & Login Screen Polish
- Added server-side login throttling in `app/auth/actions.ts` keyed by client IP and normalized Staff ID: allows up to **5 failed attempts** per **15-minute rolling window**, enforcing a **5-minute lockout** with live remaining-attempts and lockout countdown messaging.
- Removed the 20-minute idle auto-logout reminder notice from the login page (`app/page.tsx`) while keeping idle protection active inside authenticated sessions.

### Files Updated in Week 2
- `lib/reports-period.ts`, `components/reports/monthly-report-section.tsx`, `components/reports/year-overall-report-section.tsx`, `components/charts/grouped-bar-chart-card.tsx`, `app/user/reports/page.tsx`
- `hooks/use-idle-logout.ts`, `app/user/layout.tsx`
- `lib/book-covers.ts`, `lib/materials.ts`, `lib/types.ts`, `lib/supabase/books.ts`, `lib/supabase/archive.ts`
- `app/auth/actions.ts`, `app/page.tsx`, `app/user/books/page.tsx`, `app/user/scan/page.tsx`, `app/borrow/page.tsx`
- `supabase/migrations/009_maps_and_globes_material_types.sql`, `supabase/migrations/010_book_cover_image.sql`

---

## Weekly Update 3 — December 6, 2026 *(Current Week)*

**Sprint Theme:** *Physical Shelving Organization, Grade-Level Learning Resources, Executive Dashboard & Runtime Stability*  
**Database Migrations:** `supabase/migrations/011_shelf_locations.sql`, `supabase/migrations/012_book_grade_level.sql`

### 1. Reusable Shelf Locations & Separated Sections (`2026-12-06 · 13:01–13:03 PST`)
- Added a **Shelf Locations** tab under **Settings** (`/user/settings?tab=shelf-locations`, `components/settings/shelf-locations-manager.tsx`, `lib/supabase/shelf-locations.ts`).
- Modeled standing shelves with ordered, separated **Sections** (defaulting to 5 sections per shelf unit, with optional subject labels) so librarians define shelf structures once and reuse them everywhere.
- Added automatic catalog synchronization (`renameBookShelfLocations`) when shelves or sections are renamed, plus multi-tier storage (`shelf_locations` table → `activity_logs` snapshot → `localStorage`).
- Upgraded Add/Edit Material forms in `/user/books` with a grouped reusable **Shelf Location** picker (`Standing Shelf 1 · Section 3`) and added shelf filtering & search to the catalog table.

### 2. Learning Resources Organized by Grade Level (`2026-12-06 · 13:14–13:19 PST`)
- Created `lib/grade-levels.ts` introducing optional grade-level classification across **5 academic divisions**:
  - **Elementary**: Kindergarten, Grade 1 – Grade 6
  - **Junior High School**: Grade 7 – Grade 10
  - **Senior High School**: Grade 11 – Grade 12
  - **College / Tertiary**: College
  - **Cross-Level Educational**: All Grade Levels
- Left untagged materials cleanly categorized under the **General Collection**, with zero-migration `[Grade: ...]` notes fallback across create, edit, and archive restore.
- Added a dedicated **Learning Resources** sidebar page (`/user/learning-resources`) featuring division summary cards, quick grade-level filter chips, natural school-order grouping, inline grade reassignment, a batch **"Assign Existing"** modal, a direct **"Add Resource"** modal (with reusable shelf picker), and print support.
- Integrated optional **Grade Level (if applicable)** selection, grade filtering, search matching, grade badges, and a `Grade Level` CSV export column into `/user/books`.

### 3. Unified System Dashboard Overhaul (`2026-12-06 · 13:24–13:27 PST`)
- Upgraded `/user` (`app/user/page.tsx`) with dedicated dashboard modules (`components/dashboard/circulation-chart-panel.tsx`, `components/dashboard/collection-insights-row.tsx`) uniting all recent features:
  - **Header & Quick Actions**: Live server date, active School Year, registered student count, and one-click **Borrow**, **Return**, and **QR Scan** buttons.
  - **4-Column Executive KPI Strip**: **Library Materials** (available & non-book counts), **Currently Borrowed** (monthly borrows & total returns), **Overdue Returns** (48-hour due-soon alert), and **Learning Resources** (grade-level coverage).
  - **Interactive Circulation Activity Bar Chart**: Switchable across **This Year (Monthly)**, **This Month (Weekly)**, and **This Week (Daily)** comparing Borrowed, Returned, and Overdue activity with peak-period detection.
  - **Returns Watchlist**: Prioritized queue of overdue and due-within-48h loans with cover thumbnails, borrower details, exact urgency (`Xd overdue`, `Due in Xh`, `Due tomorrow`), and direct Return Desk link.
  - **Collection Insights Row**: Three live panels covering **Collection by Material Type**, **Learning Resources by Grade Division**, and **Shelves & Catalog Health** (shelf assignment %, cover upload %, library-use-only count).
  - **Upgraded Recent Transactions Table**: Segmented status tabs (**All**, **Active**, **Overdue**, **Returned**), cover thumbnails, material/grade/shelf metadata, borrowed & due/returned dates, and semantic status labels.

### 4. Build, Lockfile & Cloudflare Workers Deployment Fixes (`2026-12-06 · 15:43–20:46 PST`)
- Fixed `strCell` / `numCell` style typing in `lib/reports-excel.ts` (`Omit<CellObject, "value" | "type">`) for `write-excel-file@4.1.7` strict TypeScript compatibility, ensuring clean `next build` and ESLint passes.
- Tuned `bunfig.toml` (`networkConcurrency = 8`), restored `@opennextjs/cloudflare` (`^1.20.17`), `wrangler` (`^4.164.0`), and native `opennextjs-cloudflare build` scripts in `package.json`, and regenerated synced `bun.lock` and `package-lock.json` lockfiles so both local dev server boots and Cloudflare Workers Builds (`npm run build:cf` + `npx wrangler deploy`) complete cleanly.
- Updated the login page (`/`) background photo to the new BCAS Library shelves interior photograph (`/assets/aistudio/b6d2ef03-c00f-4734-90fc-5739936b8031_6ab6b600.jpg`).

### 5. Weekly Changelog Documentation (`2026-12-06 · 13:38–20:47 PST`)
- Authored and organized `README_UPDATES.md` into weekly sprint logs covering the Pre-Sprint Baseline, **Nov 23 – Nov 28**, **Nov 29 – Dec 5**, and **Dec 6 (Current Week)**, cross-referenced from `README.md`.

### Files Updated in Week 3
- `supabase/migrations/011_shelf_locations.sql`, `supabase/migrations/012_book_grade_level.sql`
- `lib/supabase/shelf-locations.ts`, `lib/supabase/index.ts`, `lib/grade-levels.ts`, `lib/materials.ts`, `lib/types.ts`, `lib/supabase/books.ts`, `lib/supabase/archive.ts`, `lib/reports-excel.ts`
- `components/settings/shelf-locations-manager.tsx`, `components/dashboard/circulation-chart-panel.tsx`, `components/dashboard/collection-insights-row.tsx`
- `app/page.tsx`, `app/user/page.tsx`, `app/user/layout.tsx`, `app/user/settings/page.tsx`, `app/user/books/page.tsx`, `app/user/learning-resources/page.tsx`
- `package.json`, `package-lock.json`, `bunfig.toml`, `bun.lock`, `next.config.ts`, `tsconfig.json`, `README.md`, `README_UPDATES.md`

---

## Complete Database Migration Index (`supabase/migrations/`)

| Migration | Weekly Release | Purpose | Zero-Migration Fallback |
| :--- | :--- | :--- | :--- |
| `001_initial_schema.sql` | Pre-Sprint Baseline | Core tables, enums, and reporting views | Required baseline |
| `002_allow_anon_borrow.sql` | Pre-Sprint Baseline | Public kiosk borrow RLS policies | Required baseline |
| `003_allow_delete_books.sql` | Pre-Sprint Baseline | Cascading delete on `borrowing_transactions.book_id` | Required baseline |
| `004_fines_roles_schoolyear.sql` | Pre-Sprint Baseline | Staff roles, fine settings, and school years | Required baseline |
| `005_activity_logs_archive.sql` | Pre-Sprint Baseline | Activity audit logs, delete archive, and staff attribution | Required baseline |
| `006_student_violations.sql` | Pre-Sprint Baseline | Progressive student violation & borrowing ban policy | Activity-log / local fallback |
| `007_fix_school_year_rpc.sql` | Pre-Sprint Baseline | Safe-update fix for `set_active_school_year()` RPC | Client-side summary builder |
| `008_additional_material_types.sql` | Week 1 (Nov 23–28) | Adds `Magazine`, `Journal`, `Newspaper`, `Thesis`, `Other Material` | `[Material: ...]` tag in `books.notes` |
| `009_maps_and_globes_material_types.sql` | Week 2 (Nov 29–Dec 5) | Adds `Map` and `Globe` to `material_type` enum | `[Material: ...]` tag in `books.notes` |
| `010_book_cover_image.sql` | Week 2 (Nov 29–Dec 5) | Adds `books.cover_image_url TEXT` | `[Cover:...]` tag in `books.notes` |
| `011_shelf_locations.sql` | Week 3 (Dec 6) | Creates `shelf_locations` JSONB table & RLS policies | `activity_logs` snapshot + `localStorage` |
| `012_book_grade_level.sql` | Week 3 (Dec 6) | Adds `books.grade_level TEXT` | `[Grade: ...]` tag in `books.notes` |

> **Zero-Migration Resilience:** Migrations `008`–`012` are idempotent (`IF NOT EXISTS`) and safe to execute in Supabase SQL Editor at any time. Even prior to running them on a live database, the application transparently persists new fields via structured tags or `activity_logs` snapshots and strips internal tags before displaying notes to users.

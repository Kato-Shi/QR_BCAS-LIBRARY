# BCAS Library Management System — Complete Update & Change Log

This document provides the complete, chronological record of every architectural foundation, feature release, UI/UX refinement, security enhancement, infrastructure fix, and database migration for the **BCAS Library Management System** (`bcas-library-webapp`) — from initial creation through the latest update.

> **Timestamp Convention:** All session timestamps are recorded in local time (**PST / UTC-08:00**). Pre-session baseline migrations (`001`–`007`) represent the foundational system milestones established prior to the `2026-12-06` feature expansion sprint.  
> For setup and deployment instructions, see [`README.md`](./README.md).

---

## Master Chronological Timeline

| Release / Phase | Date & Time (PST) | Summary of Changes | Key Routes / Files | Migration |
| :--- | :--- | :--- | :--- | :--- |
| **Foundation 0.1** | Initial Build (Pre-`2026-12-06`) | Core schema, Book catalog, Classifications, Students, Circulation, QR Scan & Notifications | `/`, `/user`, `/user/books`, `/user/scan`, `/user/transactions`, `/user/notifications` | `001` |
| **Foundation 0.2** | Initial Build (Pre-`2026-12-06`) | Public self-service student borrowing kiosk & anonymous RLS policies | `/borrow` | `002` |
| **Foundation 0.3** | Initial Build (Pre-`2026-12-06`) | Cascading book deletion constraint so books with past history can be deleted cleanly | `lib/supabase/books.ts` | `003` |
| **Foundation 0.4** | Initial Build (Pre-`2026-12-06`) | RBAC (`Admin` / `Librarian` / `Staff`), School Years, Fine Settings, CSV Bulk Import, Print Preview & Multi-Sheet Excel Reports | `/user/settings`, `/user/import`, `/user/reports`, `lib/permissions.ts`, `lib/reports-excel.ts` | `004` |
| **Foundation 0.5** | Initial Build (Pre-`2026-12-06`) | Activity Audit Logs, Staff Transaction Attribution, Soft-Delete Archive & Restore, Server Clock Sync | `/user/logs`, `/user/archive`, `/api/time`, `lib/server-clock.ts` | `005` |
| **Foundation 0.6** | Initial Build (Pre-`2026-12-06`) | Progressive Student Violation Policy (warnings & tiered borrowing bans replacing fines) | `lib/supabase/violations.ts`, `/user/settings`, `/user/reports` | `006` |
| **Foundation 0.7** | Initial Build (Pre-`2026-12-06`) | School Year activation RPC safe-update fix & FK reliability hardening | `lib/supabase/school-years.ts` | `007` |
| **Update 1** | `2026-12-06` (Early Session) | Dedicated **Borrow** & **Return** Transaction Submenus + Additional Library Materials (`Magazine`, `Journal`, `Newspaper`, `Thesis`, `Other Material`) | `/user/transactions/borrow`, `/user/transactions/return`, `lib/materials.ts` | `008` |
| **Update 2** | `2026-12-06` (Early Session) | Login Page Redesign, Custom Campus Background, Clean Low-Clutter Card Refinement & Official BCAS Logo | `/`, `public/assets/aistudio/*` | — |
| **Update 3** | `2026-12-06` (Mid-Session) | **Monthly Reports**, **Year Overall Reports**, Comparative **Bar Graphs**, **Maps & Globes** Materials & **20-Minute Auto-Logout** | `/user/reports`, `lib/reports-period.ts`, `hooks/use-idle-logout.ts` | `009` |
| **Update 4** | `2026-12-06` (~11:00–12:55) | **Book Front Cover Image Upload**, Server-Side **Login Attempt Limiting** & Removal of Login Idle Notice | `/`, `/user/books`, `/user/scan`, `/borrow`, `lib/book-covers.ts`, `app/auth/actions.ts` | `010` |
| **Update 5** | `2026-12-06` (13:01–13:03) | Reusable **Shelf Locations** & Separated Sections Manager in Settings + Catalog Shelf Picker & Filter | `/user/settings?tab=shelf-locations`, `lib/supabase/shelf-locations.ts`, `/user/books` | `011` |
| **Update 6** | `2026-12-06` (13:14–13:19) | **Learning Resources** Organized by Grade Level (5 Academic Divisions, Dedicated Page & Optional Catalog Tagging) | `/user/learning-resources`, `lib/grade-levels.ts`, `/user/books`, `/user/layout.tsx` | `012` |
| **Update 7** | `2026-12-06` (13:24–13:27) | **Unified System Dashboard Overhaul** (Quick Actions, KPIs, Circulation Bar Graph, Returns Watchlist, Collection Insights & Upgraded Transactions Table) | `/user`, `components/dashboard/*` | — |
| **Update 8** | `2026-12-06` (13:38–15:53) | **Dev Server Cold-Boot Fix** (removed heavy Cloudflare CLI packages from runtime deps, regenerated lockfile), `write-excel-file` v4.1.7 TS Fix & Complete Changelog Documentation | `package.json`, `next.config.ts`, `tsconfig.json`, `bunfig.toml`, `lib/reports-excel.ts`, `README_UPDATES.md` | — |

---

## Part I — Foundational System Milestones (Pre-`2026-12-06`)

### Foundation 0.1 — Core Library Platform & Initial Schema
**Timeframe:** Initial Build (Pre-`2026-12-06`)  
**Migration:** `supabase/migrations/001_initial_schema.sql`

- **Database Schema & Views**: Created core PostgreSQL enums (`book_status`, `material_type`, `borrow_status`), tables (`classifications`, `books`, `students`, `borrowing_transactions`, `library_visits`, `notifications`, `staff`), and reporting views (`overdue_books`, `circulation_by_classification`, `most_borrowed_books`, `active_users`).
- **Core App Shell**: Built the Next.js App Router + Tailwind CSS v4 + Supabase workspace with emerald sidebar navigation (`/user/layout.tsx`), staff login (`/`), catalog management (`/user/books`), QR code scanning & label printing (`/user/scan`, `components/qr-scanner.tsx`), transaction log (`/user/transactions`), and notification center (`/user/notifications`).

---

### Foundation 0.2 — Public Self-Service Student Borrowing Kiosk
**Timeframe:** Initial Build (Pre-`2026-12-06`)  
**Migration:** `supabase/migrations/002_allow_anon_borrow.sql`

- Enabled anonymous/kiosk Supabase RLS policies so students can look up materials and initiate self-service borrow requests at `/borrow` without requiring staff credentials.

---

### Foundation 0.3 — Cascading Book Deletion Support
**Timeframe:** Initial Build (Pre-`2026-12-06`)  
**Migration:** `supabase/migrations/003_allow_delete_books.sql`

- Updated the `borrowing_transactions_book_id_fkey` foreign key from `ON DELETE RESTRICT` to `ON DELETE CASCADE` so librarians can cleanly remove retired or obsolete books that have historical transaction entries.

---

### Foundation 0.4 — RBAC, School Years, Bulk Import & Multi-Sheet Reporting
**Timeframe:** Initial Build (Pre-`2026-12-06`)  
**Migration:** `supabase/migrations/004_fines_roles_schoolyear.sql`

- **Role-Based Access Control (`lib/permissions.ts`)**: Added `staff_role` (`Admin`, `Librarian`, `Staff`) permissions controlling write access, settings administration, and bulk import visibility.
- **School Years & Settings (`/user/settings`)**: Added academic year lifecycle management, fine rate settings, and staff account administration.
- **Bulk CSV Import (`/user/import`, `utils/csv-parser.ts`)**: Added structured spreadsheet import for books and students.
- **Print Preview & Excel Export (`lib/reports-excel.ts`, `components/ui/excel-report-preview-modal.tsx`, `components/ui/print-preview-modal.tsx`)**: Built formatted multi-sheet `.xlsx` report generation and live in-app print previews.

---

### Foundation 0.5 — Activity Audit Logs, Delete Archive & Server Clock Sync
**Timeframe:** Initial Build (Pre-`2026-12-06`)  
**Migration:** `supabase/migrations/005_activity_logs_archive.sql`

- **Activity Logs (`/user/logs`, `lib/supabase/activity-logs.ts`)**: Recorded every `ADD`, `EDIT`, `DELETE`, `BORROW`, `RETURN`, `RESTORE`, and `PERMANENT_DELETE` action with actor ID, name, role, and structured metadata.
- **Delete Archive (`/user/archive`, `lib/supabase/archive.ts`)**: Captured JSON snapshots of deleted records so Administrators/Librarians can inspect, restore, or permanently purge archived items.
- **Staff Attribution & Server Clock (`/api/time`, `lib/server-clock.ts`)**: Recorded `handled_by_*` fields on transactions and anchored due-date/overdue checks to authoritative server time so local device clock drift cannot skew loan durations.

---

### Foundation 0.6 — Progressive Student Violations & Borrowing Ban Policy
**Timeframe:** Initial Build (Pre-`2026-12-06`)  
**Migration:** `supabase/migrations/006_student_violations.sql`

- Replaced monetary fine enforcement with configurable escalation tiers (`violation_settings`: Warning → progressive multi-day borrowing bans) managed in Settings, automatically evaluated during checkouts (`lib/supabase/violations.ts`), with librarian forgiveness/clearing controls in Reports.

---

### Foundation 0.7 — School Year RPC Hardening
**Timeframe:** Initial Build (Pre-`2026-12-06`)  
**Migration:** `supabase/migrations/007_fix_school_year_rpc.sql`

- Fixed `set_active_school_year()` to include an explicit `WHERE` clause (preventing Supabase safe-update rejections) and aligned foreign-key cleanup behavior across school year summaries.

---

## Part II — Feature Expansion & System Refinement Logs (`2026-12-06`)

### Update 1 — Transaction Submenus & Additional Library Materials
**Date & Time:** `2026-12-06` (Early Session)  
**Migration:** `supabase/migrations/008_additional_material_types.sql`

#### What Was Updated
1. **Dedicated Borrow & Return Submenus**:
   - Converted the sidebar **Transactions** link into an expandable menu containing **All Transactions** (`/user/transactions`), **Borrow** (`/user/transactions/borrow`), and **Return** (`/user/transactions/return`).
   - Added `components/transactions/transaction-subnav.tsx` for seamless tab navigation across circulation views.
2. **Additional Library Materials Support**:
   - Expanded catalog classification beyond books to include **Magazines**, **Journals**, **Newspapers**, **Theses**, and **Other Materials**.
   - Created `lib/materials.ts` providing format-specific creator labels (*Author*, *Publisher / Editor*, *Researcher(s) / Author*, etc.), context-aware notes placeholders, color-coded badges, and a transparent `[Material: ...]` notes fallback when the Postgres enum migration has not yet been executed.

#### Key Files Touched
- `app/user/layout.tsx`, `components/transactions/transaction-subnav.tsx`
- `app/user/transactions/page.tsx`, `app/user/transactions/borrow/page.tsx`, `app/user/transactions/return/page.tsx`
- `lib/materials.ts`, `lib/supabase/books.ts`, `lib/supabase/transactions.ts`, `app/user/books/page.tsx`
- `supabase/migrations/008_additional_material_types.sql`

---

### Update 2 — Login Page Redesign & BCAS Logo Branding
**Date & Time:** `2026-12-06` (Early Session)

#### What Was Updated
1. **Custom Campus Background & Streamlined Layout**:
   - Applied the custom BCAS campus photograph (`/assets/aistudio/image_d364d63c.png`) as the login background with legible contrast scrims.
   - Iterated based on direct feedback to remove unnecessary visual clutter and restore a clean, focused centered sign-in card over the updated background.
2. **Official BCAS Logo Replacement**:
   - Replaced the generic book icon in the login header with the BCAS logo image (`/assets/aistudio/pngfind.com-kiss-logo-png-5961706_26a4cb6e.png`), sized cleanly for responsive viewports.

#### Key Files Touched
- `app/page.tsx`
- `public/assets/aistudio/image_d364d63c.png`
- `public/assets/aistudio/pngfind.com-kiss-logo-png-5961706_26a4cb6e.png`

---

### Update 3 — Monthly & Year Overall Reports, Bar Graphs, Maps/Globes & 20-Minute Auto-Logout
**Date & Time:** `2026-12-06` (Mid-Session)  
**Migration:** `supabase/migrations/009_maps_and_globes_material_types.sql`

#### What Was Updated
1. **Monthly Report Generation** (`components/reports/monthly-report-section.tsx`, `lib/reports-period.ts`):
   - Added month & year selection generating live monthly analytics from borrowing records: week-by-week activity buckets (Days 1–7 through 29–end), month-over-month activity delta, material-type share, classification summary, top readers, top titles, printable view, and complete monthly transaction table.
2. **Year Overall Report & Comparative Bar Graphs** (`components/reports/year-overall-report-section.tsx`, `components/charts/grouped-bar-chart-card.tsx`):
   - Added annual performance comparisons across all **12 months (Jan–Dec)** and **52 calendar weeks**.
   - Added interactive grouped Recharts **Bar Graphs** comparing **Borrowed**, **Returned**, and **Overdue** counts per month and per week, highlighting peak months/weeks and averages.
3. **Maps & Globes Material Expansion**:
   - Added **Map** and **Globe** to `LIBRARY_MATERIAL_TYPES` and Postgres enum `material_type`, completing the 8-type taxonomy: `Book`, `Magazine`, `Journal`, `Newspaper`, `Map`, `Globe`, `Thesis`, and `Other Material`.
4. **20-Minute Automatic Idle Logout** (`hooks/use-idle-logout.ts`):
   - Set automatic logout after **20 minutes of inactivity** (`IDLE_TIMEOUT_MINUTES = 20`), tracking mouse, keyboard, scroll, touch, wheel, and tab visibility against the server-anchored monotonic clock.

#### Key Files Touched
- `lib/reports-period.ts`, `components/reports/monthly-report-section.tsx`, `components/reports/year-overall-report-section.tsx`
- `components/charts/grouped-bar-chart-card.tsx`, `app/user/reports/page.tsx`
- `lib/materials.ts`, `lib/types.ts`, `supabase/migrations/009_maps_and_globes_material_types.sql`
- `hooks/use-idle-logout.ts`, `app/user/layout.tsx`

---

### Update 4 — Book Cover Image Upload, Login Attempt Limiting & Login Screen Cleanup
**Date & Time:** `2026-12-06` (~11:00–12:55 PST)  
**Migration:** `supabase/migrations/010_book_cover_image.sql`

#### What Was Updated
1. **Front Cover Image Upload & Rendering** (`lib/book-covers.ts`):
   - Added front-cover image upload, preview, and removal in the Add/Edit Material form (`/user/books`).
   - Enforced strict client-side validation (`JPG`, `PNG`, `WebP`, `GIF`, max `8 MB` raw upload), automatic Canvas compression/resizing (max `420×600`, WebP/JPEG safe raster data URI capped under ~195 KB), and URL/data-URI sanitization.
   - Displayed book covers across **Library Materials** (`/user/books`), **QR Scan** (`/user/scan`), and public **Borrow** (`/borrow`) with graceful fallback visuals and zero-migration `[Cover:...]` notes fallback (also preserved on archive restore).
2. **Server-Side Login Attempt Limiting** (`app/auth/actions.ts`):
   - Implemented server-side rate limiting keyed by both client IP (`cf-connecting-ip`, `x-forwarded-for`, `x-real-ip`) and normalized Staff ID.
   - Caps failed sign-ins at **5 attempts** within a **15-minute rolling window**, enforcing a **5-minute lockout** with live remaining-attempt indicators and lockout countdown feedback on the login screen.
3. **Login Screen Cleanup**:
   - Removed the 20-minute idle auto-logout reminder banner from the login page while keeping the idle timeout active inside authenticated sessions.

#### Key Files Touched
- `lib/book-covers.ts`, `lib/materials.ts`, `lib/types.ts`, `lib/supabase/books.ts`, `lib/supabase/archive.ts`
- `app/auth/actions.ts`, `app/page.tsx`, `app/user/books/page.tsx`, `app/user/scan/page.tsx`, `app/borrow/page.tsx`
- `supabase/migrations/010_book_cover_image.sql`

---

### Update 5 — Reusable Shelf Locations & Separated Sections
**Date & Time:** `2026-12-06` (13:01–13:03 PST)  
**Migration:** `supabase/migrations/011_shelf_locations.sql`

#### What Was Updated
1. **Shelf Locations Settings Manager** (`components/settings/shelf-locations-manager.tsx`, `lib/supabase/shelf-locations.ts`):
   - Added a **Shelf Locations** tab to **Settings** (`/user/settings?tab=shelf-locations`).
   - Modeled physical library shelving as reusable **Shelf Units** divided into ordered, separated **Sections** (defaulting to 5 sections per standing shelf, with optional subject labels per section).
   - Supported creating, renaming, and deleting shelves/sections with automatic catalog sync (`renameBookShelfLocations`) whenever a shelf or section is renamed.
   - Built multi-tier persistence: `shelf_locations` table → `activity_logs` cross-device snapshot → `localStorage` cache.
2. **Catalog Integration** (`/user/books`):
   - Added a grouped reusable **Shelf Location** dropdown (`Standing Shelf 1 · Section 3`) to the Add/Edit Material modal so staff no longer retype shelf locations manually.
   - Added a **Shelf Location** filter dropdown and shelf search matching in the materials table.

#### Key Files Touched
- `supabase/migrations/011_shelf_locations.sql`
- `lib/supabase/shelf-locations.ts`, `lib/supabase/index.ts`, `lib/types.ts`
- `components/settings/shelf-locations-manager.tsx`, `app/user/settings/page.tsx`, `app/user/books/page.tsx`

---

### Update 6 — Learning Resources Organized by Grade Level
**Date & Time:** `2026-12-06` (13:14–13:19 PST)  
**Migration:** `supabase/migrations/012_book_grade_level.sql`

#### What Was Updated
1. **Optional Grade-Level Taxonomy & Persistence** (`lib/grade-levels.ts`):
   - Added optional `grade_level` classification across 5 academic divisions:
     - **Elementary**: Kindergarten, Grade 1 – Grade 6
     - **Junior High School**: Grade 7 – Grade 10
     - **Senior High School**: Grade 11 – Grade 12
     - **College / Tertiary**: College
     - **Cross-Level Educational**: All Grade Levels
   - Untyped materials default to **General Collection** (`Not applicable`).
   - Implemented zero-migration `[Grade: ...]` notes fallback in `lib/supabase/books.ts`, `lib/materials.ts`, and `lib/supabase/archive.ts`, composable alongside material-type and cover-image fallbacks.
2. **Dedicated Learning Resources Page** (`/user/learning-resources`):
   - Added **Learning Resources** directly under **Library Materials** in the sidebar navigation.
   - Includes division summary cards, quick grade-level filter chips, search, material-type/category/status filters, natural academic ordering, inline quick grade reassignment, a batch **"Assign Existing"** modal, a direct **"Add Resource"** modal (with reusable Shelf Locations picker), and print support.
3. **Catalog Integration** (`/user/books`):
   - Added optional **Grade Level (if applicable)** picker to Add/Edit Material forms, a **Grade Level** filter (including *Any Learning Resource* and *General (No Grade)*), search matching, grade badges, and a `Grade Level` column in CSV exports.

#### Key Files Touched
- `supabase/migrations/012_book_grade_level.sql`
- `lib/grade-levels.ts`, `lib/types.ts`, `lib/materials.ts`, `lib/supabase/books.ts`, `lib/supabase/archive.ts`
- `app/user/books/page.tsx`, `app/user/layout.tsx`, `app/user/learning-resources/page.tsx`

---

### Update 7 — Unified System Dashboard Overhaul
**Date & Time:** `2026-12-06` (13:24–13:27 PST)

#### What Was Updated
Redesigned the main Dashboard (`/user`) to surface every recent system capability in a single operational hub:
1. **Header & Quick Actions**: Live server date, active School Year, registered student count, and one-click **Borrow**, **Return**, and **QR Scan** buttons.
2. **4-Column Executive KPI Strip**: **Library Materials** (with available & non-book counts), **Currently Borrowed** (with monthly borrows & total returns), **Overdue Returns** (with 48h due-soon alerts), and **Learning Resources** (with grade-level coverage).
3. **Interactive Circulation Activity Bar Chart** (`components/dashboard/circulation-chart-panel.tsx`): Switchable across **This Year (Monthly)**, **This Month (Weekly)**, and **This Week (Daily)** showing **Borrowed**, **Returned**, and **Overdue** series with totals and peak-period callout.
4. **Returns Watchlist**: Prioritized list of overdue and due-within-48h loans with cover thumbnails, borrower details, exact urgency (`Xd overdue`, `Due in Xh`, `Due tomorrow`), and a direct link to the Return Desk.
5. **Collection Insights Row** (`components/dashboard/collection-insights-row.tsx`): Live breakdowns of **Collection by Material Type**, **Learning Resources by Grade Division**, and **Shelves & Catalog Health** (shelf assignment %, cover upload %, and library-use-only counts).
6. **Upgraded Recent Transactions Table**: Segmented status filter tabs (**All**, **Active**, **Overdue**, **Returned**), cover thumbnails with resilient fallback, unboxed metadata (`Material Type · Grade Level · Shelf Location`), borrowed/due/returned dates, and semantic status labels.

#### Key Files Touched
- `app/user/page.tsx`
- `components/dashboard/circulation-chart-panel.tsx`
- `components/dashboard/collection-insights-row.tsx`

---

### Update 8 — Dev Server Startup Stability Fix, Excel Export Compatibility & Changelog Documentation
**Date & Time:** `2026-12-06` (13:38–15:53 PST)

#### What Was Updated
1. **Cold-Boot Dev Server Startup Fix** (15:43–15:50 PST):
   - Diagnosed a cold-container startup hang where `bun install` stalled downloading >235 MB of Cloudflare CLI binaries (`@opennextjs/cloudflare`, `wrangler`, `workerd`, `miniflare`, `@aws-sdk`) over concurrent sockets, preventing Next.js from booting within the container startup window.
   - Removed `@opennextjs/cloudflare` and `wrangler` from runtime `dependencies` in `package.json` while keeping Cloudflare Workers scripts (`build:cf`, `preview`, `deploy`, `upload`, `cf-typegen`) working via `npx`.
   - Removed the unused dev dynamic import from `next.config.ts`, excluded external `open-next.config.ts` from `tsconfig.json`, lowered `networkConcurrency = 8` in `bunfig.toml`, and regenerated a lean `bun.lock` (441 packages installed cleanly).
   - Verified `next dev` starts rapidly on port `3000` with HTTP `200` across `/`, `/user`, `/user/books`, and `/user/learning-resources`.
2. **Excel Export Type Compatibility Fix** (15:48–15:50 PST):
   - Updated `strCell` and `numCell` style option types in `lib/reports-excel.ts` (`Omit<CellObject, "value" | "type">`) to match `write-excel-file@4.1.7` stricter discriminated union definitions, restoring a clean `next build` and ESLint pass.
3. **Chronological Changelog Documentation** (13:38–15:53 PST):
   - Created `README_UPDATES.md` documenting every foundation milestone and dated update phase from project start through the latest deployment, linked directly from `README.md`.

#### Key Files Touched
- `package.json`, `bunfig.toml`, `bun.lock`, `next.config.ts`, `tsconfig.json`
- `lib/reports-excel.ts`
- `README.md`, `README_UPDATES.md`

---

## Complete Database Migration Index (`supabase/migrations/`)

| Migration | Released In | Purpose | Zero-Migration Fallback |
| :--- | :--- | :--- | :--- |
| `001_initial_schema.sql` | Foundation 0.1 | Core tables, enums, and reporting views | Required baseline |
| `002_allow_anon_borrow.sql` | Foundation 0.2 | Public kiosk borrow RLS policies | Required baseline |
| `003_allow_delete_books.sql` | Foundation 0.3 | Cascading delete on `borrowing_transactions.book_id` | Required baseline |
| `004_fines_roles_schoolyear.sql` | Foundation 0.4 | Staff roles, fine settings, and school years | Required baseline |
| `005_activity_logs_archive.sql` | Foundation 0.5 | Activity audit logs, delete archive, and staff attribution | Required baseline |
| `006_student_violations.sql` | Foundation 0.6 | Progressive student violation & borrowing ban policy | Activity-log / local fallback |
| `007_fix_school_year_rpc.sql` | Foundation 0.7 | Safe-update fix for `set_active_school_year()` RPC | Client-side summary builder |
| `008_additional_material_types.sql` | Update 1 | Adds `Magazine`, `Journal`, `Newspaper`, `Thesis`, `Other Material` | `[Material: ...]` tag in `books.notes` |
| `009_maps_and_globes_material_types.sql` | Update 3 | Adds `Map` and `Globe` to `material_type` enum | `[Material: ...]` tag in `books.notes` |
| `010_book_cover_image.sql` | Update 4 | Adds `books.cover_image_url TEXT` | `[Cover:...]` tag in `books.notes` |
| `011_shelf_locations.sql` | Update 5 | Creates `shelf_locations` JSONB table & RLS policies | `activity_logs` snapshot + `localStorage` |
| `012_book_grade_level.sql` | Update 6 | Adds `books.grade_level TEXT` | `[Grade: ...]` tag in `books.notes` |

> **Zero-Migration Resilience:** Migrations `008`–`012` are idempotent (`IF NOT EXISTS`) and safe to execute in Supabase SQL Editor at any time. Prior to running them, the app transparently persists new fields via structured tags or `activity_logs` snapshots and strips internal tags from user-visible notes.

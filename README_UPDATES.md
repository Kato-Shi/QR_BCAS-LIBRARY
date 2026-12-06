# BCAS Library Management System — Update & Change Log

This document records the chronological history of system updates, feature releases, UI enhancements, security hardening, and database migrations implemented in the **BCAS Library Management System** (`bcas-library-webapp`).

> For local setup and Cloudflare Workers deployment instructions, see [`README.md`](./README.md).

---

## Timeline Overview

| Phase | Timeframe | Focus Area | Key Routes / Modules | Migrations |
| :--- | :--- | :--- | :--- | :--- |
| **Baseline** | Initial Build | Core Library Operations, QR Circulation, Violations, Roles, Logs & Archive | `/`, `/borrow`, `/user/*` | `001`–`007` |
| **Phase 1** | 2026-12-06 (Morning) | Transaction Submenus (Borrow & Return) & Additional Library Materials | `/user/transactions/borrow`, `/user/transactions/return`, `/user/books` | `008` |
| **Phase 2** | 2026-12-06 (Morning) | Login Page Redesign, Custom Campus Background & BCAS Logo Branding | `/` | — |
| **Phase 3** | 2026-12-06 (Late Morning) | Monthly & Year Overall Reports, Bar Graphs, Maps/Globes & 20-Min Auto-Logout | `/user/reports`, `/user/books`, `hooks/use-idle-logout.ts` | `009` |
| **Phase 4** | 2026-12-06 (Midday) | Book Cover Image Upload, Login Attempt Limiting & Login Screen Cleanup | `/`, `/user/books`, `/user/scan`, `/borrow`, `app/auth/actions.ts` | `010` |
| **Phase 5** | 2026-12-06 (~13:01 PST) | Reusable Shelf Locations & Separated Sections in Settings | `/user/settings?tab=shelf-locations`, `/user/books` | `011` |
| **Phase 6** | 2026-12-06 (~13:14–13:19 PST) | Learning Resources Organized by Grade Level | `/user/learning-resources`, `/user/books`, `/user/layout.tsx` | `012` |
| **Phase 7** | 2026-12-06 (~13:24–13:27 PST) | Unified Executive Dashboard Overhaul | `/user`, `components/dashboard/*` | — |

---

## Baseline System Foundation (Migrations `001`–`007`)

Prior to the feature expansion phases below, the core application established:
- **Catalog & Classifications**: Book inventory CRUD, accession numbers, Dewey/subject classifications, library-use-only flags, status tracking (`Available`, `Borrowed`, `Lost`, `Damaged`), QR label printing, and CSV bulk import (`/user/import`).
- **Circulation & Public Kiosk**: Staff QR scanning (`/user/scan`), student self-service borrow lookup (`/borrow`), transaction history (`/user/transactions`), notifications (`/user/notifications`), and server-anchored clock synchronization (`lib/server-clock.ts`).
- **Governance & Auditing**: Role-based access control (`Admin`, `Librarian`, `Staff`), configurable fine & progressive student violation policies (warnings and borrowing bans), School Year management, Activity Logs (`/user/logs`), and soft-delete Archive with restore support (`/user/archive`).

---

## Phase 1 — Transaction Submenus & Additional Library Materials

**Timeframe:** 2026-12-06 (Morning Session)  
**Database Migration:** `supabase/migrations/008_additional_material_types.sql`

### What Was Updated
1. **Dedicated Borrow & Return Submenus**:
   - Restructured the sidebar **Transactions** item into an expandable submenu containing **All Transactions** (`/user/transactions`), **Borrow** (`/user/transactions/borrow`), and **Return** (`/user/transactions/return`).
   - Added `components/transactions/transaction-subnav.tsx` for quick tab switching between transaction workflows.
   - Separated active borrowing workflows from return processing so staff can process checkouts and returns with focused filters and fewer clicks.
2. **Expanded Library Materials Catalog**:
   - Broadened the catalog beyond books to support **Magazines**, **Journals**, **Newspapers**, **Theses**, and **Other Materials**.
   - Created `lib/materials.ts` defining canonical material metadata (plural labels, dynamic creator field labels such as *Publisher / Editor* or *Researcher(s) / Author*, format-specific notes placeholders, and color-coded badge classes).
   - Built a zero-migration compatibility layer (`[Material: ...]` notes tag encoding/hydration) so non-book material types persist cleanly even before running SQL enum migrations.

### Key Files Touched
- `app/user/layout.tsx`, `components/transactions/transaction-subnav.tsx`
- `app/user/transactions/page.tsx`, `app/user/transactions/borrow/page.tsx`, `app/user/transactions/return/page.tsx`
- `lib/materials.ts`, `lib/supabase/books.ts`, `lib/supabase/transactions.ts`, `app/user/books/page.tsx`
- `supabase/migrations/008_additional_material_types.sql`

---

## Phase 2 — Login Page Redesign & BCAS Branding Refresh

**Timeframe:** 2026-12-06 (Morning Session)

### What Was Updated
1. **Campus Background & Simplified Layout**:
   - Updated the login screen (`/`) to use the custom BCAS campus background image (`/assets/aistudio/image_d364d63c.png`) with a balanced contrast overlay.
   - Refined the interface back to a focused, low-clutter sign-in card after iterating on visual density so staff can log in without distractions.
2. **Official BCAS Logo Integration**:
   - Replaced the generic icon emblem on the login card with the BCAS logo asset (`/assets/aistudio/pngfind.com-kiss-logo-png-5961706_26a4cb6e.png`), sized cleanly for both desktop and mobile screens.

### Key Files Touched
- `app/page.tsx`
- `public/assets/aistudio/image_d364d63c.png`
- `public/assets/aistudio/pngfind.com-kiss-logo-png-5961706_26a4cb6e.png`

---

## Phase 3 — Monthly & Year Overall Reports, Bar Graphs, Maps/Globes & 20-Minute Auto-Logout

**Timeframe:** 2026-12-06 (Late Morning Session)  
**Database Migration:** `supabase/migrations/009_maps_and_globes_material_types.sql`

### What Was Updated
1. **Monthly Report Generation** (`components/reports/monthly-report-section.tsx`, `lib/reports-period.ts`):
   - Added month/year selector generating live monthly circulation reports from existing transaction records.
   - Includes week-by-week activity breakdown (Days 1–7, 8–14, 15–21, 22–28, 29–end), month-over-month activity delta, material-type share, classification breakdown, top borrowing students, top titles, printable layout, and full monthly ledger.
2. **Year Overall Report & Bar Graph Comparisons** (`components/reports/year-overall-report-section.tsx`, `components/charts/grouped-bar-chart-card.tsx`):
   - Added annual overview comparing all **12 months (Jan–Dec)** and **52 calendar weeks** for any selected year.
   - Added interactive grouped **Bar Graphs** (powered by Recharts) visually comparing **Borrowed**, **Returned**, and **Overdue** volume per month and per week, alongside peak month/week highlights and annual averages.
3. **Maps & Globes Material Support**:
   - Expanded `LIBRARY_MATERIAL_TYPES` and Postgres enum `material_type` to include **Map** and **Globe**, bringing the system to **8 supported material types**: `Book`, `Magazine`, `Journal`, `Newspaper`, `Map`, `Globe`, `Thesis`, and `Other Material`.
4. **20-Minute Automatic Idle Logout** (`hooks/use-idle-logout.ts`):
   - Configured automatic session timeout at **20 minutes of inactivity** (`IDLE_TIMEOUT_MINUTES = 20`).
   - Anchored the idle timer to the authoritative server clock (`getServerNowMs` + monotonic `performance.now()`) across pointer, keyboard, scroll, touch, and tab visibility events so local system clock changes cannot cause premature logouts.

### Key Files Touched
- `lib/reports-period.ts`, `components/reports/monthly-report-section.tsx`, `components/reports/year-overall-report-section.tsx`
- `components/charts/grouped-bar-chart-card.tsx`, `app/user/reports/page.tsx`
- `lib/materials.ts`, `lib/types.ts`, `supabase/migrations/009_maps_and_globes_material_types.sql`
- `hooks/use-idle-logout.ts`, `app/user/layout.tsx`

---

## Phase 4 — Book Cover Image Upload, Login Attempt Limiting & Login Screen Cleanup

**Timeframe:** 2026-12-06 (Midday Session)  
**Database Migration:** `supabase/migrations/010_book_cover_image.sql`

### What Was Updated
1. **Book Front Cover Image Upload & Display** (`lib/book-covers.ts`):
   - Added front-cover image upload and removal controls when adding or editing any library material in `/user/books`.
   - Implemented client-side validation (`JPG`, `PNG`, `WebP`, `GIF`, max `8 MB` raw input), automatic Canvas resizing/compression (max `420×600`, safe WebP/JPEG raster data URI capped under ~195 KB), and strict URL/data-URI sanitization.
   - Surfaced cover thumbnails across the **Library Materials** catalog (`/user/books`), **QR Scan** (`/user/scan`), and public **Borrow** view (`/borrow`), with resilient fallback icons if an image is absent or fails to load.
   - Included zero-migration `[Cover:...]` notes fallback and archive restore preservation (`lib/supabase/archive.ts`).
2. **Server-Side Login Attempt Limiting** (`app/auth/actions.ts`):
   - Added in-memory rate-limiting protection keyed by both client IP (`cf-connecting-ip`, `x-forwarded-for`, `x-real-ip`) and normalized Staff ID.
   - Enforces a maximum of **5 failed login attempts** within a **15-minute rolling window**, triggering a **5-minute temporary lockout** with live remaining-attempt feedback and countdown messaging on the login page.
3. **Login Page Cleanup**:
   - Removed the visible 20-minute auto-logout reminder notice from the login form while preserving the active 20-minute idle logout protection inside authenticated sessions.

### Key Files Touched
- `lib/book-covers.ts`, `lib/materials.ts`, `lib/types.ts`
- `lib/supabase/books.ts`, `lib/supabase/archive.ts`
- `app/auth/actions.ts`, `app/page.tsx`, `app/user/books/page.tsx`, `app/user/scan/page.tsx`, `app/borrow/page.tsx`
- `supabase/migrations/010_book_cover_image.sql`

---

## Phase 5 — Reusable Shelf Locations & Separated Sections

**Timeframe:** 2026-12-06 (~13:01–13:03 PST)  
**Database Migration:** `supabase/migrations/011_shelf_locations.sql`

### What Was Updated
1. **Shelf Locations Settings Manager** (`components/settings/shelf-locations-manager.tsx`, `lib/supabase/shelf-locations.ts`):
   - Added a new **Shelf Locations** tab under **Settings** (`/user/settings?tab=shelf-locations`).
   - Modeled physical library shelving as reusable **Shelf Units** containing ordered, separated **Sections** (defaulting to 5 sections per standing shelf, each with an optional subject label such as *Science & Technology* or *Filipiniana & Theses*).
   - Supported adding, editing, and removing shelf units and individual sections, with automatic propagation (`renameBookShelfLocations`) so renaming a shelf or section keeps previously cataloged materials in sync.
   - Implemented multi-tier storage: primary `shelf_locations` Supabase table → cross-device `activity_logs` snapshot fallback → `localStorage` cache.
2. **Reusable Picker & Filtering in Library Materials**:
   - Replaced manual repeated typing in the Add/Edit Material modal with a grouped reusable **Shelf Location** selector (`Standing Shelf 1 · Section 3`) while still allowing custom legacy values to be preserved.
   - Added a **Shelf Location** filter dropdown and shelf search matching in `/user/books`.

### Key Files Touched
- `supabase/migrations/011_shelf_locations.sql`
- `lib/supabase/shelf-locations.ts`, `lib/supabase/index.ts`, `lib/types.ts`
- `components/settings/shelf-locations-manager.tsx`, `app/user/settings/page.tsx`, `app/user/books/page.tsx`

---

## Phase 6 — Learning Resources Organized by Grade Level

**Timeframe:** 2026-12-06 (~13:14–13:19 PST)  
**Database Migration:** `supabase/migrations/012_book_grade_level.sql`

### What Was Updated
1. **Optional Grade-Level Taxonomy & Persistence** (`lib/grade-levels.ts`):
   - Added optional `grade_level` metadata to library materials with 5 structured school divisions:
     - **Elementary**: Kindergarten, Grade 1 – Grade 6
     - **Junior High School**: Grade 7 – Grade 10
     - **Senior High School**: Grade 11 – Grade 12
     - **College / Tertiary**: College
     - **Cross-Level Educational**: All Grade Levels
   - Materials without a grade level cleanly remain part of the **General Collection**.
   - Built zero-migration `[Grade: ...]` notes fallback in `lib/supabase/books.ts`, `lib/materials.ts`, and `lib/supabase/archive.ts`, fully composable with material-type and cover-image fallbacks.
2. **Dedicated Learning Resources Module** (`/user/learning-resources`):
   - Added **Learning Resources** to the primary sidebar navigation directly under **Library Materials**.
   - Displays division summary cards (total & available counts), quick grade-level filter chips, search, material-type/category/status filters, and print support.
   - Groups materials in natural academic progression (Kindergarten → Grade 12 → College → All Grade Levels) with inline quick grade-level reassignment for Librarians/Admins.
   - Includes an **"Assign Existing"** batch modal to tag existing general-collection items to a grade level, plus an **"Add Resource"** modal (integrated with reusable Shelf Locations) to create new grade-tagged materials directly.
3. **Catalog Integration** (`/user/books`):
   - Added the optional **Grade Level (if applicable)** grouped selector to the Add/Edit Material form.
   - Added a **Grade Level** filter (including *Any Learning Resource* and *General (No Grade)*), search matching, grade-level badges in the table, and a `Grade Level` column in CSV exports.

### Key Files Touched
- `supabase/migrations/012_book_grade_level.sql`
- `lib/grade-levels.ts`, `lib/types.ts`, `lib/materials.ts`, `lib/supabase/books.ts`, `lib/supabase/archive.ts`
- `app/user/books/page.tsx`, `app/user/layout.tsx`, `app/user/learning-resources/page.tsx`

---

## Phase 7 — Unified System Dashboard Overhaul

**Timeframe:** 2026-12-06 (~13:24–13:27 PST)

### What Was Updated
Upgraded the main `/user` Dashboard from a basic 4-stat summary into a cohesive operational command view connecting every feature introduced in Phases 1–6:

1. **Header & Operational Quick Actions**:
   - Displays the server-synced current date, active **School Year**, and total registered students alongside one-click **Borrow**, **Return**, and **QR Scan** action buttons.
2. **4-Column Executive KPI Strip**:
   - **Library Materials**: Total catalog size, available copies, and non-book count.
   - **Currently Borrowed**: Active loans, current-month borrow volume, and total returns.
   - **Overdue Returns**: Overdue count with semantic highlight and 48-hour due-soon alert.
   - **Learning Resources**: Grade-tagged materials count and number of grade levels covered.
3. **Interactive Circulation Activity Bar Chart** (`components/dashboard/circulation-chart-panel.tsx`):
   - Switchable across **This Year (Monthly)**, **This Month (Weekly)**, and **This Week (Daily)** using live `buildYearOverallReport`, `buildMonthlyReport`, and `buildWeeklyCirculationFromTransactions` data.
   - Visualizes **Borrowed**, **Returned**, and **Overdue** series with inline totals and peak-period callout, plus a direct link to `/user/reports`.
4. **Returns Watchlist**:
   - Prioritized queue of active loans that are **Overdue** or **Due within 48 hours**, showing cover thumbnails, borrower name/section, exact urgency (`Xd overdue`, `Due in Xh`, `Due tomorrow`), and a direct link to `/user/transactions/return`.
5. **Collection & Organization Insights Row** (`components/dashboard/collection-insights-row.tsx`):
   - **Collection by Material**: Proportional bars and available counts across all 8 library material types.
   - **Learning Resources**: Distribution across the 5 school divisions plus untagged general-collection count.
   - **Shelves & Catalog Health**: Configured shelf units and section counts, catalog assignment %, cover-image upload %, and library-use-only count.
6. **Upgraded Recent Transactions Table**:
   - Added segmented status filter tabs (**All**, **Active**, **Overdue**, **Returned**), cover thumbnails with resilient fallback, unboxed metadata (`Material Type · Grade Level · Shelf Location`), borrower section/ID, borrowed & due/returned dates, and semantic status labels.

### Key Files Touched
- `app/user/page.tsx`
- `components/dashboard/circulation-chart-panel.tsx`
- `components/dashboard/collection-insights-row.tsx`

---

## Database Migration Reference (`supabase/migrations/`)

| File | Purpose | Zero-Migration App Fallback |
| :--- | :--- | :--- |
| `001_initial_schema.sql` | Core tables (`books`, `classifications`, `students`, `borrowing_transactions`, `staff`, `library_visits`, `notifications`, views) | Required baseline |
| `002_allow_anon_borrow.sql` | Public/anon RLS permissions for self-service borrowing | Required baseline |
| `003_allow_delete_books.sql` | Book deletion policy | Required baseline |
| `004_fines_roles_schoolyear.sql` | Fine settings, staff roles, and school years | Required baseline |
| `005_activity_logs_archive.sql` | Activity audit logs and delete archive | Required baseline |
| `006_student_violations.sql` | Progressive student violation rules & tracking | Activity-log/local fallback |
| `007_fix_school_year_rpc.sql` | School year summary RPC fixes | App-side summary builder |
| `008_additional_material_types.sql` | Adds `Magazine`, `Journal`, `Newspaper`, `Thesis`, `Other Material` to `material_type` enum | `[Material: ...]` tag in `books.notes` |
| `009_maps_and_globes_material_types.sql` | Adds `Map` and `Globe` to `material_type` enum | `[Material: ...]` tag in `books.notes` |
| `010_book_cover_image.sql` | Adds `books.cover_image_url TEXT` | `[Cover:...]` tag in `books.notes` |
| `011_shelf_locations.sql` | Creates `shelf_locations` JSONB table & RLS policies | `activity_logs` snapshot + `localStorage` |
| `012_book_grade_level.sql` | Adds `books.grade_level TEXT` | `[Grade: ...]` tag in `books.notes` |

> **Zero-Migration Resilience:** Migrations `008`–`012` are idempotent (`IF NOT EXISTS`) and safe to run in Supabase SQL Editor at any time. Even before they are applied to a live database, the application transparently falls back to structured metadata tags or `activity_logs` snapshots and strips internal tags before displaying notes to users.

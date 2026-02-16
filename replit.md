# Prestige Plumbing & Drains Timesheet Application

## Overview

This project is a mobile-first timesheet management application designed for Prestige Plumbing & Drains employees. It enables workers to efficiently track daily hours, leave, travel, and job-related details through a weekly timesheet interface. The core purpose is to provide a streamlined, user-friendly experience for field workers while ensuring a professional and consistent design. The system aims for high utility and efficiency in timesheet management.

## User Preferences

Preferred communication style: Simple, everyday language.

## Recent Changes (Feb 2026)

### Test Pack Implementation
- **Seed Data Endpoint**: `POST /api/admin/seed-test-data` creates 5 test users (PA_1 Principal, AD_1 Admin, FM_A Foreman, TR_1 Tradesperson $55/hr, AP_1 Apprentice $28/hr) with Default Test Policy (8h ordinary, 2h @1.5x, >10h @2.0x, 0.25 rounding), pay profiles, and supervisor relationships.
- **Duplicate Submission Prevention**: Checks for existing submitted/approved timesheets for same user+weekEnding before creating new submissions.
- **Idempotency Guard**: In-memory lock prevents rapid double-click submissions within 10-second window.
- **IDOR Protection**: `GET /api/timesheets/:id` enforces ownership — employees see only own timesheets, foremen see assigned employees, admins/principals see all.
- **Admin Edit Re-approval Chain**: After employee acknowledges admin edit, status resets to SUBMITTED (not APPROVED), clearing approvedBy/approvedAt so foreman must re-approve.
- **Export Enhancements**: Payroll CSV includes OT breakdown (ordinary/OT1/OT2 hours + pay), policy name, approval timestamp. Individual CSV export also includes OT breakdown section.
- **Export Status Filtering**: Bulk CSV and PDF exports default to Approved-only status unless explicitly overridden via `statusFilter` parameter.
- **Week Reason Enforcement**: Admin edits introducing leave days require weekReason (with notes if "other").
- **OT Calculate Endpoint**: Accepts optional `baseRate` parameter for testing scenarios.
- **Golden Scenarios Verified**: G1(8h)=8 ordinary, G2(9h)=8/1 OT1, G3(10h)=8/2/0, G4(12h)=8/2/2 — all correct.

### Commissioning Test Fixes (Feb 2026)
- **D-001 Cross-midnight shifts**: `calculateHours` (client) and `normalizeDailyEntry` (server) now handle overnight shifts (e.g., 22:00–02:00) by adding 24h when finish <= start.
- **D-002 Break validation**: Server-side validation rejects submissions where break minutes exceed shift duration.
- **D-003 Admin rejection scope**: Admin can now reject both `submitted` and `foreman_approved` timesheets, not just `submitted`.
- **D-004 Holiday normalization**: `normalizeDailyEntry` handles PUBLIC_HOLIDAY/COMPANY_HOLIDAY with workedFlag=false (zeroes hours, clears jobs).
- **D-005 Concurrency protection**: Foreman/admin approve endpoints accept optional `expectedUpdatedAt` parameter; return 409 if timesheet was modified since last loaded.
- **D-006 Server-side hours authority**: `normalizeDailyEntry` recalculates hours from start/finish/break server-side; `totalHours` is recalculated from normalized daily entries during submission.
- **D-007 Weekend worked validation**: Server-side validation now recalculates hours from start/finish/break before checking weekend worked-flag requirement, so client can send `hours: 0` and server correctly validates.
- **Export filtering**: CSV/PDF exports default to Approved-only status unless explicitly overridden.

### Access & Security Hardening (Feb 2026)
- **isActive enforcement**: Authentication middleware returns 403 "Account is deactivated" for users with isActive=false.
- **Foreman middleware**: New `isForeman` middleware checks user has employees assigned via `getEmployeesByForeman` before allowing access to `/api/foreman/*` endpoints.
- **Job filtering**: `searchJobsByAddress` filters by `isActive=true` to hide archived jobs from wizard job selection.
- **Audit trail**: Shift settings changes logged as `shift_settings_updated` with before/after state in audit log.
- **Export audit**: Payroll CSV and combined PDF exports logged with `export_payroll_csv` / `export_combined_pdf` actions.
- **Admin approval gating**: Admin cannot approve a timesheet in `submitted` status when employee has a `foremanUserId` - must be `foreman_approved` first.

### Expanded Seed Data (Feb 2026)
- `POST /api/admin/seed-test-data` creates full test company: 31 users (1 Principal PA_1, 2 Admins AD_1/AD_2, 3 Foremen FM_A/FM_B/FM_C, 15 Tradespeople TR_1-15, 10 Apprentices AP_1-10 including 2 inactive TR_15/AP_10), 20 jobs (18 active, 2 archived), 5 holidays, foreman→employee assignments, pay profiles.

### Holiday Calendar System
- **Unified holidays table**: Supersedes old public_holidays with `PUBLIC_HOLIDAY` and `COMPANY_HOLIDAY` types, isPaidDefault, defaultHours, notes, isActive, audit fields.
- **DAY_TYPE enum**: workday, weekend, public_holiday, company_holiday, sick_leave, annual_leave, rdo, lwop.
- **Holiday CRUD API**: `/api/admin/holidays` with create/update/deactivate/delete. GET supports type, activeOnly, inactiveOnly, year filters.
- **Auto-refill engine**: `applyHolidayToTimesheets()` updates draft/rejected timesheets when holidays are created/edited/deactivated. Skips submitted/approved/locked timesheets and manually-overridden entries (isAutoClassified=false).
- **Bulk refill**: `POST /api/admin/holidays/bulk-refill` applies all active holidays to eligible timesheets.
- **Admin Holiday Calendar tab**: List/month views with type/active/year filters. Create/edit dialog with type, paid flag, custom hours, notes. Deactivate and delete with auto-revert.
- **Wizard holiday badges**: Shows holiday name badge for PUBLIC_HOLIDAY and COMPANY_HOLIDAY days. "Worked this day?" toggle for holidays. Manual override protection (isAutoClassified=false when user changes dayType).
- **Pre-classification**: When week ending date is set, all 7 days auto-classify using Holiday API (weekday→workday, sat/sun→weekend, holiday→public_holiday/company_holiday).
- **Legacy compatibility**: `/api/public-holidays` and `/api/public-holidays/for-week` routes redirect to new holidays API.

### Unified DayType System
- **Dynamic UI**: Leave day types hide jobs/location fields; worked day types show full entry. Apprentices see supervisor name field.
- **Auto-fill**: Standard shift times (07:00-15:30, 30min break = 8h) auto-populate for workdays. Leave hours auto-fill based on admin settings.
- **Weekend/Holiday Toggle**: Weekend and holiday days show "Worked this day?" switch. When ON, hours/jobs fields appear.
- **Validation**: Server validates per dayType — leave days skip location checks, weekends/holidays enforce workedFlag logic.
- **Review Step**: Shows weekly breakdown by day type when multiple types present.
- **Exports**: Individual and payroll CSV exports include dayType columns per day.

### Standard Shift Settings
- **Settings Tab**: Admin dashboard includes shift settings (start/end/break with real-time hours calculation).
- **Shift Defaults**: Stored as settings keys: `standard_shift_start`, `standard_shift_end`, `standard_break_minutes`, `leave_hours_mode`.

## System Architecture

### Frontend Architecture

The frontend is built with React 18 and TypeScript using Vite. It leverages `shadcn/ui` components based on Radix UI, styled with Tailwind CSS following Material Design principles, and utilizes the Inter font. Responsive layouts are implemented with a mobile-first approach. State management is handled by TanStack Query for server state and React Hook Form with Zod for form state. Wouter is used for lightweight client-side routing, defining routes for the landing page, timesheet history, foreman inbox, and admin dashboards.

### Backend Architecture

The backend is an Express.js server in Node.js with TypeScript and ES modules, exposing a RESTful API. Key API categories include authentication, timesheet operations (draft, submit, retrieve, edit response), admin operations (user/timesheet management, approval, rejection, editing, locking, audit logs), principal-only operations (role updates, permission management, force actions, reminder settings, compliance rules, declaration versioning), and export functionalities (PDF/CSV for timesheets and audit logs). Authentication is integrated with Replit Auth using Passport.js and `connect-pg-simple` for PostgreSQL-backed session management. The server employs a robust middleware stack for parsing, logging, and security, including Helmet for security headers, rate limiting, and CSRF protection.

### Database Architecture

The application uses Neon serverless PostgreSQL with Drizzle ORM for type-safe schema definitions and migrations. The database schema includes tables for:

- **Sessions**: For Replit Auth persistence.
- **Users**: Employee details, roles, and status, including Xero integration fields.
- **Permissions**: Granular access control.
- **Audit Logs**: Comprehensive action history.
- **Timesheets**: Weekly records with detailed daily entries, approval workflow, and status tracking.
- **Settings**: System configurations.
- **Xero Pay Item Mappings**: Links timesheet categories to Xero earnings rates.
- **Xero Export Logs**: Tracks payroll exports.
- **Compliance Rules**: Defines break time and overtime monitoring.
- **Declarations**: Versioned legal text for timesheet submissions.
- **Overtime Policies**: Configurable overtime rules engine with support for multiple bands, rounding, and daily/weekly application.
- **Employee Pay Profiles**: Assigns overtime policies and base rates to users.

An Overtime Rules Engine calculates daily and weekly pay breakdowns, storing policy snapshots for historical accuracy. User roles (Employee, Administrator, Principal Admin) enforce access control throughout the system. Data validation is implemented using Drizzle-Zod schemas.

### Security Features

- Duplicate submission prevention (same user + week ending)
- Idempotency guard (10-second lock window)
- IDOR protection on timesheet access (role-based ownership checks)
- CSRF protection via csurf middleware
- Rate limiting on API endpoints
- Helmet security headers

## External Dependencies

- **Authentication Service**: Replit Auth (OpenID Connect provider) for user identity and token management.
- **Database**: Neon Serverless PostgreSQL for persistent data storage.
- **Session Store**: `connect-pg-simple` for PostgreSQL-backed session management.
- **Font Service**: Google Fonts for the Inter font family.
- **Development Tools**: Replit-specific Vite plugins, TypeScript, and ESBuild.
- **Email Services**: Configurable for reminders (SMTP, SendGrid, Resend, or none).
- **Mapping Service**: Google Maps API for distance calculation (backend).

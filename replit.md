# Prestige Plumbing & Drains Timesheet Application

## Overview

This is a mobile-first timesheet management system for Prestige Plumbing & Drains employees. The application allows workers to track daily hours, leave, travel, and job details through a weekly timesheet interface. The system is designed for utility and efficiency, prioritizing mobile usability for field workers while maintaining a clean, professional design.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture

**Framework**: React 18 with TypeScript using Vite as the build tool and development server.

**UI Component Library**: shadcn/ui components built on Radix UI primitives, following the "new-york" style variant. This provides accessible, customizable components with consistent styling.

**Design System**: Material Design principles implemented through Tailwind CSS with custom design tokens. The system uses:
- Inter font family for clean readability
- Responsive grid layouts (mobile-first: single column → tablet: 2-column → desktop: 3-column)
- Custom spacing primitives (2, 4, 6, 8 Tailwind units)
- Card-based layouts with elevation shadows for visual hierarchy

**Styling**: Tailwind CSS with CSS custom properties for theming. The configuration includes:
- Custom border radius values (lg: 9px, md: 6px, sm: 3px)
- HSL color system with alpha value support
- Theme variables for light/dark mode support
- Hover and active state elevation utilities

**State Management**: 
- TanStack Query (React Query) for server state management and data fetching
- React Hook Form with Zod validation for form state
- Custom hooks for authentication state (`useAuth`)

**Routing**: Wouter for lightweight client-side routing with the following routes:
- `/` - Landing page (unauthenticated) or Timesheet page (authenticated)
- `/history` - Employee timesheet history with employment summary
- `/foreman` - Foreman Inbox (timesheet review for assigned employees)
- `/admin` - Admin Dashboard (admin/principal only)
- `/principal` - Principal Admin Console (principal only)

**Form Validation**: Zod schemas integrated with React Hook Form through `@hookform/resolvers`. Includes custom number coercion logic to handle empty strings and null values gracefully.

### Backend Architecture

**Framework**: Express.js server running on Node.js with TypeScript and ES modules.

**API Design**: RESTful API with the following endpoints:

*Authentication & User:*
- `GET /api/auth/user` - Fetch authenticated user information

*Timesheet Operations:*
- `POST /api/timesheets/draft` - Save timesheet as draft
- `POST /api/timesheets/submit` - Submit timesheet for approval
- `GET /api/timesheets` - Retrieve user's timesheets
- `GET /api/timesheets/:id` - Get single timesheet
- `POST /api/timesheets/:id/edit-response` - User approves/rejects admin edits
- `POST /api/calculate-distance` - Calculate driving distance using Google Maps API

*Admin Operations (requires admin/principal role):*
- `GET /api/admin/users` - Get all users
- `PATCH /api/admin/users/:id/role` - Update user role (principal only)
- `PATCH /api/admin/users/:id/status` - Enable/disable user
- `GET /api/admin/timesheets` - Get all timesheets
- `GET /api/admin/timesheets/pending` - Get pending approval timesheets
- `POST /api/admin/timesheets/:id/approve` - Approve timesheet
- `POST /api/admin/timesheets/:id/reject` - Reject timesheet with reason
- `POST /api/admin/timesheets/:id/edit` - Request edit (requires user approval)
- `POST /api/admin/timesheets/:id/lock` - Lock/unlock timesheet
- `GET /api/admin/audit-logs` - View audit logs

*Permission Operations (principal only):*
- `GET /api/users/:id/permissions` - Get user permissions
- `POST /api/admin/users/:id/permissions` - Grant permission
- `DELETE /api/admin/users/:id/permissions/:permission` - Revoke permission

*Export Operations:*
- `GET /api/timesheets/:id/export/pdf` - Export timesheet as PDF
- `GET /api/timesheets/:id/export/csv` - Export timesheet as CSV
- `POST /api/admin/timesheets/export/combined` - Batch export multiple timesheets (PDF/CSV)

*History & Reporting:*
- `GET /api/timesheets/history/organized` - Get timesheets organized by year/month/week
- `GET /api/users/:id/employment-summary` - Get employment totals (hours, overtime, leave, km)
- `GET /api/admin/workforce-summary` - Get workforce-wide statistics
- `GET /api/timesheets/reminders` - Get submission reminders (missing/overdue/rejected)

*Principal Override Operations (requires principal role):*
- `POST /api/principal/timesheets/:id/force-approve` - Force approve timesheet with reason
- `POST /api/principal/timesheets/:id/force-unlock` - Force unlock locked timesheet with reason
- `POST /api/principal/users/:id/reset` - Reset user to default state with reason

*Reminder Management (principal only):*
- `GET /api/admin/reminder-settings` - Get reminder settings (daysBefore, dayOfWeek, reminderTime)
- `PUT /api/admin/reminder-settings` - Update reminder settings
- `GET /api/timesheets/reminders` - Get submission reminders (missing/overdue/rejected)

*Compliance Rules (principal only):*
- `GET /api/admin/compliance-rules` - Get all compliance rules
- `POST /api/admin/compliance-rules` - Create new compliance rule
- `PUT /api/admin/compliance-rules/:id` - Update compliance rule
- `DELETE /api/admin/compliance-rules/:id` - Delete compliance rule

*Declaration Text Versioning (principal only):*
- `GET /api/admin/declarations` - Get all declaration text versions
- `GET /api/declarations/current` - Get current active declaration
- `POST /api/admin/declarations` - Create new declaration version (retires previous)

*Audit Log Export (admin/principal):*
- `GET /api/admin/audit-logs/export` - Export audit logs as CSV with optional filters (userId, action, startDate, endDate)

**Authentication**: Replit Auth integration using OpenID Connect (OIDC) with Passport.js strategy. Session management includes:
- PostgreSQL-backed session storage using `connect-pg-simple`
- 7-day session TTL
- Secure, HTTP-only cookies
- Token refresh mechanism with user claims

**Middleware Stack**:
- JSON body parsing with raw body preservation for webhooks
- URL-encoded form data support
- Request logging with duration tracking for API routes
- Authentication middleware for protected routes

**Development Server**: Vite dev server integrated with Express in middleware mode for hot module replacement during development.

### Database Architecture

**ORM**: Drizzle ORM with type-safe schema definitions and migrations.

**Database Provider**: Neon serverless PostgreSQL with WebSocket connections for serverless compatibility.

**Schema Design**:

1. **Sessions Table** - Required for Replit Auth session persistence
   - `sid` (primary key)
   - `sess` (JSONB for session data)
   - `expire` (timestamp with index)

2. **Users Table** - Employee information with role-based access
   - `id` (UUID primary key)
   - `email` (unique)
   - `firstName`, `lastName`
   - `profileImageUrl`
   - `role` (integer: 0 = Employee, 1 = Administrator, 2 = Principal Admin)
   - `isAdmin` (legacy flag, kept for backwards compatibility)
   - `isActive` (boolean for account status)
   - `employmentStartDate`, `employmentEndDate`
   - Xero Payroll Integration: `xeroEmployeeId`, `employmentType` (FT/PT/Casual/Apprentice), `payCategory` (award/custom)
   - Timestamps for created/updated

3. **Permissions Table** - Granular permissions for users
   - `id` (UUID primary key)
   - `userId` (foreign key to users)
   - `permission` (permission key string)
   - `granted` (boolean)
   - `grantedBy` (foreign key to users)
   - `grantedAt` (timestamp)

4. **Audit Logs Table** - Complete action history
   - `id` (UUID primary key)
   - `userId` (who performed action)
   - `targetUserId` (user affected, if applicable)
   - `timesheetId` (timesheet affected, if applicable)
   - `action` (action type)
   - `details`, `previousValue`, `newValue` (JSONB)
   - `ipAddress`, `userAgent`
   - `createdAt` (timestamp)

5. **Timesheets Table** - Weekly timesheet records with approval workflow
   - `id` (UUID primary key)
   - `userId` (foreign key to users)
   - `employeeName`, `weekEnding`
   - Daily entries (Monday-Sunday) stored as JSONB with structure:
     - start/finish times
     - calculated hours
     - jobs array (multiple jobs per day with jobNo, location, kilometers)
     - comments
     - totalKilometers (daily total)
     - leave type
   - Aggregate fields: totalHours, overtime (R1/R2), leave types, totalKilometers
   - `status` (draft/submitted/approved/rejected/pending_edit_approval/locked)
   - Submission tracking: submittedAt, submittedIpAddress, submittedUserAgent, employeeDeclaration
   - Approval tracking: approvedBy, approvedAt, rejectedBy, rejectedAt, rejectionReason
   - Edit workflow: pendingEditBy, pendingEditData, pendingEditReason, editApprovedBy
   - Original data preservation: originalData, editHistory (JSONB)
   - Locking: isLocked, lockedBy, lockedAt
   - Timestamps

6. **Settings Table** - Admin configuration
   - Key-value pairs for system settings

7. **Xero Pay Item Mappings Table** - Maps timesheet categories to Xero earnings rates
   - `id` (UUID primary key)
   - `timesheetCategory` (e.g., 'ordinary_hours', 'overtime_r1', 'overtime_r2', 'annual_leave')
   - `xeroEarningsRateId` (Xero earnings rate identifier)
   - `xeroEarningsRateName` (display name)
   - `isActive` (boolean)
   - Timestamps

8. **Xero Export Logs Table** - Track payroll exports for audit
   - `id` (UUID primary key)
   - `exportedBy` (foreign key to users)
   - `exportedAt` (timestamp)
   - `payPeriodEnd` (date)
   - `employeeIds` (array of user IDs included)
   - `timesheetIds` (array of timesheet IDs included)
   - `totalOrdinaryHours`, `totalOvertimeHours`, `totalLeaveHours`
   - `status` (pending/completed/failed)
   - `errorMessage` (if failed)
   - `fileName` (exported file name)

9. **Compliance Rules Table** - Break time and overtime compliance monitoring
   - `id` (UUID primary key)
   - `name` (rule name)
   - `ruleType` (break_time/overtime_daily/overtime_weekly/shift_length/long_shift_no_break)
   - `threshold` (numeric value in hours/minutes)
   - `description` (optional explanation)
   - `isActive` (boolean)
   - `createdBy` (foreign key to users)
   - Timestamps

10. **Declarations Table** - Versioned legal declaration text for timesheet submissions
    - `id` (UUID primary key)
    - `version` (integer version number)
    - `declarationText` (legal text shown to employees)
    - `effectiveFrom` (timestamp when version became active)
    - `effectiveTo` (timestamp when version was retired, null = current)
    - `createdBy` (foreign key to users)
    - Timestamps

**User Roles**:
- **Employee (role=0)**: Submit timesheets, view own history, approve edits made by management
- **Administrator (role=1)**: Review/approve/reject timesheets, manage users (limited), view workforce summaries
- **Principal Admin (role=2)**: Full system control, permission management, audit logs, user role changes

**Data Validation**: Dual-layer validation using Drizzle-Zod schemas that generate both TypeScript types and Zod validators from the database schema.

### External Dependencies

**Authentication Service**: Replit Auth (OIDC provider)
- Issuer URL: `https://replit.com/oidc`
- Handles user identity, authentication flows, and token management
- Provides user profile information (email, name, profile image)

**Database**: Neon Serverless PostgreSQL
- Accessed via `@neondatabase/serverless` package
- Connection pooling for efficient resource usage
- WebSocket support for serverless environments
- Requires `DATABASE_URL` environment variable

**Session Store**: PostgreSQL via `connect-pg-simple`
- Sessions persisted to database instead of memory
- Automatic session cleanup based on TTL

**Font Service**: Google Fonts
- Inter font family loaded from Google Fonts CDN
- Variable font weights (100-900) with italic support

**Development Tools**:
- Replit-specific Vite plugins for runtime error overlay, cartographer (file mapping), and dev banner
- TypeScript compiler for type checking
- ESBuild for production builds

**Environment Requirements**:
- `DATABASE_URL` - PostgreSQL connection string (required)
- `SESSION_SECRET` - Secret for session encryption (required)
- `REPL_ID` - Replit application identifier (required for auth)
- `ISSUER_URL` - OIDC issuer URL (defaults to Replit)
- `NODE_ENV` - Environment flag (development/production)

**Email Configuration** (for reminder engine):
- `EMAIL_PROVIDER` - Email provider: 'smtp', 'sendgrid', 'resend', or 'none' (default: none)
- `EMAIL_FROM` - Sender email address (e.g., 'noreply@yourcompany.com')
- For SMTP: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`
- For SendGrid: `SENDGRID_API_KEY` or `EMAIL_API_KEY`
- For Resend: `RESEND_API_KEY` or `EMAIL_API_KEY`

**Security Features**:
- Helmet middleware for security headers (CSP, XSS protection, etc.)
- Rate limiting: 100 requests/minute global, 10 login attempts/15 min, 20 admin actions/hour
- CSRF protection via Origin header validation
- Session cookies with SameSite=Lax attribute
# Prestige Plumbing & Drains - Timesheet Management System

## Complete Feature List

---

## 1. Authentication & User Management

### 1.1 Authentication
- Single Sign-On via Replit Auth (OpenID Connect)
- Automatic user provisioning on first login
- PostgreSQL-backed session persistence
- Auto-login in development mode for testing

### 1.2 User Roles (3-Tier Hierarchy)
- **Employee (Role 0)** - Standard workers who submit timesheets
- **Administrator (Role 1)** - Office/payroll staff who manage timesheets, users, and settings
- **Principal Admin (Role 2)** - Company owner/director with full system control and override powers

### 1.3 User Account Management
- Create and provision user accounts
- Enable/disable user accounts
- Set employment type (Full-Time, Part-Time, Casual, Apprentice)
- Set employment start and end dates
- Assign foreman supervisors to employees
- Toggle apprentice status with supervisor requirement
- Xero employee ID linking/unlinking
- Productivity tracking toggle per user

### 1.4 Granular Permissions System
- 30+ individual permission keys across 8 categories:
  - **Account & Access**: create_users, disable_users, reset_passwords, change_user_roles, set_employment_dates
  - **Timesheet**: submit_timesheets, edit_own_timesheets, edit_submitted_timesheets, edit_approved_timesheets, approve_timesheets, reject_timesheets, lock_timesheets
  - **Legal / Approval**: bypass_user_approval, view_audit_logs, export_audit_logs
  - **Export & Distribution**: export_timesheets, email_timesheets, set_email_recipients
  - **Reporting**: view_leave_balances, view_overtime_totals, view_attendance_summaries, view_all_timesheets
  - **User Files**: view_user_files
  - **Overtime Policy**: overtime_policy_view, overtime_policy_edit, overtime_policy_assign
  - **Payroll Export**: payroll_export_view, payroll_export_run
  - **User Profile**: view_user_profile, view_user_activity_feed, view_user_pay_summary
- Principal Admins automatically inherit all permissions

### 1.5 Role Templates
- Create predefined permission sets (e.g., "Foreman", "Payroll Officer")
- Apply templates to users in one click
- Custom template creation with selectable permissions
- Default template support

---

## 2. Timesheet Entry & Submission

### 2.1 Wizard-Style Daily Entry
- Step-by-step daily page interface (Monday through Sunday)
- Progress bar tracking completion across days
- Review step before final submission
- Mobile-first responsive design

### 2.2 Daily Entry Fields
- Start time and finish time
- Lunch break duration (hours)
- Total hours (auto-calculated or manual)
- Leave type selection (None, Sick, Annual, Personal, RDO, Other)
- Head supervisor assignment per day
- Per-day comments field

### 2.3 Job Tracking Per Day
- Multiple jobs per day entry
- Job number field (with search/lookup from job register)
- Location/address field per job
- Kilometres per job
- Auto-calculated total daily kilometres

### 2.4 Auto Weekend Recognition
- Saturday and Sunday automatically default to "not worked" (workedFlag: false, 0 hours)
- "Worked this day?" toggle switch for weekend days
- When toggled ON, full entry fields (hours, jobs, leave) become available
- When toggled OFF, hours forced to 0 with no job entries
- Visual "Weekend" badge on Saturday/Sunday
- Rest message displayed for non-worked weekend days
- Optional notes field for non-worked days

### 2.5 Day Type Classification
- Automatic day type assignment: weekday, saturday, sunday, public_holiday
- Day type stored per daily entry for pay calculation purposes

### 2.6 Weekly Summary Fields
- Total hours (auto-summed from daily entries)
- Total kilometres (auto-summed from daily entries)
- Productivity notes field
- General comments field
- File attachments (receipts, certificates, etc.)
- Weekly completion reason (required when leave days present)
- Week reason notes (required when reason is "other")

### 2.7 Signatures & Declaration
- Digital employee signature capture (signature pad component)
- Signature date recording
- Employee declaration checkbox ("I declare this timesheet is true and correct")
- Versioned legal declaration text system

### 2.8 Submission Controls
- Save as Draft (auto-saves progress)
- Submit for Approval
- Duplicate submission prevention (same user + same week ending)
- Idempotency guard (10-second lock window prevents rapid double-click)
- Week ending date validation (must be a Sunday)

---

## 3. Approval Workflow

### 3.1 Multi-Stage Approval Chain
- **Stage 1: Foreman Approval** (when employee has assigned foreman)
  - Foreman reviews and approves/rejects timesheets from assigned employees
  - Rejection requires reason
  - Foreman inbox with pending items count
- **Stage 2: Admin/Principal Approval**
  - Admin reviews foreman-approved (or directly submitted) timesheets
  - Approve, reject, or request edits
  - Rejection requires reason

### 3.2 Timesheet Statuses
- Draft
- Submitted
- Foreman Approved
- Approved
- Rejected
- Pending Edit Approval
- Locked

### 3.3 Bulk Operations
- Bulk approve multiple timesheets at once
- Bulk reject multiple timesheets with shared reason
- Bulk lock multiple timesheets
- Status validation before bulk operations

### 3.4 Admin Edit Workflow
- Admin can edit submitted/approved timesheets
- Edit requires a reason
- Employee must acknowledge (accept/reject) admin edits
- After employee accepts admin edit, status resets to SUBMITTED for foreman re-approval
- Original data preserved as snapshot
- Full edit history maintained with timestamps and reasons

### 3.5 Principal Override Powers
- Force approve any timesheet regardless of current status
- Force unlock locked timesheets
- Override timesheet values directly
- Reset user status
- All override actions fully audit-logged

### 3.6 Timesheet Locking
- Lock approved timesheets to prevent further changes
- Unlock capability for admins/principals
- Locked timesheets cannot be edited or re-submitted

---

## 4. Overtime Rules Engine

### 4.1 Configurable Overtime Policies
- Named policies with descriptive identifiers
- Ordinary daily hours threshold (default: 8 hours)
- OT Band 1: configurable hours cap and multiplier (default: 2 hours at 1.5x)
- OT Band 2: configurable multiplier for remaining hours (default: 2.0x)
- Minimum shift hours (optional - ensures minimum pay for short shifts)
- Rounding increment (e.g., 0.25 for 15-minute rounding)
- Applies-by mode: daily or weekly calculation
- Effective date for policy versioning
- Active/inactive toggle
- Policy notes field

### 4.2 Employee Pay Profiles
- Link employees to overtime policies
- Set base hourly rate per employee
- Award tag and agreement tag fields
- Effective date range (from/to)
- Active/inactive toggle
- Bulk policy assignment to multiple employees
- Multiple historical profiles per employee

### 4.3 Pay Calculation Engine
- Daily pay breakdown: ordinary hours, OT Band 1 hours, OT Band 2 hours
- Pay calculation: ordinary pay, OT Band 1 pay, OT Band 2 pay, total pay
- Rounding logic applied before classification
- Minimum shift hour enforcement
- Weekly aggregation of daily breakdowns
- Policy snapshot stored at submission time for historical accuracy
- Preview calculation endpoint for testing scenarios
- Configurable base rate parameter for test scenarios

### 4.4 Verified Golden Scenarios
- G1 (8h worked) = 8 ordinary, 0 OT
- G2 (9h worked) = 8 ordinary, 1 OT1
- G3 (10h worked) = 8 ordinary, 2 OT1, 0 OT2
- G4 (12h worked) = 8 ordinary, 2 OT1, 2 OT2

---

## 5. Export & Reporting

### 5.1 Individual Timesheet Export
- PDF export per timesheet (formatted report)
- CSV export per timesheet with OT breakdown section

### 5.2 Bulk Export
- Multi-timesheet PDF export
- Multi-timesheet CSV export for payroll processing
- Status filtering (defaults to Approved-only, overridable)
- Export includes: OT breakdown (ordinary/OT1/OT2 hours + pay), policy name, approval timestamp

### 5.3 Payroll CSV (Xero-Compatible)
- Xero-formatted payroll CSV export
- Includes employee ID mapping, earnings rate mapping
- Ordinary hours, overtime hours, leave hours breakdown
- Pay period start/end date headers
- Export readiness check endpoint
- Export history log with timestamps and status

### 5.4 Audit Log Export
- CSV export of audit trail
- Filterable by date range, user, action type

### 5.5 Employment Summary
- Per-user employment statistics
- Total timesheets submitted, approved, rejected
- Leave summary by type
- Hours summary with OT breakdown

---

## 6. Xero Integration

### 6.1 Employee Linking
- Link system users to Xero employee IDs
- Unlink Xero associations
- Track linking timestamps and who performed the link

### 6.2 Pay Item Mapping
- Map timesheet categories to Xero earnings rates
- Supported categories: ordinary hours, OT 1.5x, OT 2x, Saturday, Sunday, public holiday, annual leave, sick leave, personal leave, RDO, workers comp, injury leave, travel/site/tool allowances
- Active/inactive mapping toggle

### 6.3 Payroll Export
- Readiness check before export (validates mappings and links)
- Batch export with date range selection
- Export status tracking (completed, failed, pending)
- Export history with full details
- Error logging for failed exports

---

## 7. Compliance & Rules

### 7.1 Compliance Rules Engine
- Configurable rule types: break_time, overtime_daily, overtime_weekly, shift_length, long_shift_no_break
- Set thresholds in hours
- Action levels: flag, warn, block
- Active/inactive toggle per rule
- Rule description and naming

### 7.2 Violation Tracking
- Automatic violation detection on timesheet submission
- Per-day violation details (actual value vs. threshold)
- Violation status: open, acknowledged, waived
- Admin acknowledgement with timestamp
- Violation linked to specific timesheet and rule

### 7.3 Admin Flags
- Automatic flags for configuration issues:
  - Missing foreman configuration
  - Apprentice supervisor missing
  - Apprentice hours mismatch
  - Apprentice supervisor not found
- Flag status: open or resolved
- Resolution tracking with admin ID and timestamp

---

## 8. Reminder System

### 8.1 Automated Reminders
- Cron-based scheduler for missing/overdue timesheets
- Configurable reminder day and time
- Timezone support (default: Australia/Sydney)
- Maximum reminder count before escalation
- Configurable interval between reminders
- Automatic escalation to admin after N reminders

### 8.2 Reminder Schedules
- Multiple independent reminder schedules
- Schedule naming
- Multi-day scheduling (e.g., Monday + Friday)
- Target group selection: all employees or specific user IDs
- Escalation schedule support
- Template types: standard, strict, payroll
- Template-based quick setup

### 8.3 Scheduler Control
- Start/stop scheduler manually
- Check scheduler status
- Force run reminders immediately
- Reminder log history with delivery status

### 8.4 Email Configuration
- Configurable email provider (SMTP, SendGrid, Resend, or none)
- Set email recipient addresses
- Email delivery tracking (pending, sent, failed, skipped)
- Error logging for failed deliveries

---

## 9. Job Management

### 9.1 Job Register
- Create and manage job records
- Fields: job number (unique), address, normalised address, client name, site contact, site phone, supervisor, notes
- Active/inactive toggle
- Search and lookup endpoints for typeahead in timesheet entry

### 9.2 Distance Calculation
- Google Maps Distance Matrix API integration
- Calculate distance between addresses in kilometres
- Duration calculation in minutes
- Result caching per origin/destination pair (avoids duplicate API calls)
- Cache lookup endpoint

---

## 10. Declaration Management

### 10.1 Versioned Declarations
- Create legal declaration text versions
- Version numbering
- Active/inactive toggle per version
- Effective date range (from/to)
- Only one active declaration at a time
- Declaration displayed to employees during submission

---

## 11. Admin Dashboards

### 11.1 Admin Dashboard
- **Pending Approvals Tab**: View and action pending timesheets (approve, reject, edit, lock)
- **All Timesheets Tab**: Searchable list of all timesheets with status filtering, date filtering, and bulk operations
- **Users Tab**: Full user management with role display, foreman assignment, apprentice toggle, active/disabled status, clickable names linking to profile pages
- **Jobs Tab**: Job register management (create, edit, activate/deactivate)
- **Audit Logs Tab**: Searchable audit trail with export capability
- **Settings Tabs**: Email, reminders, compliance, Xero, declarations, overtime policies

### 11.2 Principal Dashboard
- All admin capabilities plus:
- Role management (promote/demote users)
- Permission management (grant/revoke individual permissions)
- Role template application
- Xero employee linking/unlinking
- Force approve, force unlock, value override
- Compliance rule management
- Declaration version management
- Reminder schedule configuration

### 11.3 Foreman Inbox
- Pending timesheets from assigned employees
- Team statistics (employees assigned, pending count)
- Approve/reject individual timesheets with reasons
- Processed timesheets history
- Employee list view

### 11.4 User Profile Dashboard (Admin View)
- **Summary Tiles**: User info (email, type, start date, pay rate/policy), work totals (hours, submissions, km, open flags), overtime breakdown (ordinary, OT1 at 1.5x, OT2 at 2.0x)
- **Leave Breakdown**: Colour-coded cards with progress bars for 6 leave types (annual, sick, RDO, personal, unpaid, public holiday)
- **Leave Chart**: Stacked bar chart showing leave breakdown by month
- **Overtime Chart**: Grouped bar chart showing ordinary/OT1/OT2 hours by week
- **Work Patterns**: Average weekly hours, weeks with OT, average km/week, rejection count
- **Activity Timeline**: Dynamically generated from audit logs and timesheet data with category filtering (leave, overtime, admin, compliance, reminders, submissions, approvals), severity indicators (INFO, WARN, HIGH), and expandable event list
- **Range Selector**: Financial Year, Last 12 Months, Year to Date

---

## 12. Employee-Facing Features

### 12.1 Timesheet History
- Organised by year and month
- View submitted/approved/rejected timesheets
- Re-submit rejected timesheets
- Export individual timesheets (PDF/CSV)
- Status badges and timestamps

### 12.2 Edit Acknowledgement
- View admin edit details (what was changed and why)
- Accept or reject admin edits
- Accepted edits reset status for re-approval chain

### 12.3 User Reminders
- View pending reminders for missing timesheets
- Reminder count display

### 12.4 Pay Profile Visibility
- View own active pay profile
- See assigned overtime policy name and base rate

---

## 13. File Attachments & User Files

### 13.1 Timesheet Attachments
- Upload files to timesheets (receipts, doctor certificates, etc.)
- Object storage integration via presigned URLs
- Attachment metadata stored (name, path, type, upload timestamp)

### 13.2 User File Management
- Admin view of complete user file
- Aggregated view of user's timesheets, audit logs, and permissions
- Permission-gated access (VIEW_USER_FILES)

---

## 14. Security Features

### 14.1 Access Control
- Role-based route protection (Employee, Admin, Principal)
- Permission-based endpoint protection using middleware
- IDOR protection on timesheet access (employees see only own, foremen see assigned, admins see all)

### 14.2 Submission Integrity
- Duplicate submission prevention (same user + week ending check)
- Idempotency guard (10-second in-memory lock window)
- IP address and user agent tracking on submissions
- Week ending date validation (must be a Sunday)

### 14.3 Infrastructure Security
- Helmet security headers
- Rate limiting on API endpoints
- CSRF protection via csurf middleware
- PostgreSQL-backed session management

### 14.4 Audit Trail
- Comprehensive audit logging for all significant actions
- 25+ auditable action types
- Actor tracking (who performed the action)
- Target tracking (who was affected)
- Previous/new value recording for edits
- IP address and user agent logging
- Timestamp on all entries

---

## 15. Technical Architecture

### 15.1 Frontend Stack
- React 18 with TypeScript
- Vite build system
- shadcn/ui component library (Radix UI)
- Tailwind CSS with Material Design principles
- TanStack Query v5 for server state management
- React Hook Form with Zod validation
- Wouter for client-side routing
- Recharts for data visualisation
- Inter font family (Google Fonts)
- Mobile-first responsive design

### 15.2 Backend Stack
- Node.js with Express.js
- TypeScript with ES modules
- Drizzle ORM for type-safe database operations
- Passport.js for authentication
- Zod for request validation
- PDFKit for PDF generation
- Node-cron for scheduled tasks

### 15.3 Database
- Neon Serverless PostgreSQL
- 18 database tables
- Drizzle migrations for schema management
- JSONB columns for flexible daily entries and metadata
- Relational constraints with foreign keys

### 15.4 Infrastructure
- Replit hosting environment
- Object storage for file uploads
- Google Maps API integration (optional)
- Configurable email providers (SMTP, SendGrid, Resend)

---

## 16. Data Model Summary

| Table | Purpose |
|---|---|
| sessions | Auth session persistence |
| users | Employee accounts, roles, employment details |
| permissions | Granular permission grants per user |
| audit_logs | Complete action history |
| settings | System configuration key-value store |
| timesheets | Weekly timesheet records with daily JSON entries |
| submission_reminders | Reminder tracking per user per pay period |
| reminder_settings | Global reminder configuration |
| reminder_schedules | Multiple independent reminder schedules |
| reminder_logs | Sent reminder history |
| declaration_versions | Versioned legal declaration text |
| compliance_rules | Configurable compliance thresholds |
| compliance_violations | Detected rule violations |
| admin_flags | System-generated administrative alerts |
| jobs | Job register with addresses and contacts |
| distance_cache | Cached Google Maps distance results |
| role_templates | Predefined permission sets |
| overtime_policies | Configurable overtime calculation rules |
| employee_pay_profiles | Employee-to-policy assignments with rates |
| xero_pay_item_mappings | Timesheet category to Xero earnings mappings |
| xero_export_logs | Payroll export history |

---

*Document generated from live codebase analysis - February 2026*

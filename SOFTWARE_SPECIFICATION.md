# Prestige Plumbing & Drains - Timesheet Management System
# Complete Software Specification

---

## 1. SYSTEM OVERVIEW

A mobile-first web application for Prestige Plumbing & Drains employees to record weekly timesheets. Workers fill in daily hours, leave, travel, and job details through a step-by-step wizard. Foremen review and approve their team's timesheets. Administrators manage users, exports, compliance, and payroll. A Principal Admin has full override authority.

**Tech Stack:** React 18 + TypeScript (frontend), Express.js + Node.js (backend), PostgreSQL via Neon Serverless + Drizzle ORM (database), Replit Auth (authentication).

---

## 2. USER ROLES & ACCESS LEVELS

| Role | Code | Access |
|------|------|--------|
| Employee | `role = 0` | Submit own timesheets, view own history, respond to admin edits |
| Foreman | `role = 0` + assigned employees | Employee access + approve/reject assigned employees' timesheets |
| Administrator | `role = 1` | Manage all timesheets, users, jobs, exports, compliance flags |
| Principal Admin | `role = 2` | Full system control: force-approve, override, manage permissions, OT policies, declarations, Xero, reminders |

Foreman status is determined by having employees assigned via `foremanUserId` on the user record — it is not a separate role value.

---

## 3. AUTHENTICATION

- **Provider:** Replit Auth (OpenID Connect)
- **Session store:** PostgreSQL via `connect-pg-simple`
- **Login flow:** User clicks "Log in with Replit" on the landing page, authenticates via OIDC, session is created and stored in the `sessions` table
- **Dev mode:** Auto-login as Principal Admin for local development
- **Endpoint:** `GET /api/auth/user` — returns the authenticated user's profile and role

---

## 4. TIMESHEET WIZARD (Employee View)

### 4.1 Wizard Steps
The timesheet form is a multi-step wizard (not a single scrollable form):

| Step | Content |
|------|---------|
| 0 — Setup | Employee name, week ending date (Sunday only — auto-snaps to next Sunday) |
| 1–7 — Daily entries | One page per day (Monday through Sunday) |
| 8 — Review & Submit | Summary of all days, weekly totals, file attachments, signature, declaration, submit button |

### 4.2 Progress Tracking
- Visual step indicator showing current position and completed steps
- "Previous" and "Next" navigation buttons
- Step validation before advancing (e.g., hours format, required fields)

### 4.3 Daily Entry Fields (per day)
Each day captures:

| Field | Description |
|-------|-------------|
| Leave type | None, Sick Leave, Annual Leave, RDO, Public Holiday, Leave Without Pay, Workers Comp |
| Start time | Shift start (HH:MM) |
| Finish time | Shift end (HH:MM) |
| Hours | Total hours worked (auto-calculated or manual) |
| Jobs (array) | Each job has: Job Number, Location/Address, Notes |
| Job number lookup | Searches existing job database for auto-complete |
| Address lookup | Google Maps integration for address suggestions |
| Distance calculation | Calculates km between addresses via Google Maps API |
| Total kilometres | Sum of travel distances for the day |
| File attachments | Upload receipts, photos, certificates (stored via object storage) |

### 4.4 Week Ending Date Enforcement
- Only Sundays can be selected as the week ending date
- Frontend auto-snaps any selected date to the next Sunday
- Form validation rejects non-Sunday dates
- Backend validation on both draft save and submit endpoints

### 4.5 Weekly Summary Fields
| Field | Description |
|-------|-------------|
| Week reason | Required if any day has leave (options: Sick, Annual Leave, RDO, Public Holiday, Workers Comp, Other) |
| Week reason notes | Required if reason is "Other" |
| Comments | General weekly notes |
| Productivity notes | Free text |
| Total hours | Auto-summed from daily entries |
| Total kilometres | Auto-summed from daily entries |
| OT breakdown | Live overtime badges showing ordinary/OT1/OT2 hours (if employee has a pay profile) |

### 4.6 Submission Requirements
- Employee declaration checkbox (legal text pulled from active declaration version)
- Signature (drawn via signature pad or typed)
- All required fields completed

### 4.7 Draft Auto-Save
- `POST /api/timesheets/draft` — saves current state without submitting
- Drafts can be resumed and edited before submission

### 4.8 Submission
- `POST /api/timesheets/submit` — validates and creates submitted timesheet
- **Duplicate prevention:** Rejects if a submitted/approved timesheet already exists for the same user + week ending
- **Idempotency guard:** 10-second in-memory lock prevents rapid double-click submissions
- **Sunday enforcement:** Backend rejects non-Sunday week ending dates

---

## 5. TIMESHEET STATUSES & WORKFLOW

```
Draft → Submitted → Foreman Approved → Approved → Locked
                  ↘ Rejected (employee can resubmit)
                  
Approved → Pending Edit Approval (admin edits) → Employee accepts → Submitted (foreman must re-approve)
                                                → Employee rejects → Reverts to Approved
```

| Status | Code | Meaning |
|--------|------|---------|
| Draft | `draft` | Saved but not submitted |
| Submitted | `submitted` | Awaiting foreman or admin review |
| Pending Approval | `pending_approval` | Legacy/alternate pending state |
| Foreman Approved | `foreman_approved` | Foreman has approved, awaiting admin |
| Approved | `approved` | Fully approved |
| Rejected | `rejected` | Sent back with reason; employee can resubmit |
| Pending Edit Approval | `pending_edit_approval` | Admin made changes; awaiting employee acknowledgement |
| Locked | `locked` | Frozen for payroll; no further changes |

### 5.1 Admin Edit Re-approval Chain
When an admin edits an approved timesheet:
1. Status changes to `pending_edit_approval`
2. Employee reviews the changes and either accepts or rejects
3. If accepted: status resets to `submitted` (NOT approved), `approvedBy` and `approvedAt` are cleared
4. The foreman must re-approve before admin can finalise approval
5. If rejected: reverts to `approved` with original data

---

## 6. FOREMAN FEATURES

### 6.1 Foreman Inbox
- `GET /api/foreman/inbox` — lists submitted timesheets from assigned employees
- `GET /api/foreman/employees` — lists employees assigned to this foreman

### 6.2 Actions
| Action | Endpoint | Description |
|--------|----------|-------------|
| Approve | `POST /api/foreman/timesheets/:id/approve` | Sets status to `foreman_approved` |
| Reject | `POST /api/foreman/timesheets/:id/reject` | Requires rejection reason; status set to `rejected` |

### 6.3 Timesheet Detail View
- Expandable daily entries showing all fields
- Visual status indicators
- Rejection reason input dialog

---

## 7. ADMINISTRATOR FEATURES

### 7.1 Admin Dashboard
Accessed by users with role = 1 (Admin) or role = 2 (Principal).

**Tabs:**

| Tab | Content |
|-----|---------|
| Overview | Pending count, workforce stats, recent submissions |
| Timesheets | All timesheets with filtering, individual actions |
| Users | User list with role badges, status toggles |
| Jobs | Job file management (create, edit, deactivate) |
| Compliance | Active flags and violations |

### 7.2 Timesheet Management

| Action | Endpoint | Description |
|--------|----------|-------------|
| View all | `GET /api/admin/timesheets` | All timesheets across all users |
| View pending | `GET /api/admin/timesheets/pending` | Only submitted/pending timesheets |
| Approve | `POST /api/admin/timesheets/:id/approve` | Sets to `approved` |
| Reject | `POST /api/admin/timesheets/:id/reject` | Requires reason |
| Edit | `POST /api/admin/timesheets/:id/edit` | Modify hours/entries; triggers edit approval chain |
| Lock | `POST /api/admin/timesheets/:id/lock` | Freeze for payroll |
| Bulk approve | `POST /api/admin/timesheets/bulk-approve` | Approve multiple at once |
| Bulk reject | `POST /api/admin/timesheets/bulk-reject` | Reject multiple at once |
| Bulk lock | `POST /api/admin/timesheets/bulk-lock` | Lock multiple at once |

**Admin edit validation:** If an admin edit introduces leave days on a timesheet that previously had none, the system requires a `weekReason` (and notes if "Other").

### 7.3 User Management

| Action | Endpoint | Access |
|--------|----------|--------|
| List all users | `GET /api/admin/users` | Admin+ |
| Change role | `PATCH /api/admin/users/:id/role` | Principal only |
| Enable/disable | `PATCH /api/admin/users/:id/status` | Admin+ |
| Assign foreman | `PATCH /api/admin/users/:id/foreman` | Admin+ |
| Set apprentice details | `PATCH /api/admin/users/:id/apprentice` | Admin+ |
| View user file | `GET /api/users/:id/file` | Requires `view_user_files` permission |

### 7.4 Job File Management

| Action | Endpoint | Description |
|--------|----------|-------------|
| List jobs | `GET /api/admin/jobs` | All job records |
| Create job | `POST /api/admin/jobs` | Job number, address, client, contact, supervisor, notes |
| Update job | `PATCH /api/admin/jobs/:id` | Edit any field |
| Employee lookup | `GET /api/jobs/lookup` | Lookup by job number |
| Employee search | `GET /api/jobs/search` | Search by keyword |

### 7.5 Admin Flags

| Action | Endpoint |
|--------|----------|
| List flags | `GET /api/admin/flags` |
| Resolve flag | `POST /api/admin/flags/:id/resolve` |

Flag types: missing foreman config, apprentice supervisor missing, apprentice hours mismatch, apprentice supervisor not found.

### 7.6 Workforce Summary
`GET /api/admin/workforce-summary` — returns aggregate statistics:
- Total employees, active count
- Submissions this week/month
- Pending approvals count
- Average hours per employee

---

## 8. PRINCIPAL ADMIN FEATURES

All admin features plus the following exclusive capabilities:

### 8.1 Force Actions

| Action | Endpoint | Description |
|--------|----------|-------------|
| Force approve | `POST /api/principal/timesheets/:id/force-approve` | Bypass normal workflow |
| Force unlock | `POST /api/principal/timesheets/:id/force-unlock` | Unlock a locked timesheet |
| Override | `POST /api/principal/timesheets/:id/override` | Directly set any field/status |

### 8.2 Permissions System

Granular per-user permissions managed by Principal Admin only.

| Endpoint | Action |
|----------|--------|
| `GET /api/users/:id/permissions` | View user's permissions |
| `POST /api/admin/users/:id/permissions` | Grant a permission |
| `DELETE /api/admin/users/:id/permissions/:permission` | Revoke a permission |
| `POST /api/admin/users/:id/apply-role-template` | Apply a role template |

**Available permissions:**

| Category | Permission Keys |
|----------|----------------|
| Account & Access | `create_users`, `disable_users`, `reset_passwords`, `change_user_roles`, `set_employment_dates` |
| Timesheet | `submit_timesheets`, `edit_own_timesheets`, `edit_submitted_timesheets`, `edit_approved_timesheets`, `approve_timesheets`, `reject_timesheets`, `lock_timesheets` |
| Legal / Approval | `bypass_user_approval`, `view_audit_logs`, `export_audit_logs` |
| Export & Distribution | `export_timesheets_csv`, `export_timesheets_pdf`, `export_payroll_csv` |
| Admin | `manage_compliance_rules`, `view_admin_flags`, `resolve_admin_flags`, `manage_declarations`, `manage_xero_integration`, `view_user_files`, `manage_jobs` |

### 8.3 Role Templates

| Endpoint | Action |
|----------|--------|
| `GET /api/admin/role-templates` | List all templates |
| `POST /api/admin/role-templates` | Create new template |
| `PATCH /api/admin/role-templates/:id` | Update template |
| `DELETE /api/admin/role-templates/:id` | Delete template |
| `POST /api/admin/role-templates/:id/apply/:userId` | Apply template to user |

A role template is a saved bundle of permissions that can be applied to users in one action.

### 8.4 Declaration Versioning

| Endpoint | Action |
|----------|--------|
| `GET /api/declaration` | Get active declaration text (public) |
| `GET /api/admin/declarations` | List all declaration versions |
| `POST /api/admin/declarations` | Create new version (Principal only) |

The active declaration is the legal text employees must agree to when submitting a timesheet. Principal can update the wording and a new version is created (old versions are preserved).

### 8.5 Reminder System

**Scheduler control:**

| Endpoint | Action |
|----------|--------|
| `GET /api/admin/reminder-scheduler/status` | Check scheduler running/stopped |
| `POST /api/admin/reminder-scheduler/start` | Start the scheduler |
| `POST /api/admin/reminder-scheduler/stop` | Stop the scheduler |
| `POST /api/admin/reminder-scheduler/run-now` | Trigger immediate check |
| `GET /api/admin/reminder-logs` | View sent reminder history |

**Reminder schedules (multiple independent schedules):**

| Endpoint | Action |
|----------|--------|
| `GET /api/admin/reminder-schedules` | List schedules |
| `POST /api/admin/reminder-schedules` | Create schedule |
| `PATCH /api/admin/reminder-schedules/:id` | Update schedule |
| `DELETE /api/admin/reminder-schedules/:id` | Delete schedule |
| `POST /api/admin/reminder-schedules/apply-template` | Apply a preset template (standard/strict/payroll) |

Each schedule defines: name, enabled flag, days of week, time, timezone (default Australia/Sydney), target group (all or specific users), escalation flag, template type.

**Email service:** Configurable provider (SMTP, SendGrid, Resend, or none). If none configured, reminders are logged but not sent.

### 8.6 Compliance Rules

| Endpoint | Action |
|----------|--------|
| Via Principal Dashboard UI | Create, edit, enable/disable compliance rules |
| `GET /api/timesheets/:id/violations` | View violations for a timesheet |
| `POST /api/admin/violations/:id/acknowledge` | Acknowledge a violation |

**Rule types:** break_time, overtime_daily, overtime_weekly, shift_length, long_shift_no_break

Each rule has: name, description, threshold (hours), action (flag/warn/block), active status.

---

## 9. OVERTIME RULES ENGINE

### 9.1 Overtime Policies

| Endpoint | Action |
|----------|--------|
| `GET /api/admin/overtime-policies` | List all policies |
| `GET /api/admin/overtime-policies/:id` | Get single policy detail |
| `POST /api/admin/overtime-policies` | Create policy |
| `PATCH /api/admin/overtime-policies/:id` | Update policy |
| `DELETE /api/admin/overtime-policies/:id` | Delete policy (Principal only) |

**Policy fields:**

| Field | Description | Default |
|-------|-------------|---------|
| `policyName` | Display name | Required |
| `ordinaryDailyHours` | Hours before OT kicks in | 8.00 |
| `otBand1Hours` | Hours in OT Band 1 (time-and-a-half zone) | 2.00 |
| `otBand1Multiplier` | Pay multiplier for Band 1 | 1.50 |
| `otBand2Multiplier` | Pay multiplier for Band 2 (beyond Band 1) | 2.00 |
| `minShiftHours` | Minimum shift guarantee (null = none) | null |
| `roundingIncrement` | Round hours to nearest increment | 0.25 |
| `appliesBy` | "daily" or "weekly" calculation | daily |
| `effectiveFrom` | Date the policy takes effect | Required |
| `policyNotes` | Free text notes | null |

### 9.2 Employee Pay Profiles

| Endpoint | Action |
|----------|--------|
| `GET /api/admin/pay-profiles` | List all profiles (Admin+) |
| `GET /api/my-pay-profile` | Get current user's active profile |
| `POST /api/admin/pay-profiles` | Create profile |
| `POST /api/admin/pay-profiles/bulk-assign` | Assign policy to multiple employees |
| `PATCH /api/admin/pay-profiles/:id` | Update profile |
| `DELETE /api/admin/pay-profiles/:id` | Delete profile (Principal only) |

**Profile fields:**

| Field | Description |
|-------|-------------|
| `userId` | Employee this profile belongs to |
| `overtimePolicyId` | Which OT policy applies |
| `baseHourlyRate` | Employee's base rate (e.g., $55.00/hr) |
| `awardTag` | Award classification tag |
| `agreementTag` | Agreement reference |
| `effectiveFrom` | When this profile takes effect |
| `effectiveTo` | When this profile expires (null = current) |

### 9.3 Calculation Engine

`POST /api/overtime/calculate` — calculate OT breakdown for given hours

**Input:** `{ dailyHours: number[], baseRate: number, policyId: string }`

**Calculation logic (daily mode):**
1. Apply minimum shift hours (if set and hours > 0 but below minimum)
2. Apply rounding increment (round to nearest increment, e.g., 0.25)
3. Split hours into bands:
   - **Ordinary:** First `ordinaryDailyHours` (default 8)
   - **OT Band 1:** Next `otBand1Hours` (default 2) at `otBand1Multiplier` (default 1.5x)
   - **OT Band 2:** Everything beyond at `otBand2Multiplier` (default 2.0x)
4. Calculate pay for each band: hours x baseRate x multiplier
5. Sum for daily total

**Weekly aggregation:** Sum all 7 daily breakdowns into weekly totals.

**Output (PayBreakdown):**
```
{
  ordinaryHours, otHoursBand1, otHoursBand2,
  ordinaryPay, otPayBand1, otPayBand2,
  totalPay, payableHours, recordedHours,
  policyApplied: { policyId, policyName, ordinaryDailyHours, otBand1Hours, otBand1Multiplier, otBand2Multiplier, roundingIncrement }
}
```

### 9.4 Live OT Badges
On the timesheet form, if the employee has an active pay profile, live badges display alongside hours showing the ordinary/OT1/OT2 breakdown in real time as they enter hours.

### 9.5 Policy Snapshots
When a timesheet is submitted, the OT policy parameters at that point in time are stored with the timesheet record, ensuring historical accuracy even if the policy is later changed.

### 9.6 Golden Test Scenarios (verified)

| Scenario | Hours | Ordinary | OT1 | OT2 |
|----------|-------|----------|-----|-----|
| G1 | 8h | 8 | 0 | 0 |
| G2 | 9h | 8 | 1 | 0 |
| G3 | 10h | 8 | 2 | 0 |
| G4 | 12h | 8 | 2 | 2 |

(Using default policy: 8h ordinary, 2h OT1 @1.5x, remainder OT2 @2.0x)

---

## 10. EXPORT FEATURES

### 10.1 Individual Timesheet Export

| Format | Endpoint | Content |
|--------|----------|---------|
| CSV | `GET /api/timesheets/:id/export/csv` | Header info + daily rows + OT breakdown section |
| PDF | `GET /api/timesheets/:id/export/pdf` | Formatted PDF with all details, declaration, timestamps |

### 10.2 Bulk Export (Admin)

| Format | Endpoint | Notes |
|--------|----------|-------|
| CSV (payroll) | `POST /api/admin/timesheets/export/csv` | Multi-employee CSV with OT breakdown columns |
| PDF (combined) | `POST /api/admin/timesheets/export/pdf` | One PDF, one page per timesheet |

**Status filtering:** Both bulk endpoints default to Approved-only timesheets. Pass `statusFilter` in the request body to override (e.g., `"submitted"`, `"locked"`, or `null` for all).

**Payroll CSV columns include:** Employee name, week ending, status, daily hours (Mon-Sun), total hours, ordinary hours, OT1 hours, OT1 pay, OT2 hours, OT2 pay, total pay, policy name, approved by, approved at, comments.

### 10.3 Audit Log Export
`GET /api/admin/audit-logs/export` — exports audit log entries as CSV with optional date range filtering.

---

## 11. XERO INTEGRATION

### 11.1 Employee Linking

| Endpoint | Action |
|----------|--------|
| `POST /api/admin/users/:id/xero-link` | Link employee to Xero employee ID |
| `DELETE /api/admin/users/:id/xero-link` | Unlink employee from Xero |

### 11.2 Pay Item Mappings

| Endpoint | Action |
|----------|--------|
| `GET /api/admin/xero/pay-items` | List timesheet-to-Xero earnings rate mappings |
| `POST /api/admin/xero/pay-items` | Create/update mapping |

### 11.3 Payroll Export

| Endpoint | Action |
|----------|--------|
| `GET /api/admin/xero/payroll-readiness` | Check which employees are ready for Xero export |
| `POST /api/admin/xero/export` | Export approved timesheets to Xero format |
| `GET /api/admin/xero/exports` | View export history/logs |

---

## 12. DISTANCE & TRAVEL

| Endpoint | Action |
|----------|--------|
| `POST /api/calculate-distance` | Calculate distance between origin and destination using Google Maps API |
| `GET /api/distance-cache` | View cached distance results |

Results are cached in the `distance_cache` table to avoid repeated API calls for the same routes. Returns kilometres and estimated duration in minutes.

---

## 13. USER FILE & EMPLOYMENT HISTORY

### 13.1 User File Page
`GET /api/users/:id/file` — returns comprehensive user record including:
- Personal details (name, email, role, employment type, pay category)
- Employment dates (start, end)
- Xero linking status
- Timesheet history
- Audit log entries for this user
- Current permissions

### 13.2 Employment Summary
`GET /api/users/:id/employment-summary` — aggregate stats for a user:
- Total timesheets submitted
- Approved/rejected/pending counts
- Average weekly hours
- Total hours by period

Access control: employees can view own summary; admins/principals can view anyone's.

---

## 14. TIMESHEET HISTORY (Employee View)

- `GET /api/timesheets` — all timesheets for the current user
- `GET /api/timesheets/history/organized` — grouped by year and month
- `GET /api/timesheets/reminders` — missing/overdue/rejected timesheets for the last 4 weeks

Displays status badges, expandable details, CSV/PDF download per timesheet.

---

## 15. EMPLOYEE EDIT RESPONSE

When an admin edits a timesheet and sets it to `pending_edit_approval`:

`POST /api/timesheets/:id/edit-response`

| Field | Description |
|-------|-------------|
| `response` | `"accept"` or `"reject"` |
| `reason` | Required if rejecting |

- **Accept:** Status resets to `submitted`, `approvedBy`/`approvedAt` cleared, foreman must re-approve
- **Reject:** Status reverts to `approved`, original data restored

---

## 16. SECURITY FEATURES

| Feature | Description |
|---------|-------------|
| Duplicate submission prevention | Cannot submit two timesheets for the same user + week ending |
| Idempotency guard | 10-second lock window prevents double-click submissions |
| IDOR protection | `GET /api/timesheets/:id` enforces ownership — employees see only own, foremen see assigned, admins see all |
| CSRF protection | `csurf` middleware on all mutating endpoints |
| Rate limiting | Express rate limiter on API endpoints |
| Helmet | Security headers (CSP, HSTS, etc.) |
| Role-based middleware | `isAuthenticated`, `isAdminOrPrincipal`, `isPrincipalAdmin`, `hasPermission()` |
| Sunday enforcement | Week ending dates validated as Sundays on both frontend and backend |

---

## 17. AUDIT LOGGING

Every significant action is logged to the `audit_logs` table:

| Action Category | Events Logged |
|----------------|---------------|
| Timesheet | created, draft_saved, submitted, approved, rejected, edited, edit_requested, edit_approved, edit_rejected, locked, unlocked |
| User | created, updated, disabled, enabled, role_changed |
| Permission | granted, revoked |
| Export | export_csv, export_pdf, export_payroll |
| Compliance | rule_created, rule_updated, violation_flagged, violation_acknowledged |
| Reminder | sent, escalated, settings_updated |
| Other | declaration_version_created, job_created, job_updated, job_disabled, role_template_applied, bulk_approve, bulk_reject, bulk_lock |

Each log entry records: user who acted, target user (if applicable), timesheet ID (if applicable), action type, details JSON, previous/new values (for edits), IP address, user agent, timestamp.

---

## 18. SEED DATA / TEST PACK

`POST /api/admin/seed-test-data` (Principal only) — creates test data:

| User | Role | Details |
|------|------|---------|
| PA_1 | Principal Admin | Full system access |
| AD_1 | Administrator | Admin access |
| FM_A | Foreman | Has TR_1 and AP_1 assigned |
| TR_1 | Tradesperson (Employee) | $55/hr base rate |
| AP_1 | Apprentice (Employee) | $28/hr base rate |

Also creates:
- **Default Test Policy:** 8h ordinary, 2h OT1 @1.5x, remainder @2.0x, 0.25 rounding
- **Pay profiles** for TR_1 and AP_1 linked to the test policy
- **Supervisor relationships:** TR_1 and AP_1 assigned to FM_A as foreman

---

## 19. EMAIL CONFIGURATION

| Endpoint | Action |
|----------|--------|
| `GET /api/settings/email` | View current email provider settings |
| `POST /api/settings/email` | Update email provider settings |

Supported providers: SMTP, SendGrid, Resend, or none (log only).

---

## 20. FILE ATTACHMENTS

Employees can attach files to their timesheet entries:
- Supported formats: PDF, JPG, JPEG, PNG, GIF, HEIC
- Maximum 10 files per timesheet
- Files stored via presigned URL upload flow to object storage
- Displayed as a list with file type icons and remove buttons

---

## 21. SIGNATURE CAPTURE

On the review step, employees must provide a signature:
- Draw mode: canvas-based drawing pad
- Type mode: typed name rendered as signature
- Signature data stored with the timesheet record
- Required for submission

---

## 22. DATABASE TABLES SUMMARY

| Table | Purpose |
|-------|---------|
| `sessions` | Replit Auth session persistence |
| `users` | Employee records, roles, Xero links |
| `permissions` | Per-user granular permissions |
| `audit_logs` | Action history |
| `timesheets` | Weekly timesheet records with daily JSON entries |
| `settings` | System configuration key/value pairs |
| `xero_pay_item_mappings` | Timesheet category to Xero earnings rate links |
| `xero_export_logs` | Payroll export history |
| `compliance_rules` | Break/OT/shift length rules |
| `compliance_violations` | Logged violations of compliance rules |
| `admin_flags` | Issues needing admin attention |
| `reminder_logs` | Sent reminder tracking |
| `reminder_schedules` | Multiple reminder schedule configurations |
| `jobs` | Job file records (number, address, client, contact) |
| `distance_cache` | Cached Google Maps distance results |
| `role_templates` | Saved permission bundles |
| `declaration_versions` | Versioned legal declaration text |
| `overtime_policies` | Configurable OT calculation rules |
| `employee_pay_profiles` | Links employees to OT policies with base rates |

---

## 23. FRONTEND PAGES & ROUTES

| Path | Page | Access |
|------|------|--------|
| `/` | Landing page (unauthenticated) or Timesheet wizard (authenticated) | Public / Employee+ |
| `/history` | Timesheet history | Employee+ |
| `/foreman` | Foreman inbox | Foreman |
| `/admin` | Admin dashboard | Admin+ |
| `/principal` | Principal dashboard | Principal only |
| `/user-file` | User file browser | Admin+ with `view_user_files` permission |

---

## 24. API ENDPOINT COMPLETE REFERENCE

### Authentication
| Method | Path | Access |
|--------|------|--------|
| GET | `/api/auth/user` | Authenticated |

### Timesheets (Employee)
| Method | Path | Access |
|--------|------|--------|
| POST | `/api/timesheets/draft` | Authenticated |
| POST | `/api/timesheets/submit` | Authenticated |
| GET | `/api/timesheets` | Authenticated (own) |
| GET | `/api/timesheets/history/organized` | Authenticated (own) |
| GET | `/api/timesheets/reminders` | Authenticated (own) |
| GET | `/api/timesheets/:id` | Authenticated (own/assigned/admin) |
| POST | `/api/timesheets/:id/edit-response` | Authenticated (own) |
| GET | `/api/timesheets/:id/export/csv` | Authenticated |
| GET | `/api/timesheets/:id/export/pdf` | Authenticated |
| GET | `/api/timesheets/:id/violations` | Authenticated |

### Employment
| Method | Path | Access |
|--------|------|--------|
| GET | `/api/users/:id/employment-summary` | Authenticated (own/admin) |
| GET | `/api/users/:id/file` | `view_user_files` permission |
| GET | `/api/users/:id/permissions` | Authenticated |

### Distance & Jobs
| Method | Path | Access |
|--------|------|--------|
| POST | `/api/calculate-distance` | Authenticated |
| GET | `/api/distance-cache` | Authenticated |
| GET | `/api/jobs/lookup` | Authenticated |
| GET | `/api/jobs/search` | Authenticated |

### Settings
| Method | Path | Access |
|--------|------|--------|
| GET | `/api/settings/email` | Authenticated |
| POST | `/api/settings/email` | Authenticated |

### Declarations
| Method | Path | Access |
|--------|------|--------|
| GET | `/api/declaration` | Public |

### OT Calculation
| Method | Path | Access |
|--------|------|--------|
| POST | `/api/overtime/calculate` | Authenticated |
| GET | `/api/my-pay-profile` | Authenticated |

### Foreman
| Method | Path | Access |
|--------|------|--------|
| GET | `/api/foreman/inbox` | Foreman |
| GET | `/api/foreman/employees` | Foreman |
| POST | `/api/foreman/timesheets/:id/approve` | Foreman |
| POST | `/api/foreman/timesheets/:id/reject` | Foreman |

### Admin
| Method | Path | Access |
|--------|------|--------|
| GET | `/api/admin/users` | Admin+ |
| PATCH | `/api/admin/users/:id/role` | Principal |
| PATCH | `/api/admin/users/:id/status` | Admin+ |
| PATCH | `/api/admin/users/:id/foreman` | Admin+ |
| PATCH | `/api/admin/users/:id/apprentice` | Admin+ |
| POST | `/api/admin/users/:id/permissions` | Principal |
| DELETE | `/api/admin/users/:id/permissions/:permission` | Principal |
| POST | `/api/admin/users/:id/apply-role-template` | Principal |
| GET | `/api/admin/timesheets` | Admin+ |
| GET | `/api/admin/timesheets/pending` | Admin+ |
| POST | `/api/admin/timesheets/:id/approve` | Admin+ |
| POST | `/api/admin/timesheets/:id/reject` | Admin+ |
| POST | `/api/admin/timesheets/:id/edit` | Admin+ |
| POST | `/api/admin/timesheets/:id/lock` | Admin+ |
| POST | `/api/admin/timesheets/bulk-approve` | Admin+ |
| POST | `/api/admin/timesheets/bulk-reject` | Admin+ |
| POST | `/api/admin/timesheets/bulk-lock` | Admin+ |
| POST | `/api/admin/timesheets/export/csv` | Admin+ |
| POST | `/api/admin/timesheets/export/pdf` | Admin+ |
| GET | `/api/admin/workforce-summary` | Admin+ |
| GET | `/api/admin/flags` | Admin+ |
| POST | `/api/admin/flags/:id/resolve` | Admin+ |
| GET | `/api/admin/jobs` | Admin+ |
| POST | `/api/admin/jobs` | Admin+ |
| PATCH | `/api/admin/jobs/:id` | Admin+ |
| GET | `/api/admin/audit-logs/export` | Admin+ |
| GET | `/api/admin/reminder-logs` | Admin+ |
| POST | `/api/admin/violations/:id/acknowledge` | Admin+ |
| GET | `/api/admin/declarations` | Admin+ |
| GET | `/api/admin/overtime-policies` | Authenticated |
| GET | `/api/admin/overtime-policies/:id` | Authenticated |
| POST | `/api/admin/overtime-policies` | Authenticated |
| PATCH | `/api/admin/overtime-policies/:id` | Authenticated |
| DELETE | `/api/admin/overtime-policies/:id` | Principal |
| GET | `/api/admin/pay-profiles` | Admin+ |
| POST | `/api/admin/pay-profiles` | Authenticated |
| POST | `/api/admin/pay-profiles/bulk-assign` | Authenticated |
| PATCH | `/api/admin/pay-profiles/:id` | Authenticated |
| DELETE | `/api/admin/pay-profiles/:id` | Principal |

### Principal Only
| Method | Path | Access |
|--------|------|--------|
| POST | `/api/principal/timesheets/:id/force-approve` | Principal |
| POST | `/api/principal/timesheets/:id/force-unlock` | Principal |
| POST | `/api/principal/timesheets/:id/override` | Principal |
| POST | `/api/admin/declarations` | Principal |
| GET | `/api/admin/reminder-scheduler/status` | Principal |
| POST | `/api/admin/reminder-scheduler/start` | Principal |
| POST | `/api/admin/reminder-scheduler/stop` | Principal |
| POST | `/api/admin/reminder-scheduler/run-now` | Principal |
| GET | `/api/admin/reminder-schedules` | Principal |
| POST | `/api/admin/reminder-schedules` | Principal |
| PATCH | `/api/admin/reminder-schedules/:id` | Principal |
| DELETE | `/api/admin/reminder-schedules/:id` | Principal |
| POST | `/api/admin/reminder-schedules/apply-template` | Principal |
| GET | `/api/admin/role-templates` | Principal |
| POST | `/api/admin/role-templates` | Principal |
| PATCH | `/api/admin/role-templates/:id` | Principal |
| DELETE | `/api/admin/role-templates/:id` | Principal |
| POST | `/api/admin/role-templates/:id/apply/:userId` | Principal |
| POST | `/api/admin/seed-test-data` | Principal |

### Xero Integration
| Method | Path | Access |
|--------|------|--------|
| POST | `/api/admin/users/:id/xero-link` | Principal |
| DELETE | `/api/admin/users/:id/xero-link` | Principal |
| GET | `/api/admin/xero/pay-items` | Admin+ |
| POST | `/api/admin/xero/pay-items` | Principal |
| GET | `/api/admin/xero/payroll-readiness` | Admin+ |
| POST | `/api/admin/xero/export` | Admin+ |
| GET | `/api/admin/xero/exports` | Admin+ |

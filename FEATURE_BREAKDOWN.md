# Prestige Plumbing & Drains - Detailed Feature Breakdown

This document provides an in-depth breakdown of every feature in the system, including how it works, what data flows through it, validation rules, and behaviour details.

---

## 1. Authentication & Session Management

### How It Works
- Users sign in via Replit Auth (OpenID Connect protocol).
- On first login, the system automatically creates a user record using data from the identity provider (name, email, profile image).
- Sessions are stored in PostgreSQL using the `sessions` table, ensuring persistence across server restarts.
- In development mode, the system auto-logs in as a Principal Admin to simplify testing.

### Data Flow
```
User clicks "Log In"
  -> Redirected to Replit Auth (OIDC provider)
  -> Provider returns identity token (sub, email, name, picture)
  -> Server calls storage.upsertUser() to create or update user record
  -> Session created in sessions table (sid, sess JSON, expiry)
  -> User redirected to timesheet page
```

### Session Details
| Field | Description |
|---|---|
| sid | Unique session identifier (primary key) |
| sess | Full session data as JSONB (includes user claims, cookies) |
| expire | Session expiry timestamp (indexed for cleanup) |

---

## 2. User Roles & Hierarchy

### Role Definitions

| Role | Value | Access Level | Description |
|---|---|---|---|
| Employee | 0 | Basic | Submit timesheets, view own history, respond to edits |
| Administrator | 1 | Management | Approve/reject timesheets, manage users, run exports, configure settings |
| Principal Admin | 2 | Full Control | All admin powers plus: change roles, force approve, force unlock, override values, manage compliance rules, configure declarations |

### Role-Based Route Access
| Page/Action | Employee | Admin | Principal |
|---|---|---|---|
| Submit timesheet | Yes | Yes | Yes |
| View own history | Yes | Yes | Yes |
| Foreman inbox | If assigned as foreman | Yes | Yes |
| Admin dashboard | No | Yes | Yes |
| Principal dashboard | No | No | Yes |
| Change user roles | No | No | Yes |
| Force approve/unlock | No | No | Yes |

### Middleware Chain
1. `isAuthenticated` - Checks valid session exists
2. `isAdminOrPrincipal` - Requires role >= 1
3. `isPrincipalAdmin` - Requires role = 2
4. `hasPermission(key)` - Checks specific permission grant in permissions table

---

## 3. Granular Permissions System

### How Permissions Work
- Each permission is a row in the `permissions` table linking a user ID to a permission key.
- Permissions have a `granted` boolean (allows revoking without deleting the record).
- Principal Admins automatically pass all permission checks (hardcoded bypass in `hasPermission`).
- Permissions are checked via middleware: `hasPermission(PERMISSION_KEYS.SOME_KEY)`.

### Permission Table Schema
| Field | Type | Description |
|---|---|---|
| id | UUID | Auto-generated |
| userId | String | User this permission belongs to |
| permission | String | Permission key (e.g., "approve_timesheets") |
| granted | Boolean | Whether the permission is active |
| grantedBy | String | Who granted this permission |
| grantedAt | Timestamp | When it was granted |

### All 30 Permission Keys
| Category | Key | What It Controls |
|---|---|---|
| Account & Access | create_users | Can create new user accounts |
| | disable_users | Can enable/disable user accounts |
| | reset_passwords | Can reset user credentials |
| | change_user_roles | Can promote/demote users between roles |
| | set_employment_dates | Can set start/end employment dates |
| Timesheet | submit_timesheets | Can submit timesheets |
| | edit_own_timesheets | Can edit own drafts |
| | edit_submitted_timesheets | Can edit timesheets already submitted |
| | edit_approved_timesheets | Can edit approved timesheets |
| | approve_timesheets | Can approve timesheets |
| | reject_timesheets | Can reject timesheets |
| | lock_timesheets | Can lock timesheets after approval |
| Legal / Approval | bypass_user_approval | Can bypass employee acknowledgement of edits |
| | view_audit_logs | Can view the audit trail |
| | export_audit_logs | Can export audit data to CSV |
| Export & Distribution | export_timesheets | Can export timesheets (PDF/CSV) |
| | email_timesheets | Can email timesheet reports |
| | set_email_recipients | Can configure email recipients |
| Reporting | view_leave_balances | Can view leave balance reports |
| | view_overtime_totals | Can view overtime summary reports |
| | view_attendance_summaries | Can view attendance reports |
| | view_all_timesheets | Can view timesheets from all users |
| User Files | view_user_files | Can access user file records |
| Overtime Policy | overtime_policy_view | Can view overtime policies |
| | overtime_policy_edit | Can create/edit policies |
| | overtime_policy_assign | Can assign policies to employees |
| Payroll Export | payroll_export_view | Can view payroll export history |
| | payroll_export_run | Can execute payroll exports |
| User Profile | view_user_profile | Can view user profile dashboards |
| | view_user_activity_feed | Can view user activity timelines |
| | view_user_pay_summary | Can view user pay summaries |

---

## 4. Role Templates

### How They Work
- Templates are predefined sets of permissions stored in the `role_templates` table.
- An admin can create a template (e.g., "Foreman" or "Payroll Officer") with a specific list of permission keys.
- Applying a template to a user grants all the permissions in that template at once.
- Templates can be marked as default.
- One template can be applied to many users.

### Template Schema
| Field | Type | Description |
|---|---|---|
| id | UUID | Auto-generated |
| name | String | Template name (unique) |
| description | Text | What this template is for |
| permissions | JSONB | Array of permission key strings |
| isDefault | Boolean | Whether this is a default template |
| createdBy | String | Who created it |

### API Endpoints
| Method | Path | Action |
|---|---|---|
| GET | /api/admin/role-templates | List all templates |
| POST | /api/admin/role-templates | Create new template |
| PATCH | /api/admin/role-templates/:id | Update template |
| DELETE | /api/admin/role-templates/:id | Delete template |
| POST | /api/admin/role-templates/:id/apply/:userId | Apply template to user |

---

## 5. Timesheet Wizard - Step by Step

### Wizard Steps (9 total)
| Step | Name | What Happens |
|---|---|---|
| 0 | Timesheet Info | Enter employee name, select week ending date (must be a Sunday) |
| 1 | Monday | Enter daily work details |
| 2 | Tuesday | Enter daily work details |
| 3 | Wednesday | Enter daily work details |
| 4 | Thursday | Enter daily work details |
| 5 | Friday | Enter daily work details |
| 6 | Saturday | Weekend day - defaults to "not worked", toggle to enable |
| 7 | Sunday | Weekend day - defaults to "not worked", toggle to enable |
| 8 | Review & Submit | Review all entries, add signature, submit |

### Navigation Rules
- **Header step**: Cannot proceed until employee name and week ending date are filled in.
- **Daily steps**: Cannot proceed if hours are entered but no job location is provided.
- **Back button**: Always available (except on step 0).
- **Direct step navigation**: Can jump to any completed step via the step indicator.
- **Progress bar**: Shows percentage completion (current step / total steps).

### Daily Entry Fields (per day)
| Field | Type | Required | Description |
|---|---|---|---|
| start | Time string | No | Shift start time (HH:MM format) |
| finish | Time string | No | Shift end time (HH:MM format) |
| lunchBreak | Number | No | Lunch break in minutes |
| hours | Number | No | Total worked hours (auto-calculated or manual) |
| jobs | Array | Conditional | At least 1 job with location required when hours > 0 |
| jobs[].jobNo | String | No | Job number from job register |
| jobs[].location | String | Yes (if hours > 0) | Job site address |
| jobs[].kilometers | Number | No | Distance to this job |
| totalKilometers | Number | Auto | Sum of all job kilometres |
| leaveType | Enum | No | none, sick, annual, personal, rdo, other |
| comments | String | No | Notes for this day |
| headSupervisorUserId | String | No | Assigned supervisor for this day |
| headSupervisorName | String | No | Supervisor display name |
| dayType | Enum | Auto | weekday, saturday, sunday, public_holiday |
| workedFlag | Boolean | Auto | Whether the day was worked (auto-set for weekends) |

### Hours Auto-Calculation Formula
```
Net Hours = ((finishHour * 60 + finishMin) - (startHour * 60 + startMin)) / 60 - (lunchBreak / 60)
Result = max(0, round to 2 decimal places)
```

### Validation Rules on Submission
1. Employee name must not be empty
2. Week ending date must be a valid Sunday
3. Employee declaration checkbox must be checked
4. Employee signature must be provided
5. Signature date must be set
6. Every day with hours > 0 must have at least one job with a location
7. If any day has leave (not "none"), weekReason is required
8. If weekReason is "other", weekReasonNotes must be at least 10 characters
9. Weekend days with workedFlag=false are forced to 0 hours
10. Weekend days with workedFlag=true must have hours > 0

### Data Normalisation on Save
The server normalises every daily entry before storing:
- Converts string numbers to actual numbers
- Forces weekend non-worked days to 0 hours with empty jobs
- Recalculates totalKilometers from all daily job entries
- Strips undefined/null fields

---

## 6. Auto Weekend Recognition

### How It Works
1. When the wizard reaches Saturday (step 6) or Sunday (step 7), the day defaults to:
   - `workedFlag: false`
   - `hours: 0`
   - `dayType: "saturday"` or `"sunday"`
   - No job entries

2. A "Worked this day?" toggle switch is displayed prominently.

3. **When toggle is OFF** (default):
   - A "Weekend" badge is shown
   - A rest message is displayed ("Day off - no entry required")
   - An optional notes field is available
   - Hours are locked to 0
   - No job fields shown

4. **When toggle is ON**:
   - Full entry form appears (start, finish, lunch, hours, jobs, leave)
   - All normal validation rules apply
   - Hours must be > 0

### Backend Enforcement
```
If dayType is "saturday" or "sunday":
  If workedFlag is false:
    -> Force hours to 0
    -> Force empty jobs array
  If workedFlag is true:
    -> Require hours > 0
    -> Normal job/location validation applies
```

### In Exports
- Non-worked weekend days show as 0 hours in CSV/PDF exports
- Worked weekend days show actual hours with all standard columns

---

## 7. Approval Workflow - Complete Status Lifecycle

### Status Transition Diagram
```
                                  +---------+
                              +-->| LOCKED  |
                              |   +---------+
                              |
+-------+    +-----------+    +-->+-----------+    +------------------+
| DRAFT |--->| SUBMITTED |------->| FOREMAN   |--->| APPROVED         |
+-------+    +-----------+    |   | APPROVED  |    +------------------+
                  |           |   +-----------+         |
                  |           |                         |
                  |           +-->+-----------+    +------------------+
                  |               | REJECTED  |    | PENDING EDIT     |
                  |               +-----------+    | APPROVAL         |
                  |                                +------------------+
                  |                                     |
                  +<------------------------------------+
                          (employee accepts edit)
```

### Transition Rules

| From Status | Action | To Status | Who Can Do It | Requirements |
|---|---|---|---|---|
| (new) | Save Draft | draft | Employee | Name + week ending |
| draft | Submit | submitted | Employee | All validation passes, signature, declaration |
| submitted | Foreman Approve | foreman_approved | Assigned Foreman | Must be assigned foreman for this employee |
| submitted | Foreman Reject | rejected | Assigned Foreman | Reason required |
| submitted | Admin Approve | approved | Admin/Principal | Only if employee has no foreman assigned |
| foreman_approved | Admin Approve | approved | Admin/Principal | Normal flow with foreman |
| submitted | Admin Reject | rejected | Admin/Principal | Reason required |
| submitted/approved | Admin Edit | pending_edit_approval | Admin/Principal | Changes + reason required |
| pending_edit_approval | Employee Accepts | submitted | Employee (owner) | Clears approvedBy/approvedAt for re-approval |
| pending_edit_approval | Employee Rejects | approved | Employee (owner) | Reverts to previous approved state |
| approved | Lock | locked | Admin/Principal | Prevents further changes |
| locked | Unlock | approved | Admin/Principal | Restores editable state |
| any | Force Approve | approved | Principal only | Reason required, bypasses all checks |
| locked | Force Unlock | approved (unlocked) | Principal only | Reason required |
| any | Override Values | (same) | Principal only | Direct field changes |

### Duplicate Submission Prevention
```
On submit:
  1. Check if submitted/approved timesheet exists for same userId + weekEnding
     -> If yes: return 409 "Duplicate submission"
  2. Check in-memory lock set for key "{userId}:{weekEnding}"
     -> If locked: return 409 "Submission already in progress"
  3. Add lock to set, auto-remove after 10 seconds
  4. Proceed with submission
```

### Admin Edit Re-approval Chain
```
Admin submits edit with reason
  -> Status becomes "pending_edit_approval"
  -> Original data snapshot saved to originalData field
  -> Edit details saved to pendingEditData field
  -> Employee is notified

Employee responds:
  If ACCEPTS:
    -> Pending edit data applied to timesheet fields
    -> Status reset to "submitted" (NOT "approved")
    -> approvedBy and approvedAt are cleared
    -> Foreman must re-approve (if assigned)
    -> Admin must re-approve
    -> Edit recorded in editHistory array

  If REJECTS:
    -> Timesheet reverts to previous state
    -> Pending edit data cleared
    -> Status returns to what it was before
```

### IDOR Protection on Timesheet Access
```
GET /api/timesheets/:id
  1. Get requesting user's role and ID
  2. If Employee:
     -> Only return if timesheet.userId === requesting user's ID
  3. If Foreman:
     -> Return if timesheet.userId is in foreman's assigned employees
  4. If Admin/Principal:
     -> Return any timesheet
  5. Otherwise: return 403 Forbidden
```

---

## 8. Overtime Rules Engine - Detailed Calculation

### Policy Configuration Fields
| Field | Type | Default | Description |
|---|---|---|---|
| policyName | String | Required | Human-readable name |
| ordinaryDailyHours | Decimal | 8.00 | Hours before overtime kicks in |
| otBand1Hours | Decimal | 2.00 | Maximum hours at Band 1 rate |
| otBand1Multiplier | Decimal | 1.50 | Multiplier for Band 1 (e.g., time-and-a-half) |
| otBand2Multiplier | Decimal | 2.00 | Multiplier for Band 2 (e.g., double-time) |
| minShiftHours | Decimal | null | Minimum payable hours per shift |
| roundingIncrement | Decimal | 0.25 | Round payable hours to this increment |
| appliesBy | String | "daily" | "daily" or "weekly" calculation mode |
| effectiveFrom | Date | Required | When this policy takes effect |
| isActive | Boolean | true | Whether policy is currently active |

### Calculation Steps (Daily)
```
Input: hoursWorked (number), baseRate ($/hr), policy (config)

Step 1: Record hours
  recordedHours = hoursWorked

Step 2: Apply minimum shift
  If minShiftHours is set AND hoursWorked > 0 AND hoursWorked < minShiftHours:
    payableHours = minShiftHours
  Else:
    payableHours = hoursWorked

Step 3: Apply rounding
  payableHours = ceil(payableHours / roundingIncrement) * roundingIncrement

Step 4: Classify hours
  ordinaryHours = min(payableHours, ordinaryDailyHours)
  otHoursBand1 = min(max(payableHours - ordinaryDailyHours, 0), otBand1Hours)
  otHoursBand2 = max(payableHours - (ordinaryDailyHours + otBand1Hours), 0)

Step 5: Calculate pay
  ordinaryPay = ordinaryHours * baseRate
  otPayBand1 = otHoursBand1 * baseRate * otBand1Multiplier
  otPayBand2 = otHoursBand2 * baseRate * otBand2Multiplier
  totalPay = ordinaryPay + otPayBand1 + otPayBand2

All values rounded to 2 decimal places.
```

### Worked Examples (Default Policy: 8h ordinary, 2h Band1 @ 1.5x, rest @ 2.0x, $50/hr)

| Scenario | Hours | Ordinary | OT1 | OT2 | Ordinary Pay | OT1 Pay | OT2 Pay | Total Pay |
|---|---|---|---|---|---|---|---|---|
| G1: Standard day | 8h | 8h | 0h | 0h | $400 | $0 | $0 | $400 |
| G2: 1hr overtime | 9h | 8h | 1h | 0h | $400 | $75 | $0 | $475 |
| G3: Max Band1 | 10h | 8h | 2h | 0h | $400 | $150 | $0 | $550 |
| G4: Into Band2 | 12h | 8h | 2h | 2h | $400 | $150 | $200 | $750 |
| Short shift (min 4h) | 2h | 4h | 0h | 0h | $200 | $0 | $0 | $200 |

### Weekly Aggregation
```
For each day (Mon-Sun):
  Calculate daily breakdown
Sum all daily breakdowns:
  weekly.ordinaryHours = sum of daily ordinary hours
  weekly.otHoursBand1 = sum of daily OT Band 1 hours
  weekly.otHoursBand2 = sum of daily OT Band 2 hours
  (Same for pay fields)
```

### Policy Snapshot at Submission
When a timesheet is submitted:
1. The employee's active pay profile is looked up
2. The linked overtime policy is loaded
3. Daily hours are run through the calculation engine
4. The full policy configuration is saved as `overtimePolicySnapshot` on the timesheet
5. The calculated breakdown is saved as `payBreakdown` on the timesheet
6. This ensures historical accuracy even if the policy changes later

---

## 9. Employee Pay Profiles

### How They Work
- Each employee can have multiple pay profiles over time (only one active at a time).
- A pay profile links an employee to an overtime policy and sets their base hourly rate.
- Profiles have effective date ranges for historical tracking.

### Pay Profile Schema
| Field | Type | Description |
|---|---|---|
| id | UUID | Auto-generated |
| userId | String | Employee this profile belongs to |
| overtimePolicyId | String | Which overtime policy to use |
| baseHourlyRate | Decimal | Base rate in $/hr (e.g., "55.00") |
| awardTag | String | Award classification tag |
| agreementTag | String | Enterprise agreement tag |
| effectiveFrom | Date | When this profile starts |
| effectiveTo | Date | When this profile ends (null = current) |
| isActive | Boolean | Whether this is the active profile |
| createdBy | String | Who created this profile |

### Bulk Assignment
Admins can assign the same overtime policy and rate to multiple employees at once via:
```
POST /api/admin/pay-profiles/bulk-assign
Body: { userIds: [...], overtimePolicyId, baseHourlyRate, effectiveFrom }
```
This deactivates existing profiles for those users and creates new ones.

---

## 10. Export System

### Individual Timesheet CSV Export
**Endpoint**: `GET /api/timesheets/:id/export/csv`

**Output includes**:
- Header: Employee name, week ending, status, submission date
- Daily rows: Day, start, finish, break, hours, leave type, jobs, km
- OT Breakdown section: Ordinary hours/pay, OT1 hours/pay, OT2 hours/pay, total pay
- Policy: Name, ordinary hours threshold, OT1 multiplier, OT2 multiplier
- Approval: Approved by, approved at timestamp

### Individual Timesheet PDF Export
**Endpoint**: `GET /api/timesheets/:id/export/pdf`

**Output includes**:
- Formatted PDF with company header
- Daily summary table
- Signatures section
- Approval stamps

### Bulk CSV Export (Payroll)
**Endpoint**: `POST /api/admin/timesheets/export/csv`

**Input**: `{ timesheetIds: [...], statusFilter?: string }`

**Default behaviour**: Only exports timesheets with "approved" status unless `statusFilter` is explicitly provided.

**Output columns**: Employee name, employee ID, week ending, status, total hours, ordinary hours, OT1 hours, OT1 pay, OT2 hours, OT2 pay, total pay, policy name, approved by, approved at, total km, leave days breakdown.

### Bulk PDF Export
**Endpoint**: `POST /api/admin/timesheets/export/pdf`

Same status filtering as CSV. Generates a multi-page PDF with one timesheet per page.

### Audit Log Export
**Endpoint**: `GET /api/admin/audit-logs/export`

**Query parameters**: `from`, `to`, `userId`, `action`

**Output**: CSV with columns: Date, Actor, Target User, Action, Details, IP Address

---

## 11. Xero Integration

### Setup Flow
```
1. Admin maps timesheet categories to Xero earnings rates
   POST /api/admin/xero/pay-items
   Body: { timesheetCategory: "ordinary_hours", xeroEarningsRateId: "...", xeroEarningsRateName: "Ordinary Time" }

2. Admin links employees to Xero IDs
   POST /api/admin/users/:id/xero-link
   Body: { xeroEmployeeId: "XER-001" }

3. Admin checks payroll readiness
   GET /api/admin/xero/payroll-readiness
   Response: { ready: true/false, issues: [...] }

4. Admin runs payroll export
   POST /api/admin/xero/export
   Body: { payPeriodStart, payPeriodEnd, timesheetIds }
   Response: CSV file + log entry in xero_export_logs
```

### Supported Category Mappings (15 categories)
| Category Key | Description |
|---|---|
| ordinary_hours | Standard working hours |
| overtime_1_5x | Overtime at 1.5x multiplier |
| overtime_2x | Overtime at 2.0x multiplier |
| saturday | Saturday hours |
| sunday | Sunday hours |
| public_holiday | Public holiday hours |
| annual_leave | Annual/vacation leave |
| sick_leave | Sick/medical leave |
| personal_leave | Personal/carer leave |
| rdo | Rostered day off |
| workers_comp | Workers compensation |
| injury_leave | Injury leave |
| travel_allowance | Travel allowance |
| site_allowance | Site allowance |
| tool_allowance | Tool allowance |

---

## 12. Compliance Rules Engine

### Rule Types
| Type | What It Monitors | Example |
|---|---|---|
| break_time | Minimum break duration | "Must take 30min break" |
| overtime_daily | Maximum daily hours | "Flag if daily hours > 12" |
| overtime_weekly | Maximum weekly hours | "Flag if weekly total > 50" |
| shift_length | Maximum shift length | "Warn if shift > 14 hours" |
| long_shift_no_break | Shifts without breaks | "Block if >5 hours with 0 break" |

### Action Levels
| Level | Behaviour |
|---|---|
| flag | Records the violation, visible in admin dashboard |
| warn | Records violation + shows warning to employee |
| block | Records violation + prevents submission |

### Violation Lifecycle
```
1. Employee submits timesheet
2. Server checks all active compliance rules against daily entries
3. For each violation detected:
   -> Create compliance_violations record
   -> Record: timesheet ID, rule ID, day of week, actual value vs threshold
   -> Set status to "open"
4. Admin reviews violations in dashboard
5. Admin can acknowledge (changes status to "acknowledged") or waive
```

### Violation Record Schema
| Field | Type | Description |
|---|---|---|
| id | UUID | Auto-generated |
| timesheetId | String | Which timesheet triggered this |
| ruleId | String | Which compliance rule was violated |
| dayOfWeek | String | Which day (e.g., "monday") |
| violationDetails | JSONB | `{ actualValue, threshold, message }` |
| acknowledgedBy | String | Admin who acknowledged it |
| acknowledgedAt | Timestamp | When it was acknowledged |
| status | String | "open", "acknowledged", or "waived" |

---

## 13. Admin Flags

### Automatic Flag Types
| Flag Type | Trigger | Severity |
|---|---|---|
| missing_foreman_config | Employee submitted but has no foreman assigned | Config issue |
| apprentice_supervisor_missing | Apprentice day entry has no head supervisor | Compliance |
| apprentice_hours_mismatch | Apprentice hours don't match supervisor records | Data quality |
| apprentice_supervisor_not_found | Referenced supervisor doesn't exist in system | Config issue |

### Flag Lifecycle
```
Trigger detected during timesheet processing
  -> admin_flags record created (status: "open")
  -> Visible in admin dashboard flags section
  -> Admin investigates and fixes root cause
  -> Admin resolves flag (status: "resolved", resolvedBy, resolvedAt)
```

---

## 14. Reminder System - Complete Flow

### Scheduler Architecture
```
Server starts
  -> ReminderScheduler initialises
  -> Loads settings from reminder_settings table
  -> Creates node-cron job with configured schedule
  -> Cron job runs at configured day/time each week

Each cron run:
  1. Calculate target week ending date
  2. Get all active users with email addresses
  3. For each user, check:
     a. No timesheet exists for this week -> type: "missing"
     b. Timesheet exists as draft (not submitted) -> type: "overdue"
     c. Timesheet was rejected -> type: "rejected"
  4. Check how many reminders already sent (from reminder_logs)
  5. If under max reminders: send email, log it
  6. If at/over escalation threshold: send escalation to all admins
```

### Reminder Settings
| Setting | Default | Description |
|---|---|---|
| isEnabled | true | Master on/off switch |
| reminderDay | 5 (Friday) | Day of week to send reminders |
| reminderTime | "09:00" | Time of day to send |
| timezone | "Australia/Sydney" | Timezone for scheduling |
| maxReminders | 3 | Maximum reminders per user per week |
| reminderIntervalHours | 24 | Hours between consecutive reminders |
| escalateToAdminAfter | 3 | Number of reminders before escalation |

### Reminder Schedules (Multi-Schedule Support)
Multiple independent schedules can be configured:
| Field | Description |
|---|---|
| name | Schedule name (e.g., "Friday PM Reminder") |
| isEnabled | Active/inactive toggle |
| days | Array of day numbers [0-6] (e.g., [1, 5] for Mon+Fri) |
| time | 24-hour time string |
| timezone | IANA timezone |
| targetGroup | "all" or "specific" |
| targetUserIds | Array of user IDs (if targetGroup="specific") |
| isEscalation | Whether this schedule is for escalation emails |
| templateType | "standard", "strict", or "payroll" |

### Escalation Flow
```
User receives reminder #1 -> reminder_logs entry (status: sent)
User receives reminder #2 -> reminder_logs entry (status: sent)
User receives reminder #3 -> reminder_logs entry (status: sent)
                           -> escalateToAdmin triggered
                           -> Email sent to ALL admin users
                           -> Audit log created
```

### Email Service Configuration
| Provider | Config Required |
|---|---|
| none | No config - emails are logged to console but not sent |
| smtp | SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS |
| sendgrid | SENDGRID_API_KEY |
| resend | RESEND_API_KEY |

---

## 15. Job Management

### Job Register Fields
| Field | Type | Required | Description |
|---|---|---|---|
| jobNo | String | Yes | Unique job number (e.g., "PPD-2025-001") |
| address | Text | Yes | Full street address |
| normalizedAddress | Text | Yes (auto) | Cleaned address for matching |
| clientName | String | No | Client/customer name |
| siteContact | String | No | On-site contact person |
| sitePhone | String | No | Contact phone number |
| supervisor | String | No | Assigned supervisor |
| notes | Text | No | Additional notes |
| isActive | Boolean | Yes | Whether job is current |

### Job Lookup in Timesheet Entry
When entering a job on a daily entry:
1. Employee types in the job number field
2. Frontend sends `GET /api/jobs/search?q={query}`
3. Server returns matching jobs (by job number or client name)
4. Employee selects from results
5. Job location auto-populates from job register

### Distance Calculation
```
Employee enters two job locations (or home + job)
  -> Frontend sends POST /api/calculate-distance
     Body: { origin: "123 Main St", destination: "456 Oak Ave" }
  
Server:
  1. Check distance_cache for this origin+destination pair
  2. If cached: return cached result immediately
  3. If not cached:
     a. Call Google Maps Distance Matrix API
     b. Parse response for distance (km) and duration (minutes)
     c. Store result in distance_cache table
     d. Return result
  
Response: { kilometers: 15.3, distance: "15.3 km", duration: "22 mins", cached: true/false }
```

---

## 16. Declaration Management

### How It Works
- Declarations are legal text that employees must agree to when submitting timesheets.
- They are versioned with sequential version numbers.
- Only one declaration can be active at any time.
- When a new declaration is activated, the previous one is deactivated.
- The active declaration text is shown on the Review & Submit step of the timesheet wizard.
- Employee must check the declaration checkbox to submit.

### Declaration Schema
| Field | Type | Description |
|---|---|---|
| id | UUID | Auto-generated |
| version | Integer | Sequential version number |
| declarationText | Text | The legal text content |
| isActive | Boolean | Whether this version is currently used |
| createdBy | String | Who created this version |
| effectiveFrom | Timestamp | When this version became effective |
| effectiveTo | Timestamp | When this version was superseded |

---

## 17. User Profile Dashboard (Admin View)

### Three Independent API Endpoints

**1. Summary Endpoint** - `GET /api/admin/users/:id/summary?range=FY|12M|YTD`
```
Returns:
  user: { id, name, email, role, employmentType, isApprentice, isActive, foremanUserId, startDate }
  totals: { totalHours, ordinaryHours, ot1Hours, ot2Hours, totalKm, submissions, rejections, editAcks, openFlags }
  leave: { annualDays, sickDays, rdoDays, personalDays, unpaidDays, publicHolidayDays }
  payProfile: { baseRate, policyName } or null
```

**2. Timeline Endpoint** - `GET /api/admin/users/:id/timeline?filter=all|leave|overtime|admin|compliance|reminder|submission|approval`
```
Dynamically generates events from:
  - Audit logs (submissions, approvals, rejections, edits, reminders)
  - Timesheet daily entries (leave days, overtime days)
  - Admin flags (open/resolved compliance issues)

Each event has:
  id, eventType, eventDate, summaryText, severity (INFO/WARN/HIGH), category, relatedEntityType, relatedEntityId
```

**3. Charts Endpoint** - `GET /api/admin/users/:id/charts?range=FY|12M|YTD`
```
Returns:
  leaveChart: [ { month: "2026-01", annual: 2, sick: 1, rdo: 0, ... } ]
  otChart: [ { weekEnding: "2026-01-12", ordinary: 40, ot1: 3, ot2: 1 } ]
  workPatterns: { averageWeeklyHours, weeksWithOT, totalWeeks, averageKmPerWeek }
```

### Range Options
| Value | Description | From Date Calculation |
|---|---|---|
| FY | Australian Financial Year | July 1 of current FY |
| 12M | Last 12 months | Today minus 365 days |
| YTD | Calendar year to date | January 1 of current year |

### Timeline Event Categories
| Category | Icon | Example Events |
|---|---|---|
| submission | FileText (cyan) | "Timesheet Submitted" |
| approval | CheckCircle (green) | "Timesheet Approved", "Edit Acknowledged" |
| admin | Edit (blue) | "Admin Edit - reason", "Timesheet Locked" |
| leave | Calendar (green) | "Sick Leave - 8h", "Annual Leave - 7.6h" |
| overtime | TrendingUp (orange) | "OT Worked - 2.5h" |
| compliance | AlertTriangle (red) | Flags and violations |
| reminder | Bell (purple) | "Reminder Sent" |

### Severity Levels
| Level | Visual | Meaning |
|---|---|---|
| INFO | No badge | Normal activity |
| WARN | Yellow "Warning" badge | Requires attention (rejections, edits) |
| HIGH | Red "High" badge | Urgent (open compliance flags) |

---

## 18. Foreman Inbox

### What Foremen See
- Only timesheets from employees assigned to them (via `foremanUserId` field on user).
- Pending timesheets in "submitted" status.
- Processed timesheets (previously approved/rejected by this foreman).

### Actions Available
| Action | Requirements | Result |
|---|---|---|
| Approve | Timesheet in "submitted" status | Status -> "foreman_approved", forwarded to admin |
| Reject | Reason required | Status -> "rejected", employee notified |

### Team Statistics Displayed
- Number of assigned employees
- Number of pending timesheets
- Number processed this period

---

## 19. Employee History Page

### Organisation
- Timesheets grouped by year, then by month
- Most recent first
- Each entry shows: week ending date, status badge, total hours, submission date

### Available Actions Per Timesheet
| Status | Actions |
|---|---|
| Draft | Continue editing, delete |
| Submitted | View details, export PDF/CSV |
| Foreman Approved | View details, export |
| Approved | View details, export PDF/CSV |
| Rejected | View details, re-submit, export |
| Pending Edit Approval | View edit details, accept/reject edit |
| Locked | View details, export |

---

## 20. File Attachments

### Upload Flow
```
1. Employee clicks "Add Attachment" in timesheet wizard
2. Frontend requests presigned upload URL from object storage
3. File uploaded directly to object storage using presigned URL
4. On success, attachment metadata saved to timesheet:
   { name: "receipt.jpg", path: "/uploads/abc123.jpg", type: "image/jpeg", uploadedAt: "2026-02-14T..." }
5. Attachments array stored in JSONB column on timesheets table
```

### Supported File Types
Any file type can be uploaded. Common use cases:
- Doctor's certificates (PDF, images)
- Receipts (images, PDFs)
- Site photos (JPEG, PNG)

---

## 21. Audit Trail

### What Gets Logged (25+ action types)

| Action | When It Fires | Data Recorded |
|---|---|---|
| timesheet_created | Draft saved for first time | Timesheet ID |
| timesheet_draft_saved | Draft updated | Timesheet ID |
| timesheet_submitted | Employee submits | Timesheet ID, declaration status |
| timesheet_approved | Admin approves | Timesheet ID, approver ID |
| timesheet_rejected | Admin/foreman rejects | Timesheet ID, reason |
| timesheet_edited | Admin edits | Timesheet ID, changes, reason |
| timesheet_edit_requested | Admin requests edit | Changes, reason |
| timesheet_edit_approved | Employee accepts edit | Timesheet ID |
| timesheet_edit_rejected | Employee rejects edit | Timesheet ID |
| timesheet_locked | Timesheet locked | Timesheet ID, locker ID |
| timesheet_unlocked | Timesheet unlocked | Timesheet ID |
| timesheet_foreman_approved | Foreman approves | Timesheet ID, foreman ID |
| timesheet_foreman_rejected | Foreman rejects | Timesheet ID, reason |
| user_created | New user provisioned | User details |
| user_updated | User details changed | Changed fields |
| user_disabled | Account disabled | Target user ID |
| user_enabled | Account re-enabled | Target user ID |
| user_role_changed | Role promoted/demoted | Old role, new role |
| permission_granted | Permission added | Permission key |
| permission_revoked | Permission removed | Permission key |
| timesheet_exported | Export generated | Export type, format |
| xero_employee_linked | Xero ID linked | Xero employee ID |
| xero_payroll_exported | Payroll export run | Export details |
| principal_force_approve | Force approval | Reason |
| principal_force_unlock | Force unlock | Reason |
| overtime_policy_created | New OT policy | Policy details |
| overtime_policy_assigned | Policy assigned to employee | User ID, policy ID |
| reminder_sent | Reminder email sent | User, week, type |
| bulk_approve | Multiple approved at once | Timesheet IDs |
| seed_test_data | Test data created | Users, policy, profiles |

### Audit Record Schema
| Field | Type | Description |
|---|---|---|
| id | UUID | Auto-generated |
| userId | String | Who performed the action |
| targetUserId | String | Who was affected (if applicable) |
| timesheetId | String | Related timesheet (if applicable) |
| action | String | Action type from the list above |
| details | JSONB | Additional action-specific data |
| previousValue | JSONB | State before change (for edits) |
| newValue | JSONB | State after change (for edits) |
| ipAddress | String | Client IP address |
| userAgent | Text | Browser/client identifier |
| createdAt | Timestamp | When the action occurred |

---

## 22. Security Features Summary

### Defence Layer Stack
```
Layer 1: Helmet security headers (XSS protection, content type sniffing, etc.)
Layer 2: Rate limiting on all API endpoints
Layer 3: CSRF token validation on state-changing requests
Layer 4: Session authentication (Passport.js + PostgreSQL sessions)
Layer 5: Role-based middleware (isAdminOrPrincipal, isPrincipalAdmin)
Layer 6: Permission-based middleware (hasPermission)
Layer 7: Ownership checks (IDOR protection per endpoint)
Layer 8: Input validation (Zod schemas on all request bodies)
Layer 9: Idempotency guards (submission lock set)
Layer 10: Comprehensive audit logging (all actions tracked)
```

---

## 23. Weekly Completion Reason

### When It's Required
The weekReason field is required when any day in the week has a non-standard leave type (anything other than "none").

### Available Reasons
| Value | Label |
|---|---|
| sick_leave | Sick Leave |
| annual_leave | Annual Leave |
| rdo | RDO |
| public_holiday | Public Holiday |
| compassionate_leave | Compassionate Leave |
| unpaid_leave | Unpaid Leave |
| tafe_training | TAFE Training |
| workers_comp | Workers Compensation |
| other | Other (requires notes) |

### Validation
- If weekReason is "other", weekReasonNotes must be provided with at least 10 characters.
- Admin edits that introduce leave days also enforce this requirement.

---

## 24. Seed Test Data (Development)

### Endpoint: `POST /api/admin/seed-test-data`
Creates a complete test environment:

**Users Created**:
| ID | Name | Role | Details |
|---|---|---|---|
| PA_1 | Peter Admin | Principal Admin | Full access |
| AD_1 | Alice Davis | Administrator | Office manager |
| FM_A | Frank Miller | Employee | Acts as foreman |
| TR_1 | Tom Reynolds | Employee | Tradesperson, foreman=FM_A, $55/hr |
| AP_1 | Alex Parker | Employee | Apprentice, foreman=FM_A, $28/hr |

**Policy Created**: "Default Test Policy"
- 8 ordinary hours, 2 OT Band 1 hours at 1.5x, rest at 2.0x
- 0.25 rounding increment, daily application

**Pay Profiles Created**:
- TR_1: $55.00/hr linked to Default Test Policy
- AP_1: $28.00/hr linked to Default Test Policy

---

*Document generated from live codebase analysis - February 2026*

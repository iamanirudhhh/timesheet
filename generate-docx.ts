import {
  Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell,
  WidthType, AlignmentType, BorderStyle, ShadingType, PageBreak, Tab,
  convertInchesToTwip, Header, Footer, PageNumber, NumberFormat
} from 'docx';
import * as fs from 'fs';

const BLUE = "1a5276";
const DARK = "2c3e50";
const LIGHT_BLUE = "d6eaf8";
const LIGHT_GREY = "f2f3f4";
const WHITE = "ffffff";

function heading(text: string, level: typeof HeadingLevel[keyof typeof HeadingLevel] = HeadingLevel.HEADING_1) {
  return new Paragraph({ heading: level, spacing: { before: 300, after: 150 }, children: [new TextRun({ text, bold: true, color: BLUE })] });
}

function h2(text: string) { return heading(text, HeadingLevel.HEADING_2); }
function h3(text: string) { return heading(text, HeadingLevel.HEADING_3); }

function para(text: string, opts?: { bold?: boolean; italic?: boolean; spacing?: number }) {
  return new Paragraph({
    spacing: { after: opts?.spacing ?? 100 },
    children: [new TextRun({ text, bold: opts?.bold, italics: opts?.italic, size: 22, font: "Calibri" })]
  });
}

function bullet(text: string, level = 0) {
  return new Paragraph({
    bullet: { level },
    spacing: { after: 60 },
    children: [new TextRun({ text, size: 22, font: "Calibri" })]
  });
}

function boldBullet(label: string, description: string, level = 0) {
  return new Paragraph({
    bullet: { level },
    spacing: { after: 60 },
    children: [
      new TextRun({ text: label + " ", bold: true, size: 22, font: "Calibri" }),
      new TextRun({ text: "– " + description, size: 22, font: "Calibri" }),
    ]
  });
}

function codeBlock(lines: string[]) {
  return lines.map(line => new Paragraph({
    spacing: { after: 20 },
    indent: { left: convertInchesToTwip(0.3) },
    children: [new TextRun({ text: line, font: "Consolas", size: 18, color: "333333" })]
  }));
}

function makeTable(headers: string[], rows: string[][]) {
  const headerRow = new TableRow({
    tableHeader: true,
    children: headers.map(h => new TableCell({
      shading: { type: ShadingType.SOLID, color: BLUE, fill: BLUE },
      children: [new Paragraph({ alignment: AlignmentType.LEFT, children: [new TextRun({ text: h, bold: true, color: WHITE, size: 20, font: "Calibri" })] })],
      width: { size: Math.floor(100 / headers.length), type: WidthType.PERCENTAGE },
    }))
  });
  const dataRows = rows.map((row, ri) => new TableRow({
    children: row.map(cell => new TableCell({
      shading: ri % 2 === 1 ? { type: ShadingType.SOLID, color: LIGHT_GREY, fill: LIGHT_GREY } : undefined,
      children: [new Paragraph({ children: [new TextRun({ text: cell, size: 20, font: "Calibri" })] })],
    }))
  }));
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [headerRow, ...dataRows],
  });
}

function pageBreak() {
  return new Paragraph({ children: [new PageBreak()] });
}

const doc = new Document({
  styles: {
    default: {
      document: { run: { font: "Calibri", size: 22 } },
      heading1: { run: { font: "Calibri", size: 32, bold: true, color: BLUE } },
      heading2: { run: { font: "Calibri", size: 28, bold: true, color: DARK } },
      heading3: { run: { font: "Calibri", size: 24, bold: true, color: DARK } },
    }
  },
  sections: [{
    headers: {
      default: new Header({
        children: [new Paragraph({
          alignment: AlignmentType.RIGHT,
          children: [new TextRun({ text: "Prestige Plumbing & Drains – Feature Documentation", italics: true, size: 18, color: "999999" })]
        })]
      })
    },
    footers: {
      default: new Footer({
        children: [new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new TextRun({ text: "Page ", size: 18, color: "999999" }),
            new TextRun({ children: [PageNumber.CURRENT], size: 18, color: "999999" }),
          ]
        })]
      })
    },
    children: [
      // TITLE PAGE
      new Paragraph({ spacing: { before: 3000 } }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: "Prestige Plumbing & Drains", bold: true, size: 52, color: BLUE, font: "Calibri" })]
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 200 },
        children: [new TextRun({ text: "Timesheet Management System", size: 40, color: DARK, font: "Calibri" })]
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 400 },
        children: [new TextRun({ text: "Complete Feature Breakdown", bold: true, size: 32, color: BLUE, font: "Calibri" })]
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 600 },
        children: [new TextRun({ text: "February 2026", size: 24, color: "666666", font: "Calibri" })]
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 200 },
        children: [new TextRun({ text: "Document Version 1.0 – Generated from Live Codebase", italics: true, size: 20, color: "999999", font: "Calibri" })]
      }),

      pageBreak(),

      // TABLE OF CONTENTS PLACEHOLDER
      heading("Table of Contents"),
      para("1.  Authentication & Session Management"),
      para("2.  User Roles & Hierarchy"),
      para("3.  Granular Permissions System"),
      para("4.  Role Templates"),
      para("5.  Timesheet Wizard – Step by Step"),
      para("6.  Auto Weekend Recognition"),
      para("7.  Approval Workflow – Complete Status Lifecycle"),
      para("8.  Overtime Rules Engine – Detailed Calculation"),
      para("9.  Employee Pay Profiles"),
      para("10. Export System"),
      para("11. Xero Integration"),
      para("12. Compliance Rules Engine"),
      para("13. Admin Flags"),
      para("14. Reminder System – Complete Flow"),
      para("15. Job Management"),
      para("16. Declaration Management"),
      para("17. User Profile Dashboard (Admin View)"),
      para("18. Foreman Inbox"),
      para("19. Employee History Page"),
      para("20. File Attachments"),
      para("21. Audit Trail"),
      para("22. Security Features Summary"),
      para("23. Weekly Completion Reason"),
      para("24. Seed Test Data (Development)"),
      para("25. Data Model Summary"),

      pageBreak(),

      // ======================== SECTION 1 ========================
      heading("1. Authentication & Session Management"),
      h3("How It Works"),
      bullet("Users sign in via Replit Auth (OpenID Connect protocol)."),
      bullet("On first login, the system automatically creates a user record using data from the identity provider (name, email, profile image)."),
      bullet("Sessions are stored in PostgreSQL using the sessions table, ensuring persistence across server restarts."),
      bullet("In development mode, the system auto-logs in as a Principal Admin for testing."),

      h3("Data Flow"),
      ...codeBlock([
        "User clicks 'Log In'",
        "  → Redirected to Replit Auth (OIDC provider)",
        "  → Provider returns identity token (sub, email, name, picture)",
        "  → Server calls storage.upsertUser() to create/update user record",
        "  → Session created in sessions table (sid, sess JSON, expiry)",
        "  → User redirected to timesheet page",
      ]),

      h3("Session Table"),
      makeTable(["Field", "Description"], [
        ["sid", "Unique session identifier (primary key)"],
        ["sess", "Full session data as JSONB (user claims, cookies)"],
        ["expire", "Session expiry timestamp (indexed for cleanup)"],
      ]),

      pageBreak(),

      // ======================== SECTION 2 ========================
      heading("2. User Roles & Hierarchy"),
      h3("Role Definitions"),
      makeTable(["Role", "Value", "Access Level", "Description"], [
        ["Employee", "0", "Basic", "Submit timesheets, view own history, respond to edits"],
        ["Administrator", "1", "Management", "Approve/reject timesheets, manage users, run exports, configure settings"],
        ["Principal Admin", "2", "Full Control", "All admin powers plus: change roles, force approve/unlock, override values, manage compliance, configure declarations"],
      ]),

      h3("Role-Based Page Access"),
      makeTable(["Page / Action", "Employee", "Admin", "Principal"], [
        ["Submit timesheet", "Yes", "Yes", "Yes"],
        ["View own history", "Yes", "Yes", "Yes"],
        ["Foreman inbox", "If assigned", "Yes", "Yes"],
        ["Admin dashboard", "No", "Yes", "Yes"],
        ["Principal dashboard", "No", "No", "Yes"],
        ["Change user roles", "No", "No", "Yes"],
        ["Force approve/unlock", "No", "No", "Yes"],
      ]),

      h3("Middleware Chain"),
      bullet("isAuthenticated – Checks valid session exists"),
      bullet("isAdminOrPrincipal – Requires role >= 1"),
      bullet("isPrincipalAdmin – Requires role = 2"),
      bullet("hasPermission(key) – Checks specific permission grant in permissions table"),

      pageBreak(),

      // ======================== SECTION 3 ========================
      heading("3. Granular Permissions System"),
      h3("How Permissions Work"),
      bullet("Each permission is a row in the permissions table linking a user ID to a permission key."),
      bullet("Permissions have a 'granted' boolean (allows revoking without deleting the record)."),
      bullet("Principal Admins automatically pass all permission checks (hardcoded bypass)."),

      h3("All 30 Permission Keys"),
      makeTable(["Category", "Key", "What It Controls"], [
        ["Account & Access", "create_users", "Can create new user accounts"],
        ["", "disable_users", "Can enable/disable user accounts"],
        ["", "reset_passwords", "Can reset user credentials"],
        ["", "change_user_roles", "Can promote/demote users between roles"],
        ["", "set_employment_dates", "Can set start/end employment dates"],
        ["Timesheet", "submit_timesheets", "Can submit timesheets"],
        ["", "edit_own_timesheets", "Can edit own drafts"],
        ["", "edit_submitted_timesheets", "Can edit timesheets already submitted"],
        ["", "edit_approved_timesheets", "Can edit approved timesheets"],
        ["", "approve_timesheets", "Can approve timesheets"],
        ["", "reject_timesheets", "Can reject timesheets"],
        ["", "lock_timesheets", "Can lock timesheets after approval"],
        ["Legal / Approval", "bypass_user_approval", "Can bypass employee acknowledgement of edits"],
        ["", "view_audit_logs", "Can view the audit trail"],
        ["", "export_audit_logs", "Can export audit data to CSV"],
        ["Export", "export_timesheets", "Can export timesheets (PDF/CSV)"],
        ["", "email_timesheets", "Can email timesheet reports"],
        ["", "set_email_recipients", "Can configure email recipients"],
        ["Reporting", "view_leave_balances", "Can view leave balance reports"],
        ["", "view_overtime_totals", "Can view overtime summary reports"],
        ["", "view_attendance_summaries", "Can view attendance reports"],
        ["", "view_all_timesheets", "Can view timesheets from all users"],
        ["User Files", "view_user_files", "Can access user file records"],
        ["Overtime Policy", "overtime_policy_view", "Can view overtime policies"],
        ["", "overtime_policy_edit", "Can create/edit policies"],
        ["", "overtime_policy_assign", "Can assign policies to employees"],
        ["Payroll Export", "payroll_export_view", "Can view payroll export history"],
        ["", "payroll_export_run", "Can execute payroll exports"],
        ["User Profile", "view_user_profile", "Can view user profile dashboards"],
        ["", "view_user_activity_feed", "Can view user activity timelines"],
        ["", "view_user_pay_summary", "Can view user pay summaries"],
      ]),

      pageBreak(),

      // ======================== SECTION 4 ========================
      heading("4. Role Templates"),
      h3("How They Work"),
      bullet("Templates are predefined sets of permissions stored in the role_templates table."),
      bullet("An admin can create a template (e.g., 'Foreman' or 'Payroll Officer') with a specific list of permission keys."),
      bullet("Applying a template to a user grants all the permissions in that template at once."),
      bullet("Templates can be marked as default. One template can be applied to many users."),

      h3("API Endpoints"),
      makeTable(["Method", "Path", "Action"], [
        ["GET", "/api/admin/role-templates", "List all templates"],
        ["POST", "/api/admin/role-templates", "Create new template"],
        ["PATCH", "/api/admin/role-templates/:id", "Update template"],
        ["DELETE", "/api/admin/role-templates/:id", "Delete template"],
        ["POST", "/api/admin/role-templates/:id/apply/:userId", "Apply template to user"],
      ]),

      pageBreak(),

      // ======================== SECTION 5 ========================
      heading("5. Timesheet Wizard – Step by Step"),
      h3("Wizard Steps (9 total)"),
      makeTable(["Step", "Name", "What Happens"], [
        ["0", "Timesheet Info", "Enter employee name, select week ending date (must be a Sunday)"],
        ["1", "Monday", "Enter daily work details"],
        ["2", "Tuesday", "Enter daily work details"],
        ["3", "Wednesday", "Enter daily work details"],
        ["4", "Thursday", "Enter daily work details"],
        ["5", "Friday", "Enter daily work details"],
        ["6", "Saturday", "Weekend day – defaults to 'not worked', toggle to enable"],
        ["7", "Sunday", "Weekend day – defaults to 'not worked', toggle to enable"],
        ["8", "Review & Submit", "Review all entries, add signature, submit"],
      ]),

      h3("Navigation Rules"),
      bullet("Header step: Cannot proceed until employee name and week ending date are filled in."),
      bullet("Daily steps: Cannot proceed if hours are entered but no job location is provided."),
      bullet("Back button: Always available (except on step 0)."),
      bullet("Direct step navigation: Can jump to any completed step via the step indicator."),
      bullet("Progress bar: Shows percentage completion (current step / total steps)."),

      h3("Daily Entry Fields (per day)"),
      makeTable(["Field", "Type", "Required", "Description"], [
        ["start", "Time (HH:MM)", "No", "Shift start time"],
        ["finish", "Time (HH:MM)", "No", "Shift end time"],
        ["lunchBreak", "Number (mins)", "No", "Lunch break duration"],
        ["hours", "Number", "No", "Total worked hours (auto-calculated or manual)"],
        ["jobs", "Array", "If hours > 0", "At least 1 job with location required"],
        ["jobs[].jobNo", "String", "No", "Job number from register"],
        ["jobs[].location", "String", "If hours > 0", "Job site address"],
        ["jobs[].kilometers", "Number", "No", "Distance to this job"],
        ["totalKilometers", "Number", "Auto", "Sum of all job kilometres"],
        ["leaveType", "Enum", "No", "none, sick, annual, personal, rdo, other"],
        ["comments", "String", "No", "Notes for this day"],
        ["dayType", "Enum", "Auto", "weekday, saturday, sunday, public_holiday"],
        ["workedFlag", "Boolean", "Auto", "Whether the day was worked"],
      ]),

      h3("Hours Auto-Calculation Formula"),
      ...codeBlock([
        "Net Hours = ((finishHour × 60 + finishMin) - (startHour × 60 + startMin)) / 60 - (lunchBreak / 60)",
        "Result = max(0, round to 2 decimal places)",
      ]),

      h3("Validation Rules on Submission"),
      bullet("1. Employee name must not be empty"),
      bullet("2. Week ending date must be a valid Sunday"),
      bullet("3. Employee declaration checkbox must be checked"),
      bullet("4. Employee signature must be provided"),
      bullet("5. Signature date must be set"),
      bullet("6. Every day with hours > 0 must have at least one job with a location"),
      bullet("7. If any day has leave (not 'none'), weekReason is required"),
      bullet("8. If weekReason is 'other', weekReasonNotes must be at least 10 characters"),
      bullet("9. Weekend days with workedFlag=false are forced to 0 hours"),
      bullet("10. Weekend days with workedFlag=true must have hours > 0"),

      pageBreak(),

      // ======================== SECTION 6 ========================
      heading("6. Auto Weekend Recognition"),
      h3("How It Works"),
      bullet("When the wizard reaches Saturday (step 6) or Sunday (step 7), the day defaults to workedFlag: false, hours: 0, dayType: saturday/sunday."),
      bullet("A 'Worked this day?' toggle switch is displayed prominently."),

      h3("Toggle OFF (default)"),
      bullet("A 'Weekend' badge is shown"),
      bullet("A rest message is displayed ('Day off – no entry required')"),
      bullet("An optional notes field is available"),
      bullet("Hours are locked to 0"),
      bullet("No job fields shown"),

      h3("Toggle ON"),
      bullet("Full entry form appears (start, finish, lunch, hours, jobs, leave)"),
      bullet("All normal validation rules apply"),
      bullet("Hours must be > 0"),

      h3("Backend Enforcement"),
      ...codeBlock([
        "If dayType is 'saturday' or 'sunday':",
        "  If workedFlag is false:",
        "    → Force hours to 0",
        "    → Force empty jobs array",
        "  If workedFlag is true:",
        "    → Require hours > 0",
        "    → Normal job/location validation applies",
      ]),

      pageBreak(),

      // ======================== SECTION 7 ========================
      heading("7. Approval Workflow – Complete Status Lifecycle"),
      h3("Timesheet Statuses"),
      makeTable(["Status", "Description"], [
        ["draft", "Initial state, employee is still editing"],
        ["submitted", "Employee has submitted for approval"],
        ["foreman_approved", "Foreman has approved, awaiting admin approval"],
        ["approved", "Admin has approved"],
        ["rejected", "Timesheet was rejected (by foreman or admin)"],
        ["pending_edit_approval", "Admin has requested edits, awaiting employee response"],
        ["locked", "Approved and locked, no further changes allowed"],
      ]),

      h3("Status Transition Rules"),
      makeTable(["From", "Action", "To", "Who", "Requirements"], [
        ["(new)", "Save Draft", "draft", "Employee", "Name + week ending"],
        ["draft", "Submit", "submitted", "Employee", "All validation, signature, declaration"],
        ["submitted", "Foreman Approve", "foreman_approved", "Foreman", "Must be assigned foreman"],
        ["submitted", "Foreman Reject", "rejected", "Foreman", "Reason required"],
        ["submitted", "Admin Approve", "approved", "Admin/Principal", "Only if no foreman assigned"],
        ["foreman_approved", "Admin Approve", "approved", "Admin/Principal", "Normal flow with foreman"],
        ["submitted", "Admin Reject", "rejected", "Admin/Principal", "Reason required"],
        ["submitted/approved", "Admin Edit", "pending_edit_approval", "Admin/Principal", "Changes + reason"],
        ["pending_edit_approval", "Employee Accepts", "submitted", "Employee", "Clears approvedBy/At"],
        ["pending_edit_approval", "Employee Rejects", "approved", "Employee", "Reverts to previous state"],
        ["approved", "Lock", "locked", "Admin/Principal", "Prevents changes"],
        ["locked", "Unlock", "approved", "Admin/Principal", "Restores editable state"],
        ["any", "Force Approve", "approved", "Principal only", "Reason required"],
        ["locked", "Force Unlock", "approved", "Principal only", "Reason required"],
      ]),

      h3("Duplicate Submission Prevention"),
      ...codeBlock([
        "On submit:",
        "  1. Check if submitted/approved timesheet exists for same userId + weekEnding",
        "     → If yes: return 409 'Duplicate submission'",
        "  2. Check in-memory lock set for key '{userId}:{weekEnding}'",
        "     → If locked: return 409 'Submission already in progress'",
        "  3. Add lock to set, auto-remove after 10 seconds",
        "  4. Proceed with submission",
      ]),

      h3("Admin Edit Re-approval Chain"),
      ...codeBlock([
        "Admin submits edit with reason",
        "  → Status becomes 'pending_edit_approval'",
        "  → Original data snapshot saved",
        "  → Edit details saved to pendingEditData",
        "",
        "Employee responds:",
        "  If ACCEPTS:",
        "    → Pending edit data applied",
        "    → Status reset to 'submitted' (NOT 'approved')",
        "    → approvedBy and approvedAt cleared",
        "    → Must go through full approval chain again",
        "",
        "  If REJECTS:",
        "    → Timesheet reverts to previous state",
        "    → Pending edit data cleared",
      ]),

      pageBreak(),

      // ======================== SECTION 8 ========================
      heading("8. Overtime Rules Engine – Detailed Calculation"),
      h3("Policy Configuration"),
      makeTable(["Field", "Type", "Default", "Description"], [
        ["policyName", "String", "(required)", "Human-readable name"],
        ["ordinaryDailyHours", "Decimal", "8.00", "Hours before overtime kicks in"],
        ["otBand1Hours", "Decimal", "2.00", "Maximum hours at Band 1 rate"],
        ["otBand1Multiplier", "Decimal", "1.50", "Multiplier for Band 1 (time-and-a-half)"],
        ["otBand2Multiplier", "Decimal", "2.00", "Multiplier for Band 2 (double-time)"],
        ["minShiftHours", "Decimal", "null", "Minimum payable hours per shift"],
        ["roundingIncrement", "Decimal", "0.25", "Round to this increment (15-min)"],
        ["appliesBy", "String", "daily", "'daily' or 'weekly' calculation mode"],
        ["effectiveFrom", "Date", "(required)", "When this policy takes effect"],
        ["isActive", "Boolean", "true", "Whether policy is currently active"],
      ]),

      h3("Calculation Steps (Daily Mode)"),
      ...codeBlock([
        "Input: hoursWorked, baseRate ($/hr), policy config",
        "",
        "Step 1: Record hours",
        "  recordedHours = hoursWorked",
        "",
        "Step 2: Apply minimum shift",
        "  If minShiftHours set AND hoursWorked > 0 AND hoursWorked < minShiftHours:",
        "    payableHours = minShiftHours",
        "  Else: payableHours = hoursWorked",
        "",
        "Step 3: Apply rounding",
        "  payableHours = ceil(payableHours / roundingIncrement) × roundingIncrement",
        "",
        "Step 4: Classify hours",
        "  ordinaryHours = min(payableHours, ordinaryDailyHours)",
        "  otHoursBand1 = min(max(payableHours - ordinaryDailyHours, 0), otBand1Hours)",
        "  otHoursBand2 = max(payableHours - (ordinaryDailyHours + otBand1Hours), 0)",
        "",
        "Step 5: Calculate pay",
        "  ordinaryPay = ordinaryHours × baseRate",
        "  otPayBand1 = otHoursBand1 × baseRate × otBand1Multiplier",
        "  otPayBand2 = otHoursBand2 × baseRate × otBand2Multiplier",
        "  totalPay = ordinaryPay + otPayBand1 + otPayBand2",
      ]),

      h3("Worked Examples (Default Policy, $50/hr base rate)"),
      makeTable(["Scenario", "Hours", "Ordinary", "OT1", "OT2", "Ordinary Pay", "OT1 Pay", "OT2 Pay", "Total"], [
        ["G1: Standard", "8h", "8h", "0h", "0h", "$400", "$0", "$0", "$400"],
        ["G2: 1hr OT", "9h", "8h", "1h", "0h", "$400", "$75", "$0", "$475"],
        ["G3: Max Band1", "10h", "8h", "2h", "0h", "$400", "$150", "$0", "$550"],
        ["G4: Into Band2", "12h", "8h", "2h", "2h", "$400", "$150", "$200", "$750"],
        ["Short shift", "2h", "4h", "0h", "0h", "$200", "$0", "$0", "$200"],
      ]),

      pageBreak(),

      // ======================== SECTION 9 ========================
      heading("9. Employee Pay Profiles"),
      h3("How They Work"),
      bullet("Each employee can have multiple pay profiles over time (only one active at a time)."),
      bullet("A pay profile links an employee to an overtime policy and sets their base hourly rate."),
      bullet("Profiles have effective date ranges for historical tracking."),

      h3("Pay Profile Fields"),
      makeTable(["Field", "Type", "Description"], [
        ["userId", "String", "Employee this profile belongs to"],
        ["overtimePolicyId", "String", "Which overtime policy to use"],
        ["baseHourlyRate", "Decimal", "Base rate in $/hr (e.g., 55.00)"],
        ["awardTag", "String", "Award classification tag"],
        ["agreementTag", "String", "Enterprise agreement tag"],
        ["effectiveFrom", "Date", "When this profile starts"],
        ["effectiveTo", "Date", "When this profile ends (null = current)"],
        ["isActive", "Boolean", "Whether this is the active profile"],
      ]),

      h3("Bulk Assignment"),
      para("Admins can assign the same overtime policy and rate to multiple employees at once. This deactivates existing profiles for those users and creates new active profiles."),

      pageBreak(),

      // ======================== SECTION 10 ========================
      heading("10. Export System"),
      h3("Individual CSV Export"),
      bullet("Header: Employee name, week ending, status, submission date"),
      bullet("Daily rows: Day, start, finish, break, hours, leave type, jobs, km"),
      bullet("OT Breakdown: Ordinary hours/pay, OT1 hours/pay, OT2 hours/pay, total pay"),
      bullet("Policy: Name, thresholds, multipliers"),
      bullet("Approval: Approved by, approved at timestamp"),

      h3("Individual PDF Export"),
      bullet("Formatted PDF with company header"),
      bullet("Daily summary table"),
      bullet("Signatures section and approval stamps"),

      h3("Bulk CSV Export (Payroll)"),
      bullet("Default: Only exports timesheets with 'approved' status unless explicitly overridden."),
      bullet("Columns: Employee, ID, week ending, status, total hours, ordinary, OT1 hours/pay, OT2 hours/pay, total pay, policy name, approved by/at, km, leave breakdown."),

      h3("Audit Log Export"),
      bullet("CSV with columns: Date, Actor, Target User, Action, Details, IP Address"),
      bullet("Filterable by date range, user, and action type"),

      pageBreak(),

      // ======================== SECTION 11 ========================
      heading("11. Xero Integration"),
      h3("Setup Flow"),
      bullet("1. Admin maps timesheet categories to Xero earnings rates"),
      bullet("2. Admin links employees to Xero employee IDs"),
      bullet("3. Admin checks payroll readiness (validates mappings and links)"),
      bullet("4. Admin runs payroll export – generates CSV + log entry"),

      h3("Supported Category Mappings (15)"),
      makeTable(["Category", "Description"], [
        ["ordinary_hours", "Standard working hours"],
        ["overtime_1_5x", "Overtime at 1.5x multiplier"],
        ["overtime_2x", "Overtime at 2.0x multiplier"],
        ["saturday", "Saturday hours"],
        ["sunday", "Sunday hours"],
        ["public_holiday", "Public holiday hours"],
        ["annual_leave", "Annual/vacation leave"],
        ["sick_leave", "Sick/medical leave"],
        ["personal_leave", "Personal/carer leave"],
        ["rdo", "Rostered day off"],
        ["workers_comp", "Workers compensation"],
        ["injury_leave", "Injury leave"],
        ["travel_allowance", "Travel allowance"],
        ["site_allowance", "Site allowance"],
        ["tool_allowance", "Tool allowance"],
      ]),

      pageBreak(),

      // ======================== SECTION 12 ========================
      heading("12. Compliance Rules Engine"),
      h3("Rule Types"),
      makeTable(["Type", "What It Monitors", "Example"], [
        ["break_time", "Minimum break duration", "Must take 30min break"],
        ["overtime_daily", "Maximum daily hours", "Flag if daily hours > 12"],
        ["overtime_weekly", "Maximum weekly hours", "Flag if weekly total > 50"],
        ["shift_length", "Maximum shift length", "Warn if shift > 14 hours"],
        ["long_shift_no_break", "Shifts without breaks", "Block if > 5 hours, 0 break"],
      ]),

      h3("Action Levels"),
      makeTable(["Level", "Behaviour"], [
        ["flag", "Records the violation, visible in admin dashboard"],
        ["warn", "Records violation + shows warning to employee"],
        ["block", "Records violation + prevents submission"],
      ]),

      h3("Violation Lifecycle"),
      bullet("1. Employee submits timesheet"),
      bullet("2. Server checks all active compliance rules against daily entries"),
      bullet("3. For each violation: record created with timesheet ID, rule ID, day, actual value vs threshold"),
      bullet("4. Admin reviews violations in dashboard"),
      bullet("5. Admin can acknowledge (status → 'acknowledged') or waive"),

      pageBreak(),

      // ======================== SECTION 13 ========================
      heading("13. Admin Flags"),
      h3("Automatic Flag Types"),
      makeTable(["Flag Type", "Trigger", "Severity"], [
        ["missing_foreman_config", "Employee submitted with no foreman assigned", "Config issue"],
        ["apprentice_supervisor_missing", "Apprentice day has no head supervisor", "Compliance"],
        ["apprentice_hours_mismatch", "Apprentice hours don't match supervisor records", "Data quality"],
        ["apprentice_supervisor_not_found", "Referenced supervisor doesn't exist", "Config issue"],
      ]),

      h3("Lifecycle"),
      bullet("Flag created automatically (status: 'open')"),
      bullet("Visible in admin dashboard"),
      bullet("Admin investigates and fixes root cause"),
      bullet("Admin resolves flag (status: 'resolved', with resolvedBy and resolvedAt)"),

      pageBreak(),

      // ======================== SECTION 14 ========================
      heading("14. Reminder System – Complete Flow"),
      h3("Scheduler Architecture"),
      ...codeBlock([
        "Server starts → ReminderScheduler initialises",
        "  → Loads settings from reminder_settings",
        "  → Creates node-cron job",
        "",
        "Each cron run:",
        "  1. Calculate target week ending date",
        "  2. Get all active users with email",
        "  3. For each user, check:",
        "     a. No timesheet → type: 'missing'",
        "     b. Draft exists → type: 'overdue'",
        "     c. Rejected → type: 'rejected'",
        "  4. Count reminders already sent",
        "  5. If under max: send email, log it",
        "  6. If at escalation threshold: email all admins",
      ]),

      h3("Reminder Settings"),
      makeTable(["Setting", "Default", "Description"], [
        ["isEnabled", "true", "Master on/off switch"],
        ["reminderDay", "5 (Friday)", "Day of week to send reminders"],
        ["reminderTime", "09:00", "Time of day to send"],
        ["timezone", "Australia/Sydney", "Timezone for scheduling"],
        ["maxReminders", "3", "Maximum per user per week"],
        ["reminderIntervalHours", "24", "Hours between consecutive reminders"],
        ["escalateToAdminAfter", "3", "Reminders before escalation"],
      ]),

      h3("Email Provider Support"),
      makeTable(["Provider", "Configuration Required"], [
        ["none", "No config – emails logged to console only"],
        ["smtp", "SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS"],
        ["sendgrid", "SENDGRID_API_KEY"],
        ["resend", "RESEND_API_KEY"],
      ]),

      pageBreak(),

      // ======================== SECTION 15 ========================
      heading("15. Job Management"),
      h3("Job Register Fields"),
      makeTable(["Field", "Type", "Required", "Description"], [
        ["jobNo", "String", "Yes", "Unique job number (e.g., PPD-2025-001)"],
        ["address", "Text", "Yes", "Full street address"],
        ["normalizedAddress", "Text", "Auto", "Cleaned address for matching"],
        ["clientName", "String", "No", "Client/customer name"],
        ["siteContact", "String", "No", "On-site contact person"],
        ["sitePhone", "String", "No", "Contact phone number"],
        ["supervisor", "String", "No", "Assigned supervisor"],
        ["notes", "Text", "No", "Additional notes"],
        ["isActive", "Boolean", "Yes", "Whether job is current"],
      ]),

      h3("Distance Calculation"),
      ...codeBlock([
        "Employee enters two locations",
        "  → Server checks distance_cache for this pair",
        "  → If cached: return immediately",
        "  → If not: call Google Maps Distance Matrix API",
        "  → Parse distance (km) and duration (minutes)",
        "  → Cache result for future lookups",
        "  → Return: { kilometers, distance, duration, cached }",
      ]),

      pageBreak(),

      // ======================== SECTION 16 ========================
      heading("16. Declaration Management"),
      h3("How It Works"),
      bullet("Declarations are legal text employees must agree to when submitting timesheets."),
      bullet("They are versioned with sequential version numbers."),
      bullet("Only one declaration can be active at any time."),
      bullet("When a new declaration is activated, the previous one is deactivated."),
      bullet("The active text is shown on the Review & Submit step."),
      bullet("Employee must check the declaration checkbox to submit."),

      h3("Declaration Fields"),
      makeTable(["Field", "Type", "Description"], [
        ["version", "Integer", "Sequential version number"],
        ["declarationText", "Text", "The legal text content"],
        ["isActive", "Boolean", "Whether this version is currently used"],
        ["createdBy", "String", "Who created this version"],
        ["effectiveFrom", "Timestamp", "When this version became effective"],
        ["effectiveTo", "Timestamp", "When this version was superseded"],
      ]),

      pageBreak(),

      // ======================== SECTION 17 ========================
      heading("17. User Profile Dashboard (Admin View)"),
      h3("Summary Tiles"),
      bullet("User info: email, employment type, start date, pay rate, policy name"),
      bullet("Work totals: total hours, submissions, km, open flags"),
      bullet("Overtime breakdown: ordinary hours, OT1 at 1.5x, OT2 at 2.0x"),

      h3("Leave Breakdown"),
      bullet("Colour-coded cards with progress bars for 6 leave types: annual, sick, RDO, personal, unpaid, public holiday"),

      h3("Charts"),
      bullet("Leave Chart: Stacked bar chart showing leave breakdown by month"),
      bullet("Overtime Chart: Grouped bar chart showing ordinary/OT1/OT2 hours by week"),

      h3("Activity Timeline"),
      bullet("Dynamically generated from audit logs and timesheet data"),
      bullet("Category filtering: leave, overtime, admin, compliance, reminders, submissions, approvals"),
      bullet("Severity indicators: INFO, WARN, HIGH"),
      bullet("Expandable event list"),

      h3("Range Selector"),
      makeTable(["Value", "Description", "From Date"], [
        ["FY", "Australian Financial Year", "July 1 of current FY"],
        ["12M", "Last 12 months", "Today minus 365 days"],
        ["YTD", "Calendar year to date", "January 1 of current year"],
      ]),

      h3("Timeline Event Categories"),
      makeTable(["Category", "Colour", "Example Events"], [
        ["submission", "Cyan", "Timesheet Submitted"],
        ["approval", "Green", "Timesheet Approved, Edit Acknowledged"],
        ["admin", "Blue", "Admin Edit, Timesheet Locked"],
        ["leave", "Green", "Sick Leave – 8h, Annual Leave – 7.6h"],
        ["overtime", "Orange", "OT Worked – 2.5h"],
        ["compliance", "Red", "Flags and violations"],
        ["reminder", "Purple", "Reminder Sent"],
      ]),

      pageBreak(),

      // ======================== SECTION 18 ========================
      heading("18. Foreman Inbox"),
      h3("What Foremen See"),
      bullet("Only timesheets from employees assigned to them (via foremanUserId)."),
      bullet("Pending timesheets in 'submitted' status."),
      bullet("Previously processed timesheets (approved/rejected by this foreman)."),

      h3("Actions"),
      makeTable(["Action", "Requirements", "Result"], [
        ["Approve", "Timesheet in 'submitted' status", "Status → 'foreman_approved'"],
        ["Reject", "Reason required", "Status → 'rejected'"],
      ]),

      h3("Team Statistics"),
      bullet("Number of assigned employees"),
      bullet("Number of pending timesheets"),
      bullet("Number processed this period"),

      pageBreak(),

      // ======================== SECTION 19 ========================
      heading("19. Employee History Page"),
      h3("Organisation"),
      bullet("Timesheets grouped by year, then by month – most recent first"),
      bullet("Each entry shows: week ending date, status badge, total hours, submission date"),

      h3("Available Actions Per Status"),
      makeTable(["Status", "Actions"], [
        ["Draft", "Continue editing, delete"],
        ["Submitted", "View details, export PDF/CSV"],
        ["Foreman Approved", "View details, export"],
        ["Approved", "View details, export PDF/CSV"],
        ["Rejected", "View details, re-submit, export"],
        ["Pending Edit Approval", "View edit details, accept/reject edit"],
        ["Locked", "View details, export"],
      ]),

      pageBreak(),

      // ======================== SECTION 20 ========================
      heading("20. File Attachments"),
      h3("Upload Flow"),
      ...codeBlock([
        "1. Employee clicks 'Add Attachment' in timesheet wizard",
        "2. Frontend requests presigned upload URL from object storage",
        "3. File uploaded directly to object storage",
        "4. On success, metadata saved to timesheet:",
        "   { name, path, type, uploadedAt }",
        "5. Attachments array stored in JSONB column",
      ]),

      h3("Common Use Cases"),
      bullet("Doctor's certificates (PDF, images)"),
      bullet("Receipts (images, PDFs)"),
      bullet("Site photos (JPEG, PNG)"),

      pageBreak(),

      // ======================== SECTION 21 ========================
      heading("21. Audit Trail"),
      h3("What Gets Logged (25+ action types)"),
      makeTable(["Action", "When It Fires", "Data Recorded"], [
        ["timesheet_created", "Draft saved first time", "Timesheet ID"],
        ["timesheet_submitted", "Employee submits", "Timesheet ID, declaration status"],
        ["timesheet_approved", "Admin approves", "Timesheet ID, approver ID"],
        ["timesheet_rejected", "Admin/foreman rejects", "Timesheet ID, reason"],
        ["timesheet_edited", "Admin edits", "Changes, reason"],
        ["timesheet_locked", "Timesheet locked", "Timesheet ID, locker ID"],
        ["timesheet_unlocked", "Timesheet unlocked", "Timesheet ID"],
        ["timesheet_foreman_approved", "Foreman approves", "Timesheet ID, foreman ID"],
        ["user_created", "New user provisioned", "User details"],
        ["user_role_changed", "Role changed", "Old role, new role"],
        ["permission_granted", "Permission added", "Permission key"],
        ["permission_revoked", "Permission removed", "Permission key"],
        ["principal_force_approve", "Force approval", "Reason"],
        ["principal_force_unlock", "Force unlock", "Reason"],
        ["reminder_sent", "Reminder email sent", "User, week, type"],
        ["bulk_approve", "Multiple approved", "Timesheet IDs"],
      ]),

      h3("Audit Record Fields"),
      makeTable(["Field", "Type", "Description"], [
        ["userId", "String", "Who performed the action"],
        ["targetUserId", "String", "Who was affected"],
        ["timesheetId", "String", "Related timesheet"],
        ["action", "String", "Action type"],
        ["details", "JSONB", "Additional action-specific data"],
        ["previousValue", "JSONB", "State before change"],
        ["newValue", "JSONB", "State after change"],
        ["ipAddress", "String", "Client IP address"],
        ["userAgent", "Text", "Browser/client identifier"],
        ["createdAt", "Timestamp", "When the action occurred"],
      ]),

      pageBreak(),

      // ======================== SECTION 22 ========================
      heading("22. Security Features Summary"),
      h3("Defence Layer Stack (10 Layers)"),
      makeTable(["Layer", "Protection", "Description"], [
        ["1", "Helmet Security Headers", "XSS protection, content type sniffing prevention"],
        ["2", "Rate Limiting", "Prevents API abuse on all endpoints"],
        ["3", "CSRF Protection", "Token validation on state-changing requests"],
        ["4", "Session Authentication", "Passport.js + PostgreSQL session store"],
        ["5", "Role-Based Middleware", "isAdminOrPrincipal, isPrincipalAdmin"],
        ["6", "Permission-Based Middleware", "hasPermission(key) checks"],
        ["7", "Ownership Checks (IDOR)", "Employees see only own data"],
        ["8", "Input Validation", "Zod schemas on all request bodies"],
        ["9", "Idempotency Guards", "10-second lock window on submissions"],
        ["10", "Comprehensive Audit Logging", "All actions tracked with actor, target, timestamp"],
      ]),

      pageBreak(),

      // ======================== SECTION 23 ========================
      heading("23. Weekly Completion Reason"),
      h3("When Required"),
      para("The weekReason field is required when any day in the week has a non-standard leave type (anything other than 'none')."),

      h3("Available Reasons"),
      makeTable(["Value", "Label"], [
        ["sick_leave", "Sick Leave"],
        ["annual_leave", "Annual Leave"],
        ["rdo", "RDO"],
        ["public_holiday", "Public Holiday"],
        ["compassionate_leave", "Compassionate Leave"],
        ["unpaid_leave", "Unpaid Leave"],
        ["tafe_training", "TAFE Training"],
        ["workers_comp", "Workers Compensation"],
        ["other", "Other (requires notes – min 10 characters)"],
      ]),

      pageBreak(),

      // ======================== SECTION 24 ========================
      heading("24. Seed Test Data (Development)"),
      h3("Users Created"),
      makeTable(["ID", "Name", "Role", "Details"], [
        ["PA_1", "Peter Admin", "Principal Admin", "Full access"],
        ["AD_1", "Alice Davis", "Administrator", "Office manager"],
        ["FM_A", "Frank Miller", "Employee", "Acts as foreman"],
        ["TR_1", "Tom Reynolds", "Employee", "Tradesperson, foreman=FM_A, $55/hr"],
        ["AP_1", "Alex Parker", "Employee", "Apprentice, foreman=FM_A, $28/hr"],
      ]),

      h3("Policy Created"),
      para("'Default Test Policy' – 8 ordinary hours, 2 OT Band 1 at 1.5x, rest at 2.0x, 0.25 rounding, daily application."),

      pageBreak(),

      // ======================== SECTION 25 ========================
      heading("25. Data Model Summary"),
      makeTable(["Table", "Purpose"], [
        ["sessions", "Auth session persistence"],
        ["users", "Employee accounts, roles, employment details"],
        ["permissions", "Granular permission grants per user"],
        ["audit_logs", "Complete action history"],
        ["settings", "System configuration key-value store"],
        ["timesheets", "Weekly timesheet records with daily JSON entries"],
        ["submission_reminders", "Reminder tracking per user per pay period"],
        ["reminder_settings", "Global reminder configuration"],
        ["reminder_schedules", "Multiple independent reminder schedules"],
        ["reminder_logs", "Sent reminder history"],
        ["declaration_versions", "Versioned legal declaration text"],
        ["compliance_rules", "Configurable compliance thresholds"],
        ["compliance_violations", "Detected rule violations"],
        ["admin_flags", "System-generated administrative alerts"],
        ["jobs", "Job register with addresses and contacts"],
        ["distance_cache", "Cached Google Maps distance results"],
        ["role_templates", "Predefined permission sets"],
        ["overtime_policies", "Configurable overtime calculation rules"],
        ["employee_pay_profiles", "Employee-to-policy assignments with rates"],
        ["xero_pay_item_mappings", "Timesheet category to Xero earnings mappings"],
        ["xero_export_logs", "Payroll export history"],
      ]),

      new Paragraph({ spacing: { before: 400 } }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: "— End of Document —", italics: true, color: "999999", size: 20 })]
      }),
    ],
  }]
});

Packer.toBuffer(doc).then((buffer) => {
  fs.writeFileSync('Prestige_Plumbing_Feature_Breakdown.docx', buffer);
  console.log('Word document created: Prestige_Plumbing_Feature_Breakdown.docx');
});

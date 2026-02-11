import { Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType, BorderStyle, AlignmentType } from "docx";
import fs from "fs";

function heading(text, level = HeadingLevel.HEADING_1) {
  return new Paragraph({ heading: level, spacing: { before: 300, after: 120 }, children: [new TextRun({ text, bold: true })] });
}

function para(text, opts = {}) {
  return new Paragraph({ spacing: { after: 100 }, children: [new TextRun({ text, ...opts })] });
}

function bulletItem(text, opts = {}) {
  return new Paragraph({ bullet: { level: 0 }, spacing: { after: 60 }, children: [new TextRun({ text, ...opts })] });
}

function boldPara(label, value) {
  return new Paragraph({ spacing: { after: 80 }, children: [new TextRun({ text: label, bold: true }), new TextRun({ text: value })] });
}

const noBorder = { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" };
const borders = { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder };

function tableRow(cells, isHeader = false) {
  return new TableRow({
    tableHeader: isHeader,
    children: cells.map(text => new TableCell({
      borders,
      width: { size: Math.floor(9000 / cells.length), type: WidthType.DXA },
      children: [new Paragraph({ spacing: { before: 40, after: 40 }, children: [new TextRun({ text: String(text), bold: isHeader, size: 20, font: "Calibri" })] })],
    })),
  });
}

function simpleTable(headers, rows) {
  return new Table({
    width: { size: 9000, type: WidthType.DXA },
    rows: [tableRow(headers, true), ...rows.map(r => tableRow(r))],
  });
}

const doc = new Document({
  styles: {
    default: { document: { run: { font: "Calibri", size: 22 } } },
  },
  sections: [{
    properties: {},
    children: [

      // TITLE
      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 100 }, children: [new TextRun({ text: "PRESTIGE PLUMBING & DRAINS", bold: true, size: 36, font: "Calibri" })] }),
      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 100 }, children: [new TextRun({ text: "Timesheet Management System", bold: true, size: 30, font: "Calibri" })] }),
      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 300 }, children: [new TextRun({ text: "Complete Software Specification", size: 24, font: "Calibri", italics: true })] }),

      // 1. SYSTEM OVERVIEW
      heading("1. SYSTEM OVERVIEW"),
      para("A mobile-first web application for Prestige Plumbing & Drains employees to record weekly timesheets. Workers fill in daily hours, leave, travel, and job details through a step-by-step wizard. Foremen review and approve their team's timesheets. Administrators manage users, exports, compliance, and payroll. A Principal Admin has full override authority."),
      para(""),
      boldPara("Tech Stack: ", "React 18 + TypeScript (frontend), Express.js + Node.js (backend), PostgreSQL via Neon Serverless + Drizzle ORM (database), Replit Auth (authentication)."),

      // 2. USER ROLES
      heading("2. USER ROLES & ACCESS LEVELS"),
      simpleTable(
        ["Role", "Description", "Access Level"],
        [
          ["Employee", "Standard worker", "Submit own timesheets, view own history, respond to admin edits"],
          ["Foreman", "Employee with team assigned", "All Employee access plus approve/reject assigned employees' timesheets"],
          ["Administrator", "Office admin", "Manage all timesheets, users, jobs, exports, compliance flags"],
          ["Principal Admin", "Highest authority", "Full system control: force-approve, override, manage permissions, overtime policies, declarations, Xero integration, reminders"],
        ]
      ),
      para(""),
      para("Foreman status is determined by having employees assigned to them. It is not a separate role \u2014 it is an Employee with team members linked."),

      // 3. AUTHENTICATION
      heading("3. AUTHENTICATION"),
      bulletItem("Provider: Replit Auth (OpenID Connect)"),
      bulletItem("Session storage: PostgreSQL-backed sessions"),
      bulletItem("Login flow: User clicks 'Log in with Replit' on the landing page, authenticates, and a session is created"),
      bulletItem("Dev mode: Auto-login as Principal Admin for local development and testing"),

      // 4. TIMESHEET WIZARD
      heading("4. TIMESHEET WIZARD (Employee View)"),
      heading("4.1 Wizard Steps", HeadingLevel.HEADING_2),
      para("The timesheet form is a multi-step wizard with the following steps:"),
      simpleTable(
        ["Step", "Content"],
        [
          ["Step 0 \u2014 Setup", "Employee name, week ending date (Sunday only \u2014 auto-snaps to next Sunday)"],
          ["Steps 1\u20137 \u2014 Daily Entries", "One page per day (Monday through Sunday)"],
          ["Step 8 \u2014 Review & Submit", "Summary of all days, weekly totals, file attachments, signature, declaration, submit button"],
        ]
      ),

      heading("4.2 Progress Tracking", HeadingLevel.HEADING_2),
      bulletItem("Visual step indicator showing current position and completed steps"),
      bulletItem("'Previous' and 'Next' navigation buttons"),
      bulletItem("Step validation before advancing (e.g., hours format, required fields)"),

      heading("4.3 Daily Entry Fields (per day)", HeadingLevel.HEADING_2),
      para("Each day captures the following information:"),
      simpleTable(
        ["Field", "Description"],
        [
          ["Leave Type", "None, Sick Leave, Annual Leave, RDO, Public Holiday, Leave Without Pay, Workers Comp"],
          ["Start Time", "Shift start time (HH:MM format)"],
          ["Finish Time", "Shift end time (HH:MM format)"],
          ["Hours", "Total hours worked (auto-calculated from start/finish or manual entry)"],
          ["Jobs (multiple)", "Each job has: Job Number, Location/Address, Notes"],
          ["Job Number Lookup", "Searches existing job database for auto-complete suggestions"],
          ["Address Lookup", "Google Maps integration for address suggestions"],
          ["Distance Calculation", "Calculates kilometres between addresses via Google Maps API"],
          ["Total Kilometres", "Sum of travel distances for the day"],
          ["File Attachments", "Upload receipts, photos, certificates (PDF, JPG, PNG, GIF, HEIC)"],
        ]
      ),

      heading("4.4 Week Ending Date Rules", HeadingLevel.HEADING_2),
      bulletItem("Only Sundays can be selected as the week ending date"),
      bulletItem("If a non-Sunday date is picked, it automatically snaps forward to the next Sunday"),
      bulletItem("Form validation rejects non-Sunday dates"),
      bulletItem("Backend also validates on both draft save and final submit"),

      heading("4.5 Weekly Summary Fields", HeadingLevel.HEADING_2),
      simpleTable(
        ["Field", "Description"],
        [
          ["Week Reason", "Required if any day has leave (options: Sick, Annual Leave, RDO, Public Holiday, Workers Comp, Other)"],
          ["Week Reason Notes", "Required if reason is 'Other'"],
          ["Comments", "General weekly notes"],
          ["Productivity Notes", "Free text"],
          ["Total Hours", "Auto-summed from daily entries"],
          ["Total Kilometres", "Auto-summed from daily entries"],
          ["OT Breakdown", "Live overtime badges showing ordinary/OT1/OT2 hours (if employee has a pay profile assigned)"],
        ]
      ),

      heading("4.6 Submission Requirements", HeadingLevel.HEADING_2),
      bulletItem("Employee declaration checkbox (legal text pulled from the active declaration version)"),
      bulletItem("Signature (drawn via signature pad or typed)"),
      bulletItem("All required fields completed"),

      heading("4.7 Draft Auto-Save", HeadingLevel.HEADING_2),
      para("Timesheets can be saved as drafts at any time without submitting. Drafts can be resumed and edited before final submission."),

      heading("4.8 Submission Protections", HeadingLevel.HEADING_2),
      bulletItem("Duplicate prevention: Rejects if a submitted or approved timesheet already exists for the same employee and week ending date"),
      bulletItem("Double-click guard: 10-second lock prevents rapid duplicate submissions"),
      bulletItem("Sunday enforcement: Backend rejects non-Sunday week ending dates"),

      // 5. TIMESHEET STATUSES & WORKFLOW
      heading("5. TIMESHEET STATUSES & WORKFLOW"),
      para("The lifecycle of a timesheet follows this flow:"),
      para("Draft \u2192 Submitted \u2192 Foreman Approved \u2192 Approved \u2192 Locked"),
      para("At any review stage, the timesheet can be Rejected and sent back to the employee to resubmit."),
      para(""),
      simpleTable(
        ["Status", "Meaning"],
        [
          ["Draft", "Saved but not submitted"],
          ["Submitted", "Awaiting foreman or admin review"],
          ["Foreman Approved", "Foreman has approved, awaiting admin final approval"],
          ["Approved", "Fully approved by admin"],
          ["Rejected", "Sent back with a reason; employee can fix and resubmit"],
          ["Pending Edit Approval", "Admin made changes; awaiting employee acknowledgement"],
          ["Locked", "Frozen for payroll; no further changes allowed"],
        ]
      ),

      heading("5.1 Admin Edit Re-approval Chain", HeadingLevel.HEADING_2),
      para("When an admin edits an already-approved timesheet:"),
      bulletItem("1. Status changes to 'Pending Edit Approval'"),
      bulletItem("2. Employee reviews the admin's changes and either accepts or rejects them"),
      bulletItem("3. If accepted: status resets to 'Submitted' (NOT back to Approved) \u2014 the foreman must re-approve it first"),
      bulletItem("4. If rejected: reverts to 'Approved' with the original data restored"),

      // 6. FOREMAN FEATURES
      heading("6. FOREMAN FEATURES"),
      heading("6.1 Foreman Inbox", HeadingLevel.HEADING_2),
      para("Foremen see a dedicated inbox listing submitted timesheets from employees assigned to them. They can view the full details of each timesheet before deciding."),

      heading("6.2 Foreman Actions", HeadingLevel.HEADING_2),
      simpleTable(
        ["Action", "Description"],
        [
          ["Approve", "Sets the timesheet status to 'Foreman Approved'"],
          ["Reject", "Requires a rejection reason; sets status to 'Rejected' and sends it back to the employee"],
        ]
      ),

      heading("6.3 Timesheet Detail View", HeadingLevel.HEADING_2),
      bulletItem("Expandable daily entries showing all fields"),
      bulletItem("Visual status indicators"),
      bulletItem("Rejection reason input dialog"),

      // 7. ADMINISTRATOR FEATURES
      heading("7. ADMINISTRATOR FEATURES"),
      heading("7.1 Admin Dashboard", HeadingLevel.HEADING_2),
      para("The admin dashboard has the following tabs:"),
      simpleTable(
        ["Tab", "Content"],
        [
          ["Overview", "Pending count, workforce statistics, recent submissions"],
          ["Timesheets", "All timesheets with filtering, individual approve/reject/edit/lock actions"],
          ["Users", "User list with role badges, enable/disable toggles"],
          ["Jobs", "Job file management (create, edit, deactivate jobs)"],
          ["Compliance", "Active flags and compliance violations"],
        ]
      ),

      heading("7.2 Timesheet Management Actions", HeadingLevel.HEADING_2),
      simpleTable(
        ["Action", "Description"],
        [
          ["View All", "See all timesheets across all users"],
          ["View Pending", "See only submitted/pending timesheets"],
          ["Approve", "Set a timesheet to 'Approved'"],
          ["Reject", "Reject with a reason"],
          ["Edit", "Modify hours or entries; triggers the edit approval chain requiring employee acknowledgement"],
          ["Lock", "Freeze the timesheet for payroll \u2014 no further changes"],
          ["Bulk Approve", "Approve multiple timesheets at once"],
          ["Bulk Reject", "Reject multiple timesheets at once"],
          ["Bulk Lock", "Lock multiple timesheets at once"],
        ]
      ),
      para(""),
      para("Admin edit validation: If an admin edit introduces leave days on a timesheet that previously had none, the system requires a 'Week Reason' to be set (and notes if 'Other')."),

      heading("7.3 User Management", HeadingLevel.HEADING_2),
      simpleTable(
        ["Action", "Who Can Do It", "Description"],
        [
          ["List all users", "Admin+", "View all registered users"],
          ["Change role", "Principal only", "Change a user's role (Employee, Admin, Principal)"],
          ["Enable/Disable", "Admin+", "Activate or deactivate a user account"],
          ["Assign Foreman", "Admin+", "Link an employee to a foreman for approval workflow"],
          ["Set Apprentice Details", "Admin+", "Configure apprentice-specific settings"],
          ["View User File", "Requires permission", "See a user's complete file (history, audit logs, permissions)"],
        ]
      ),

      heading("7.4 Job File Management", HeadingLevel.HEADING_2),
      simpleTable(
        ["Action", "Description"],
        [
          ["List Jobs", "View all job records in the system"],
          ["Create Job", "Add a new job with: job number, address, client name, site contact, phone, supervisor, notes"],
          ["Update Job", "Edit any field on an existing job"],
          ["Deactivate Job", "Mark a job as inactive"],
        ]
      ),
      para(""),
      para("Employees can search and look up jobs by job number or keyword when filling in their daily entries."),

      heading("7.5 Admin Flags", HeadingLevel.HEADING_2),
      para("The system automatically creates flags for issues needing admin attention:"),
      bulletItem("Missing foreman configuration"),
      bulletItem("Apprentice supervisor missing"),
      bulletItem("Apprentice hours mismatch"),
      bulletItem("Apprentice supervisor not found"),
      para("Admins can view these flags and mark them as resolved."),

      heading("7.6 Workforce Summary", HeadingLevel.HEADING_2),
      para("Provides aggregate statistics including: total employees, active count, submissions this week/month, pending approvals, average hours per employee."),

      // 8. PRINCIPAL ADMIN FEATURES
      heading("8. PRINCIPAL ADMIN FEATURES"),
      para("The Principal Admin has all Administrator features plus the following exclusive capabilities:"),

      heading("8.1 Force Actions", HeadingLevel.HEADING_2),
      simpleTable(
        ["Action", "Description"],
        [
          ["Force Approve", "Bypass normal approval workflow and directly approve a timesheet"],
          ["Force Unlock", "Unlock a locked timesheet that was frozen for payroll"],
          ["Override", "Directly set any field or status on a timesheet"],
        ]
      ),

      heading("8.2 Permissions System", HeadingLevel.HEADING_2),
      para("The Principal Admin manages granular per-user permissions. Permissions can be granted or revoked individually, or applied in bulk using Role Templates."),
      para(""),
      para("Available permission categories:"),
      simpleTable(
        ["Category", "Permissions"],
        [
          ["Account & Access", "Create users, Disable users, Reset passwords, Change user roles, Set employment dates"],
          ["Timesheet", "Submit timesheets, Edit own timesheets, Edit submitted timesheets, Edit approved timesheets, Approve timesheets, Reject timesheets, Lock timesheets"],
          ["Legal / Approval", "Bypass user approval, View audit logs, Export audit logs"],
          ["Export & Distribution", "Export timesheets (CSV), Export timesheets (PDF), Export payroll (CSV)"],
          ["Admin", "Manage compliance rules, View admin flags, Resolve admin flags, Manage declarations, Manage Xero integration, View user files, Manage jobs"],
        ]
      ),

      heading("8.3 Role Templates", HeadingLevel.HEADING_2),
      para("A role template is a saved bundle of permissions that can be created, edited, and applied to users in one action. This makes it easy to set up new users with the right access level quickly."),

      heading("8.4 Declaration Versioning", HeadingLevel.HEADING_2),
      para("The employee declaration is the legal text that workers must agree to when submitting a timesheet. The Principal Admin can update the wording, and a new version is created. Old versions are preserved for historical reference."),

      heading("8.5 Reminder System", HeadingLevel.HEADING_2),
      para("The system supports multiple independent reminder schedules that can be configured by the Principal Admin:"),
      bulletItem("Each schedule defines: name, enabled flag, days of week to send, time, timezone (default: Australia/Sydney)"),
      bulletItem("Target group: all employees or specific users"),
      bulletItem("Escalation flag: whether to escalate to admin if no response"),
      bulletItem("Template types: Standard, Strict, Payroll"),
      para(""),
      para("The reminder scheduler can be started, stopped, or triggered manually. All sent reminders are logged."),
      para(""),
      para("Email providers supported: SMTP, SendGrid, Resend, or none (log-only mode)."),

      heading("8.6 Compliance Rules", HeadingLevel.HEADING_2),
      para("Rules that monitor employee timesheets for potential issues:"),
      simpleTable(
        ["Rule Type", "Description"],
        [
          ["Break Time", "Flags when required breaks are not taken"],
          ["Overtime Daily", "Flags when daily overtime exceeds threshold"],
          ["Overtime Weekly", "Flags when weekly overtime exceeds threshold"],
          ["Shift Length", "Flags when a single shift is too long"],
          ["Long Shift No Break", "Flags long shifts without recorded breaks"],
        ]
      ),
      para(""),
      para("Each rule has a name, description, threshold in hours, and an action (flag, warn, or block). Violations are logged and can be acknowledged by admins."),

      // 9. OVERTIME RULES ENGINE
      heading("9. OVERTIME RULES ENGINE"),

      heading("9.1 Overtime Policies", HeadingLevel.HEADING_2),
      para("Overtime policies define how hours are classified and paid. Multiple policies can exist and be assigned to different employees."),
      para(""),
      simpleTable(
        ["Setting", "Description", "Default"],
        [
          ["Policy Name", "Display name for the policy", "(required)"],
          ["Ordinary Daily Hours", "Hours worked before overtime starts", "8.00"],
          ["OT Band 1 Hours", "Hours in the first overtime tier (time-and-a-half zone)", "2.00"],
          ["OT Band 1 Multiplier", "Pay multiplier for Band 1", "1.50x"],
          ["OT Band 2 Multiplier", "Pay multiplier for Band 2 (beyond Band 1)", "2.00x"],
          ["Minimum Shift Hours", "Guaranteed minimum if any work is done (null = none)", "None"],
          ["Rounding Increment", "Round hours to nearest increment (e.g., nearest 15 minutes)", "0.25"],
          ["Applies By", "Calculate overtime 'daily' or 'weekly'", "Daily"],
          ["Effective From", "Date the policy takes effect", "(required)"],
          ["Policy Notes", "Free text notes about the policy", "None"],
        ]
      ),

      heading("9.2 Employee Pay Profiles", HeadingLevel.HEADING_2),
      para("A pay profile links an employee to an overtime policy and sets their base hourly rate. Each employee can have one active profile at a time."),
      para(""),
      simpleTable(
        ["Field", "Description"],
        [
          ["Employee", "Which employee this profile belongs to"],
          ["Overtime Policy", "Which OT policy applies to this employee"],
          ["Base Hourly Rate", "Employee's base rate (e.g., $55.00/hr)"],
          ["Award Tag", "Award classification reference"],
          ["Agreement Tag", "Enterprise agreement reference"],
          ["Effective From", "When this profile takes effect"],
          ["Effective To", "When this profile expires (blank = currently active)"],
        ]
      ),

      heading("9.3 How the Calculation Works", HeadingLevel.HEADING_2),
      para("When calculating overtime for a day:"),
      bulletItem("1. If hours worked are below the minimum shift hours (and greater than zero), bump up to the minimum"),
      bulletItem("2. Round the hours to the nearest increment (e.g., 9.1 hours rounds to 9.0 with 0.25 rounding)"),
      bulletItem("3. First 8 hours (or whatever 'Ordinary Daily Hours' is set to) are paid at the base rate"),
      bulletItem("4. Next 2 hours (or whatever 'OT Band 1 Hours' is set to) are paid at base rate x 1.5 (Band 1 multiplier)"),
      bulletItem("5. Everything beyond that is paid at base rate x 2.0 (Band 2 multiplier)"),
      bulletItem("6. Weekly totals are the sum of all 7 daily breakdowns"),
      para(""),
      para("The output includes: ordinary hours, OT Band 1 hours, OT Band 2 hours, pay for each band, total pay, payable hours, recorded hours, and a snapshot of the policy settings used."),

      heading("9.4 Live OT Badges", HeadingLevel.HEADING_2),
      para("On the timesheet form, if the employee has an active pay profile, live badges appear alongside their hours showing the ordinary/OT1/OT2 breakdown in real time as they enter each day's hours."),

      heading("9.5 Policy Snapshots", HeadingLevel.HEADING_2),
      para("When a timesheet is submitted, the overtime policy settings at that point in time are saved with the timesheet record. This ensures historical accuracy even if the policy is changed later."),

      heading("9.6 Verified Test Scenarios", HeadingLevel.HEADING_2),
      para("Using the default policy (8h ordinary, 2h OT1 at 1.5x, remainder at 2.0x):"),
      simpleTable(
        ["Scenario", "Hours Worked", "Ordinary", "OT Band 1", "OT Band 2"],
        [
          ["G1", "8 hours", "8", "0", "0"],
          ["G2", "9 hours", "8", "1", "0"],
          ["G3", "10 hours", "8", "2", "0"],
          ["G4", "12 hours", "8", "2", "2"],
        ]
      ),

      // 10. EXPORT FEATURES
      heading("10. EXPORT FEATURES"),

      heading("10.1 Individual Timesheet Export", HeadingLevel.HEADING_2),
      simpleTable(
        ["Format", "Content"],
        [
          ["CSV", "Header information, daily rows, overtime breakdown section"],
          ["PDF", "Formatted PDF with all details, declaration, submission/approval timestamps"],
        ]
      ),

      heading("10.2 Bulk Export (Admin)", HeadingLevel.HEADING_2),
      simpleTable(
        ["Format", "Description"],
        [
          ["Payroll CSV", "Multi-employee CSV with overtime breakdown columns for payroll processing"],
          ["Combined PDF", "One PDF document with one page per timesheet"],
        ]
      ),
      para(""),
      para("Status filtering: Both bulk exports default to Approved-only timesheets. This can be overridden to include other statuses if needed."),
      para(""),
      para("Payroll CSV columns include: employee name, week ending, status, daily hours (Mon\u2013Sun), total hours, ordinary hours, OT1 hours, OT1 pay, OT2 hours, OT2 pay, total pay, policy name, approved by, approved at, comments."),

      heading("10.3 Audit Log Export", HeadingLevel.HEADING_2),
      para("Audit log entries can be exported as CSV with optional date range filtering."),

      // 11. XERO INTEGRATION
      heading("11. XERO INTEGRATION"),

      heading("11.1 Employee Linking", HeadingLevel.HEADING_2),
      para("Employees can be linked to their corresponding Xero employee ID for payroll integration. Links can be created or removed by the Principal Admin."),

      heading("11.2 Pay Item Mappings", HeadingLevel.HEADING_2),
      para("Timesheet categories (ordinary hours, OT1, OT2, leave types) can be mapped to Xero earnings rate IDs. This tells the system which Xero pay item each timesheet category should be exported as."),

      heading("11.3 Payroll Export", HeadingLevel.HEADING_2),
      bulletItem("Payroll readiness check: See which employees are properly linked and ready for Xero export"),
      bulletItem("Export: Send approved timesheet data to Xero format for payroll processing"),
      bulletItem("Export history: View a log of all previous payroll exports"),

      // 12. DISTANCE & TRAVEL
      heading("12. DISTANCE & TRAVEL"),
      para("Employees can calculate travel distances between job sites using Google Maps integration:"),
      bulletItem("Enter an origin and destination address"),
      bulletItem("System calculates distance in kilometres and estimated travel time"),
      bulletItem("Results are cached so the same route does not require repeated API calls"),

      // 13. USER FILE & EMPLOYMENT HISTORY
      heading("13. USER FILE & EMPLOYMENT HISTORY"),

      heading("13.1 User File Page", HeadingLevel.HEADING_2),
      para("A comprehensive view of any employee's record, including:"),
      bulletItem("Personal details (name, email, role, employment type, pay category)"),
      bulletItem("Employment dates (start and end)"),
      bulletItem("Xero linking status"),
      bulletItem("Complete timesheet history"),
      bulletItem("Audit log entries for this user"),
      bulletItem("Current permissions"),

      heading("13.2 Employment Summary", HeadingLevel.HEADING_2),
      para("Aggregate statistics for an employee: total timesheets submitted, approved/rejected/pending counts, average weekly hours, total hours by period. Employees can view their own summary; admins can view anyone's."),

      // 14. TIMESHEET HISTORY
      heading("14. TIMESHEET HISTORY (Employee View)"),
      para("Employees can view their own past timesheets, organised by year and month. Each timesheet shows its status badge and can be expanded to see full details. Individual CSV and PDF downloads are available per timesheet."),
      para(""),
      para("A reminders section highlights missing, overdue, or rejected timesheets from the last 4 weeks."),

      // 15. EMPLOYEE EDIT RESPONSE
      heading("15. EMPLOYEE EDIT RESPONSE"),
      para("When an admin edits a timesheet, the employee receives a notification to review the changes:"),
      bulletItem("Accept: Status resets to 'Submitted', previous approval is cleared, and the foreman must re-approve"),
      bulletItem("Reject (with reason): Status reverts to 'Approved' with the original data restored"),

      // 16. SECURITY FEATURES
      heading("16. SECURITY FEATURES"),
      simpleTable(
        ["Feature", "Description"],
        [
          ["Duplicate Submission Prevention", "Cannot submit two timesheets for the same employee + week ending date"],
          ["Double-Click Guard", "10-second lock window prevents rapid duplicate submissions"],
          ["Access Control (IDOR Protection)", "Employees can only view their own timesheets; foremen see their assigned team; admins see all"],
          ["CSRF Protection", "Cross-site request forgery tokens on all data-changing actions"],
          ["Rate Limiting", "Limits on how many requests can be made per time period"],
          ["Security Headers", "Industry-standard security headers (content security policy, etc.)"],
          ["Role-Based Access", "Every action is checked against the user's role and permissions"],
          ["Sunday Enforcement", "Week ending dates validated as Sundays on both frontend and backend"],
        ]
      ),

      // 17. AUDIT LOGGING
      heading("17. AUDIT LOGGING"),
      para("Every significant action in the system is recorded in an audit log, including:"),
      simpleTable(
        ["Category", "Events Logged"],
        [
          ["Timesheet", "Created, draft saved, submitted, approved, rejected, edited, edit requested, edit approved, edit rejected, locked, unlocked"],
          ["User", "Created, updated, disabled, enabled, role changed"],
          ["Permission", "Granted, revoked"],
          ["Export", "CSV export, PDF export, payroll export"],
          ["Compliance", "Rule created, rule updated, violation flagged, violation acknowledged"],
          ["Reminder", "Sent, escalated, settings updated"],
          ["Other", "Declaration version created, job created/updated/disabled, role template applied, bulk approve/reject/lock"],
        ]
      ),
      para(""),
      para("Each log entry records: who performed the action, who was affected, which timesheet (if applicable), what changed (before/after values), IP address, browser info, and timestamp."),

      // 18. SEED DATA / TEST PACK
      heading("18. SEED DATA / TEST PACK"),
      para("A built-in function (accessible to Principal Admins only) creates test data for development and testing:"),
      simpleTable(
        ["Test User", "Role", "Details"],
        [
          ["PA_1", "Principal Admin", "Full system access"],
          ["AD_1", "Administrator", "Admin-level access"],
          ["FM_A", "Foreman", "Has TR_1 and AP_1 assigned to their team"],
          ["TR_1", "Tradesperson (Employee)", "$55/hr base rate"],
          ["AP_1", "Apprentice (Employee)", "$28/hr base rate"],
        ]
      ),
      para(""),
      para("Also creates a Default Test Policy (8h ordinary, 2h OT1 at 1.5x, remainder at 2.0x, 0.25 hour rounding) and pay profiles for TR_1 and AP_1."),

      // 19. EMAIL CONFIGURATION
      heading("19. EMAIL CONFIGURATION"),
      para("Email sending can be configured with one of the following providers: SMTP, SendGrid, Resend, or none (log-only mode where reminders are recorded but not actually sent)."),

      // 20. FILE ATTACHMENTS
      heading("20. FILE ATTACHMENTS"),
      para("Employees can attach files to their timesheet entries:"),
      bulletItem("Supported formats: PDF, JPG, JPEG, PNG, GIF, HEIC"),
      bulletItem("Maximum 10 files per timesheet"),
      bulletItem("Files are uploaded to secure cloud storage"),
      bulletItem("Displayed as a list with file type icons and remove buttons"),

      // 21. SIGNATURE CAPTURE
      heading("21. SIGNATURE CAPTURE"),
      para("On the review step, employees must provide a signature before submitting:"),
      bulletItem("Draw mode: canvas-based drawing pad where the employee signs with their finger or mouse"),
      bulletItem("Type mode: typed name rendered as a signature"),
      bulletItem("Signature data is stored with the timesheet record"),

      // 22. DATABASE TABLES
      heading("22. DATABASE TABLES"),
      para("The system uses the following database tables:"),
      simpleTable(
        ["Table", "Purpose"],
        [
          ["Sessions", "Login session persistence"],
          ["Users", "Employee records, roles, Xero links, employment details"],
          ["Permissions", "Per-user granular access permissions"],
          ["Audit Logs", "Complete action history"],
          ["Timesheets", "Weekly timesheet records with daily JSON entries"],
          ["Settings", "System configuration key/value pairs"],
          ["Xero Pay Item Mappings", "Links timesheet categories to Xero earnings rates"],
          ["Xero Export Logs", "Payroll export history"],
          ["Compliance Rules", "Break/overtime/shift length monitoring rules"],
          ["Compliance Violations", "Logged violations of compliance rules"],
          ["Admin Flags", "Issues needing admin attention"],
          ["Reminder Logs", "Record of sent reminders"],
          ["Reminder Schedules", "Multiple reminder schedule configurations"],
          ["Jobs", "Job file records (number, address, client, contact)"],
          ["Distance Cache", "Cached Google Maps distance calculations"],
          ["Role Templates", "Saved permission bundles"],
          ["Declaration Versions", "Versioned legal declaration text"],
          ["Overtime Policies", "Configurable overtime calculation rules"],
          ["Employee Pay Profiles", "Links employees to OT policies with base hourly rates"],
        ]
      ),

      // 23. PAGES & NAVIGATION
      heading("23. PAGES & NAVIGATION"),
      simpleTable(
        ["Page", "URL Path", "Who Can Access"],
        [
          ["Landing Page", "/", "Everyone (shows login button if not logged in)"],
          ["Timesheet Wizard", "/", "Logged-in employees (replaces landing page)"],
          ["Timesheet History", "/history", "All logged-in users (own history)"],
          ["Foreman Inbox", "/foreman", "Foremen only"],
          ["Admin Dashboard", "/admin", "Administrators and Principal Admins"],
          ["Principal Dashboard", "/principal", "Principal Admins only"],
          ["User File Browser", "/user-file", "Users with 'view_user_files' permission"],
        ]
      ),

    ],
  }],
});

const buffer = await Packer.toBuffer(doc);
fs.writeFileSync("Prestige_Plumbing_Timesheet_System_Specification.docx", buffer);
console.log("Word document created: Prestige_Plumbing_Timesheet_System_Specification.docx");

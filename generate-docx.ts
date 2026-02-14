import {
  Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell,
  WidthType, AlignmentType, BorderStyle, ShadingType, PageBreak,
  convertInchesToTwip, Header, Footer, PageNumber
} from 'docx';
import * as fs from 'fs';

const BLUE = "1a5276";
const DARK = "2c3e50";

function sectionHeading(text: string) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 400, after: 80 },
    children: [new TextRun({ text, bold: true, size: 28, color: BLUE, font: "Calibri" })]
  });
}

function separator() {
  return new Paragraph({
    spacing: { after: 120 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 1, color: "cccccc", space: 4 } },
    children: []
  });
}

function line(text: string, opts?: { bold?: boolean; indent?: boolean; subIndent?: boolean }) {
  return new Paragraph({
    spacing: { after: 60 },
    indent: opts?.subIndent ? { left: convertInchesToTwip(0.5) } : opts?.indent ? { left: convertInchesToTwip(0.25) } : undefined,
    children: [new TextRun({ text, bold: opts?.bold, size: 22, font: "Calibri" })]
  });
}

function bullet(text: string, indent = 0) {
  return new Paragraph({
    bullet: { level: indent },
    spacing: { after: 50 },
    children: [new TextRun({ text, size: 22, font: "Calibri" })]
  });
}

function subLabel(text: string) {
  return new Paragraph({
    spacing: { before: 120, after: 60 },
    indent: { left: convertInchesToTwip(0.15) },
    children: [new TextRun({ text, bold: true, size: 22, font: "Calibri", color: DARK })]
  });
}

function emptyLine() {
  return new Paragraph({ spacing: { after: 80 }, children: [] });
}

function pageBreak() {
  return new Paragraph({ children: [new PageBreak()] });
}

const doc = new Document({
  styles: {
    default: {
      document: { run: { font: "Calibri", size: 22 } },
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
      new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "PRESTIGE PLUMBING & DRAINS", bold: true, size: 52, color: BLUE, font: "Calibri" })] }),
      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 200 }, children: [new TextRun({ text: "TIMESHEET MANAGEMENT SYSTEM", size: 40, color: DARK, font: "Calibri" })] }),
      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 300 }, children: [new TextRun({ text: "COMPLETE FEATURE LIST", bold: true, size: 32, color: BLUE, font: "Calibri" })] }),
      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 600 }, children: [new TextRun({ text: "February 2026", size: 24, color: "666666" })] }),
      pageBreak(),

      // ===== 1. USER ROLES =====
      sectionHeading("1. USER ROLES"),
      separator(),
      bullet("Employee: Submit own timesheets, view own history, respond/Approval of admin edits (legally binding)"),
      bullet("Foreman: Submit own timesheets, view own history, Approve/reject assigned employees' timesheets"),
      bullet("Administrator: Submit own timesheets, view own history, Manage all timesheets, users, jobs, exports, compliance"),
      bullet("Principal Admin: Full system control including overrides, permissions, policies"),
      emptyLine(),

      // ===== 2. AUTHENTICATION =====
      sectionHeading("2. AUTHENTICATION"),
      separator(),
      bullet("Login (each user's account can be edited by admin if permission is allocated or by principal admin. E.g. hourly labour rate, Productivity allowance, Fuel allowance)"),
      bullet("Session stored in PostgreSQL database"),
      bullet("Role-based access control on every action"),
      emptyLine(),

      // ===== 3. TIMESHEET WIZARD =====
      sectionHeading("3. TIMESHEET WIZARD (Step-by-Step Form)"),
      separator(),
      bullet("Step 0: Employee name + week ending date (Sundays only, auto-snaps Sunday is our week ending date no matter what)"),
      bullet("Steps 1-7: One page per day (Monday through Sunday. Automatic 30min break is allocated to each working day and if 30min break isn't taken a reason is required why break has not been taken) Mandatory step to be filled out before commencing to next day"),
      bullet("Step 8: Review everything, attach files, sign, and submit"),
      bullet("Visual progress indicator showing current step"),
      bullet("Previous/Next navigation buttons"),
      bullet("Validation before moving to the next step"),
      emptyLine(),

      // ===== 4. DAILY ENTRY FIELDS =====
      sectionHeading("4. DAILY ENTRY FIELDS (each day)"),
      separator(),
      bullet("Leave type (None, Sick, Annual, RDO, Public Holiday, Leave Without Pay, Other)"),
      bullet("Start time"),
      bullet("Finish time"),
      bullet("Hours worked (auto-calculated) 30min Lunch is not paid for. E.g. 7am \u2013 3:30pm = 8.5hrs \u2013 30min Lunch Break = 8hrs Working hours"),
      bullet("Multiple jobs per day, each with:"),
      bullet("Job number (with auto-complete lookup from job database)", 1),
      bullet("Location/address (with Google Maps/Apple Maps address suggestions)", 1),
      bullet("Notes", 1),
      bullet("Distance calculation between addresses (auto calculated using maps most direct route from 1st job to second job and so on.) Note: kilometres are only tracked from first job to second job and so on. Kilometres are not tracked from home to work in the morning and from work to home in the afternoon"),
      bullet("Total kilometres automatically calculated for the day"),
      bullet("File attachments (receipts, photos, certificates can be uploaded)"),
      emptyLine(),

      // ===== 5. WEEKLY SUMMARY =====
      sectionHeading("5. WEEKLY SUMMARY"),
      separator(),
      bullet("Week reason (required if any day has leave)"),
      bullet("Week reason notes (required if reason is \"Other\")"),
      bullet("Comments"),
      bullet("Productivity notes (productivity notes can only be added and seen if the User/Employee gets paid a Productivity allowance. The Productivity allowance Section can only be seen by the user if the account has been edited by Admin to allow for productivity allowance.)"),
      bullet("Auto-calculated total hours"),
      bullet("Auto-calculated Standard hours (standard pay rate)"),
      bullet("Auto-calculated 1.5x hours (time and a half pay rate)"),
      line("Mon \u2013 Friday first 2 hours after 8 hours", { indent: true }),
      line("Saturday First 2 hours", { indent: true }),
      bullet("Auto-calculated 2x hours (Double time pay rate)"),
      line("Mon \u2013 Friday every hour after 10 hours", { indent: true }),
      line("Saturday every hour after First 2 hours", { indent: true }),
      line("Sunday Every Hour", { indent: true }),
      line("Public Holiday Every Hour", { indent: true }),
      bullet("Auto-calculated total kilometres"),
      bullet("Live overtime badges showing ordinary/OT1/OT2 breakdown"),
      emptyLine(),
      line("(Admin/Principal Admin can easily edit the Rates for each kilometre, Superannuation %, productivity, Hourly standard rate)", { bold: true }),
      emptyLine(),

      // ===== 6. SUBMISSION REQUIREMENTS =====
      sectionHeading("6. SUBMISSION REQUIREMENTS"),
      separator(),
      bullet("Employee declaration checkbox (legal text from active declaration version)"),
      bullet("Signature (draw with finger/mouse or type)"),
      bullet("All required fields completed"),
      bullet("Week ending date must be a Sunday (Restriction of Duplicate timesheets with same week ending dates by the user. Once weekly timesheet has been submitted user can only edit the timesheet prior to Admin approval. Once timesheet has been approved no more edits can be made.)"),
      emptyLine(),

      // ===== 7. SUBMISSION PROTECTIONS =====
      sectionHeading("7. SUBMISSION PROTECTIONS"),
      separator(),
      bullet("Duplicate prevention: Cannot submit two timesheets for the same week"),
      bullet("Double-click guard: 10-second lock prevents rapid duplicate clicks"),
      bullet("Sunday enforcement on both frontend and backend"),
      emptyLine(),

      // ===== 8. DRAFT AUTO-SAVE =====
      sectionHeading("8. DRAFT AUTO-SAVE"),
      separator(),
      bullet("Save timesheet as draft at any time"),
      bullet("Resume and edit drafts before submitting"),
      emptyLine(),

      // ===== 9. TIMESHEET STATUSES & WORKFLOW =====
      sectionHeading("9. TIMESHEET STATUSES & WORKFLOW"),
      separator(),
      bullet("Draft: Saved but not submitted"),
      bullet("Submitted: Awaiting review"),
      bullet("Foreman Approved: Foreman approved, awaiting admin"),
      bullet("Approved: Fully approved"),
      bullet("Rejected: Sent back with reason, employee can resubmit"),
      bullet("Pending Edit Approval: Admin made changes, awaiting employee acknowledgement"),
      bullet("Locked: Frozen for payroll, no further changes"),
      emptyLine(),
      line("Flow: Draft > Submitted > Foreman Approved > Approved > Locked", { bold: true }),
      line("At any stage it can be Rejected back to the employee."),
      emptyLine(),

      // ===== 10. ADMIN EDIT RE-APPROVAL CHAIN =====
      sectionHeading("10. ADMIN EDIT RE-APPROVAL CHAIN"),
      separator(),
      bullet("Admin edits an approved timesheet"),
      bullet("Status changes to \"Pending Edit Approval\""),
      bullet("Employee reviews and accepts or rejects the changes"),
      bullet("If accepted: resets to \"Submitted\" so foreman must re-approve"),
      bullet("If rejected: reverts to \"Approved\" with original data"),
      emptyLine(),

      // ===== 11. FOREMAN FEATURES =====
      sectionHeading("11. FOREMAN FEATURES"),
      separator(),
      bullet("Foreman inbox showing submitted timesheets from assigned employees (Users must enter the site supervisors name they were working with. Once the user submits the timesheet they are sent to admin and the foreman/supervisor for approval.)"),
      bullet("View full timesheet details (expandable daily entries)"),
      bullet("Approve timesheet (sets to \"Foreman Approved\", \"Admin Approved\")"),
      bullet("Reject timesheet (requires reason, sends back to employee) software alerts user via email and message if timesheet has been rejected"),
      bullet("List of assigned employees"),
      emptyLine(),

      // ===== 12. ADMIN DASHBOARD =====
      sectionHeading("12. ADMIN DASHBOARD"),
      separator(),
      subLabel("Tabs:"),
      bullet("Overview: Pending count, workforce stats, recent submissions"),
      bullet("Timesheets: All timesheets with filtering and actions"),
      bullet("Users: User list with role badges, enable/disable"),
      bullet("Jobs: Job file management (jobs can be added so when user is entering job/job address it automatically suggests the job and fills out the job details to save time.)"),
      bullet("Compliance: Active flags and violations"),
      emptyLine(),

      // ===== 13. ADMIN TIMESHEET ACTIONS =====
      sectionHeading("13. ADMIN TIMESHEET ACTIONS"),
      separator(),
      bullet("View all timesheets across all users"),
      bullet("View pending/approved timesheets"),
      bullet("Approve individual timesheet"),
      bullet("Reject individual timesheet (with reason, reason must be entered if timesheet is rejected)"),
      bullet("Edit timesheet (triggers re-approval chain to User, Admin, Foreman/supervisor)"),
      bullet("Lock timesheet for payroll"),
      bullet("Bulk approve multiple timesheets"),
      bullet("Bulk reject multiple timesheets"),
      bullet("Bulk lock multiple timesheets"),
      bullet("If edit introduces leave days, week reason is required"),
      emptyLine(),

      pageBreak(),

      // ===== 14. USER MANAGEMENT =====
      sectionHeading("14. USER MANAGEMENT (Admin)"),
      separator(),
      bullet("List all users"),
      bullet("Change user role (Principal only, Admin with permission)"),
      bullet("Enable/disable user accounts"),
      bullet("Assign employees to a foreman/Site Supervisor"),
      bullet("Set apprentice details"),
      bullet("View user file (requires permission)"),
      bullet("Edit User File e.g. Pay Rates, Allowances etc. (requires permission)"),
      emptyLine(),

      // ===== 15. JOB FILE MANAGEMENT =====
      sectionHeading("15. JOB FILE MANAGEMENT"),
      separator(),
      bullet("List all jobs"),
      bullet("Create job (number, address, client, contact, supervisor, notes)"),
      bullet("Edit job details"),
      bullet("Deactivate job"),
      bullet("Employees can search/lookup jobs when filling timesheets"),
      emptyLine(),

      // ===== 16. ADMIN FLAGS =====
      sectionHeading("16. ADMIN FLAGS"),
      separator(),
      bullet("Auto-created flags for issues needing attention:"),
      bullet("Missing foreman configuration", 1),
      bullet("Apprentice supervisor missing", 1),
      bullet("Apprentice hours mismatch supervisors timesheet hours", 1),
      bullet("Apprentice supervisor not found", 1),
      bullet("View and resolve flags"),
      bullet("If timesheets haven't been submitted the Submission Reminder Settings send alerts to the users that haven't submitted their weekly timesheet"),
      bullet("Reminders can be set to repeat a maximum amount of times"),
      bullet("Admin can set the reminders to be sent on selected days/times"),
      bullet("If timesheets are not received after alert attempts a High Importance message/alert is sent to Admin/Principal Admin to follow up in person"),
      bullet("Alerts are sent to the admin/admins/foreman with the permission to approve timesheets once timesheets are submitted for approval"),
      emptyLine(),

      // ===== 17. WORKFORCE SUMMARY =====
      sectionHeading("17. WORKFORCE SUMMARY"),
      separator(),
      bullet("Total employees, active count"),
      bullet("Submissions this week/month"),
      bullet("Pending approvals count"),
      bullet("Average hours per employee"),
      emptyLine(),

      // ===== 18. PRINCIPAL ADMIN - FORCE ACTIONS =====
      sectionHeading("18. PRINCIPAL ADMIN - FORCE ACTIONS"),
      separator(),
      bullet("Force approve (bypass normal workflow)"),
      bullet("Force unlock (unlock a locked timesheet)"),
      bullet("Override (directly set any field or status)"),
      emptyLine(),

      // ===== 19. PERMISSIONS SYSTEM =====
      sectionHeading("19. PERMISSIONS SYSTEM (Principal Only)"),
      separator(),
      bullet("Grant or revoke individual permissions per user"),
      bullet("Apply role templates (saved bundles of permissions)"),
      emptyLine(),
      subLabel("Available permissions:"),
      emptyLine(),
      subLabel("Account & Access:"),
      bullet("Create users"),
      bullet("Disable users"),
      bullet("Reset passwords"),
      bullet("Edit/reset accounts"),
      bullet("Change user roles"),
      bullet("Set employment dates"),
      emptyLine(),
      subLabel("Timesheet:"),
      bullet("Submit timesheets"),
      bullet("Edit own timesheets"),
      bullet("Edit submitted timesheets"),
      bullet("Edit approved timesheets"),
      bullet("Approve timesheets"),
      bullet("Reject timesheets"),
      bullet("Lock timesheets"),
      emptyLine(),
      subLabel("Legal / Approval:"),
      bullet("Bypass user approval"),
      bullet("View audit logs"),
      bullet("Export audit logs"),
      emptyLine(),
      subLabel("Export & Distribution:"),
      bullet("Export timesheets (CSV)"),
      bullet("Export timesheets (PDF)"),
      bullet("Export payroll (CSV)"),
      emptyLine(),
      subLabel("Admin:"),
      bullet("Manage compliance rules"),
      bullet("View admin flags"),
      bullet("Resolve admin flags"),
      bullet("Manage declarations"),
      bullet("Manage Xero integration"),
      bullet("View user files"),
      bullet("Manage jobs"),
      emptyLine(),

      pageBreak(),

      // ===== 20. ROLE TEMPLATES =====
      sectionHeading("20. ROLE TEMPLATES"),
      separator(),
      bullet("Create saved bundles of permissions"),
      bullet("Edit and delete templates"),
      bullet("Apply a template to a user in one click"),
      emptyLine(),

      // ===== 21. DECLARATION VERSIONING =====
      sectionHeading("21. DECLARATION VERSIONING"),
      separator(),
      bullet("Legal text employees must agree to when submitting"),
      bullet("Principal can update the wording"),
      bullet("New version created each time (old versions preserved)"),
      emptyLine(),

      // ===== 22. REMINDER SYSTEM =====
      sectionHeading("22. REMINDER SYSTEM"),
      separator(),
      bullet("Multiple independent reminder schedules"),
      bullet("Each schedule has: name, days of week, time, timezone (default Australia/Sydney)"),
      bullet("Target: all employees or specific users"),
      bullet("Escalation option (escalate to admin if no response)"),
      bullet("Template types: Standard, Strict, Payroll"),
      bullet("Start/stop/run scheduler manually"),
      bullet("View sent reminder history"),
      bullet("Email providers: SMTP, SendGrid, Resend, or none (log only)"),
      emptyLine(),

      // ===== 23. COMPLIANCE RULES =====
      sectionHeading("23. COMPLIANCE RULES"),
      separator(),
      bullet("Rule types: break time, overtime daily, overtime weekly, shift length, long shift no break"),
      bullet("Each rule has: name, description, threshold (hours), action (flag/warn/block)"),
      bullet("Enable/disable rules"),
      bullet("Violations logged and can be acknowledged by admins"),
      bullet("Timesheets cannot break the rules. E.g. If overtime is capped at 1hr per week users aren't allowed to enter more than 1 hour overtime for the week. If the employee does break this rule then the overtime must be entered into the comments and only admin can edit the timesheets to incorporate the weekly overtime worked. This will ensure that admin can control the number of hours employees are working."),
      bullet("If rules are made every user is alerted about the rule via Email and message"),
      emptyLine(),

      // ===== 24. OVERTIME RULES ENGINE =====
      sectionHeading("24. OVERTIME RULES ENGINE"),
      separator(),
      subLabel("Overtime Policies:"),
      bullet("Policy name"),
      bullet("Ordinary daily hours (default 8)"),
      bullet("OT Band 1 hours (default 2)"),
      bullet("OT Band 1 multiplier (default 1.5x)"),
      bullet("OT Band 2 multiplier (default 2.0x)"),
      bullet("Minimum shift hours (optional)"),
      bullet("Rounding increment (default 0.25)"),
      bullet("Applies by: daily or weekly"),
      bullet("Effective from date"),
      bullet("Policy notes"),
      emptyLine(),
      subLabel("Employee Pay Profiles:"),
      bullet("Links an employee to an overtime policy"),
      bullet("Sets their base hourly rate (e.g. $55/hr)"),
      bullet("Award tag and agreement tag"),
      bullet("Effective from/to dates"),
      emptyLine(),
      subLabel("How Overtime Calculation Works:"),
      bullet("If hours below minimum shift, bump up to minimum"),
      bullet("Round hours to nearest increment (e.g. 0.25)"),
      bullet("First 8 hours = ordinary rate"),
      bullet("Next 2 hours = base rate x 1.5 (OT Band 1)"),
      bullet("Everything beyond = base rate x 2.0 (OT Band 2)"),
      bullet("Weekly totals = sum of all 7 daily breakdowns"),
      emptyLine(),
      subLabel("Live OT Badges:"),
      bullet("Show ordinary/OT1/OT2 breakdown in real time as hours are entered"),
      emptyLine(),
      subLabel("Policy Snapshots:"),
      bullet("OT policy settings saved with each submitted timesheet for historical accuracy"),
      emptyLine(),

      pageBreak(),

      // ===== 25. EXPORT FEATURES =====
      sectionHeading("25. EXPORT FEATURES"),
      separator(),
      subLabel("Individual Export:"),
      bullet("CSV: header info + daily rows + OT breakdown"),
      bullet("PDF: formatted with all details, declaration, timestamps"),
      emptyLine(),
      subLabel("Bulk Export (Admin):"),
      bullet("Payroll CSV: multi-employee with OT breakdown columns"),
      bullet("Combined PDF: one page per timesheet"),
      bullet("Default to Approved-only (can override)"),
      emptyLine(),
      subLabel("Payroll CSV columns:"),
      bullet("Employee name, week ending, status"),
      bullet("Daily hours (Mon-Sun)"),
      bullet("Total hours"),
      bullet("Ordinary hours, OT1 hours, OT1 pay, OT2 hours, OT2 pay, total pay"),
      bullet("Policy name, approved by, approved at, comments"),
      emptyLine(),
      subLabel("Audit Log Export:"),
      bullet("CSV format with optional date range filtering"),
      emptyLine(),

      // ===== 26. XERO INTEGRATION =====
      sectionHeading("26. XERO INTEGRATION"),
      separator(),
      bullet("Link employees to Xero employee IDs"),
      bullet("Map timesheet categories to Xero earnings rates"),
      bullet("Check payroll readiness"),
      bullet("Export approved timesheets to Xero format"),
      bullet("View export history"),
      emptyLine(),

      // ===== 27. DISTANCE & TRAVEL =====
      sectionHeading("27. DISTANCE & TRAVEL"),
      separator(),
      bullet("Calculate distance between addresses using Google Maps/Apple Maps"),
      bullet("Returns kilometres and estimated travel time"),
      bullet("Results cached to avoid repeat API calls"),
      emptyLine(),

      // ===== 28. USER FILE & EMPLOYMENT HISTORY =====
      sectionHeading("28. USER FILE & EMPLOYMENT HISTORY"),
      separator(),
      bullet("View any employee's complete record:"),
      bullet("Personal details, role, employment type, pay category", 1),
      bullet("Employment dates", 1),
      bullet("Xero linking status", 1),
      bullet("Timesheet history", 1),
      bullet("Audit log entries", 1),
      bullet("Current permissions", 1),
      bullet("Employment summary with aggregate statistics"),
      emptyLine(),

      // ===== 29. TIMESHEET HISTORY =====
      sectionHeading("29. TIMESHEET HISTORY (Employee View)"),
      separator(),
      bullet("View own past timesheets grouped by year and month"),
      bullet("Status badges on each timesheet"),
      bullet("Expand to see full details"),
      bullet("Download individual CSV or PDF"),
      bullet("Reminders for missing/overdue/rejected timesheets (last 4 weeks)"),
      emptyLine(),

      // ===== 30. SECURITY =====
      sectionHeading("30. SECURITY"),
      separator(),
      bullet("Duplicate submission prevention"),
      bullet("Double-click guard (10-second lock)"),
      bullet("Access control (employees see own only, foremen see team, admins see all)"),
      bullet("CSRF protection on all data-changing actions"),
      bullet("Rate limiting on API requests"),
      bullet("Security headers (Helmet)"),
      bullet("Role-based access checks on every action"),
      bullet("Sunday-only week ending dates enforced frontend and backend"),
      emptyLine(),

      pageBreak(),

      // ===== 31. AUDIT LOGGING =====
      sectionHeading("31. AUDIT LOGGING"),
      separator(),
      line("Every action is recorded:", { bold: true }),
      bullet("Timesheet: created, saved, submitted, approved, rejected, edited, locked, unlocked"),
      bullet("User: created, updated, disabled, enabled, role changed"),
      bullet("Permission: granted, revoked"),
      bullet("Export: CSV, PDF, payroll"),
      bullet("Compliance: rule created/updated, violation flagged/acknowledged"),
      bullet("Reminder: sent, escalated, settings updated"),
      bullet("Other: declaration created, job created/updated/disabled, template applied, bulk actions"),
      emptyLine(),
      line("Each entry records: who, what, when, what changed, IP address, browser info", { bold: true }),
      emptyLine(),

      // ===== 32. FILE ATTACHMENTS =====
      sectionHeading("32. FILE ATTACHMENTS"),
      separator(),
      bullet("Upload receipts, photos, certificates"),
      bullet("Supported: PDF, JPG, JPEG, PNG, GIF, HEIC"),
      bullet("Maximum 10 files per timesheet"),
      bullet("Stored in secure cloud storage"),
      bullet("Comments must be made below each attachment describing the reason for attaching the file"),
      emptyLine(),

      // ===== 33. SIGNATURE CAPTURE =====
      sectionHeading("33. SIGNATURE CAPTURE"),
      separator(),
      bullet("Draw mode (finger/mouse on canvas)"),
      bullet("Type mode (typed name as signature)"),
      bullet("Required for submission"),
      emptyLine(),

      // ===== 34. AUTO WEEKEND RECOGNITION =====
      sectionHeading("34. AUTO WEEKEND RECOGNITION"),
      separator(),
      bullet("Saturday and Sunday automatically default to \"not worked\" (0 hours, no jobs)"),
      bullet("\"Worked this day?\" toggle switch for weekend days"),
      bullet("When toggled ON: full entry fields appear (start, finish, lunch, hours, jobs, leave)"),
      bullet("When toggled OFF: hours locked to 0, rest message displayed"),
      bullet("Visual \"Weekend\" badge on Saturday/Sunday"),
      bullet("Optional notes field for non-worked weekend days"),
      bullet("Backend enforces: if not worked, hours forced to 0; if worked, hours must be > 0"),
      emptyLine(),

      // ===== 35. USER PROFILE DASHBOARD (Admin View) =====
      sectionHeading("35. USER PROFILE DASHBOARD (Admin View)"),
      separator(),
      subLabel("Summary Tiles:"),
      bullet("User info: email, employment type, start date, pay rate, policy name"),
      bullet("Work totals: total hours, submissions, km, open flags"),
      bullet("Overtime breakdown: ordinary hours, OT1 at 1.5x, OT2 at 2.0x"),
      emptyLine(),
      subLabel("Leave Breakdown:"),
      bullet("Colour-coded cards with progress bars for 6 leave types (annual, sick, RDO, personal, unpaid, public holiday)"),
      emptyLine(),
      subLabel("Charts:"),
      bullet("Leave Chart: Stacked bar chart showing leave breakdown by month"),
      bullet("Overtime Chart: Grouped bar chart showing ordinary/OT1/OT2 hours by week"),
      emptyLine(),
      subLabel("Work Patterns:"),
      bullet("Average weekly hours, weeks with OT, average km/week, rejection count"),
      emptyLine(),
      subLabel("Activity Timeline:"),
      bullet("Dynamically generated from audit logs and timesheet data"),
      bullet("Category filtering: leave, overtime, admin, compliance, reminders, submissions, approvals"),
      bullet("Severity indicators: INFO, WARN, HIGH"),
      emptyLine(),
      subLabel("Range Selector:"),
      bullet("Financial Year, Last 12 Months, Year to Date"),
      emptyLine(),

      // ===== 36. DATABASE TABLES =====
      sectionHeading("36. DATABASE TABLES"),
      separator(),
      bullet("Sessions (login persistence)"),
      bullet("Users (employee records, roles, Xero links)"),
      bullet("Permissions (per-user access)"),
      bullet("Audit Logs (action history)"),
      bullet("Timesheets (weekly records with daily entries)"),
      bullet("Settings (system config)"),
      bullet("Xero Pay Item Mappings"),
      bullet("Xero Export Logs"),
      bullet("Compliance Rules"),
      bullet("Compliance Violations"),
      bullet("Admin Flags"),
      bullet("Reminder Logs"),
      bullet("Reminder Schedules"),
      bullet("Reminder Settings"),
      bullet("Submission Reminders"),
      bullet("Jobs (job file records)"),
      bullet("Distance Cache"),
      bullet("Role Templates"),
      bullet("Declaration Versions"),
      bullet("Overtime Policies"),
      bullet("Employee Pay Profiles"),
      emptyLine(),

      // ===== 37. SEED DATA / TEST PACK =====
      sectionHeading("37. SEED DATA / TEST PACK"),
      separator(),
      line("Creates test users:", { bold: true }),
      bullet("PA_1: Principal Admin"),
      bullet("AD_1: Administrator"),
      bullet("FM_A: Foreman/Site Supervisor (has TR_1 and AP_1 assigned)"),
      bullet("TR_1: Tradesperson at $55/hr"),
      bullet("AP_1: Apprentice at $28/hr"),
      bullet("Default Test Policy: 8h ordinary, 2h OT1 at 1.5x, remainder at 2.0x, 0.25 rounding"),
      emptyLine(),

      // ===== 38. PAGES =====
      sectionHeading("38. PAGES"),
      separator(),
      bullet("Landing page (login button if not logged in)"),
      bullet("Timesheet wizard (main form for employees)"),
      bullet("Timesheet history (/history)"),
      bullet("Foreman/site supervisor inbox (/foreman)"),
      bullet("Admin dashboard (/admin)"),
      bullet("Principal dashboard (/principal)"),
      bullet("User profile dashboard (/admin/users/:userId)"),
      emptyLine(),

      // FOOTER
      new Paragraph({ spacing: { before: 600 } }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: "\u2014 End of Document \u2014", italics: true, color: "999999", size: 20 })]
      }),
    ],
  }]
});

Packer.toBuffer(doc).then((buffer) => {
  fs.writeFileSync('Prestige_Plumbing_Feature_Breakdown.docx', buffer);
  console.log('Word document created: Prestige_Plumbing_Feature_Breakdown.docx');
  console.log(`File size: ${(buffer.length / 1024).toFixed(1)} KB`);
});

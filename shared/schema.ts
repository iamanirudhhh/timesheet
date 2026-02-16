import { sql } from 'drizzle-orm';
import {
  index,
  jsonb,
  pgTable,
  timestamp,
  varchar,
  text,
  integer,
  decimal,
  real,
  date,
  boolean,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { relations } from "drizzle-orm";

// User roles enum
export const USER_ROLES = {
  USER: 0,        // Employee / Worker
  ADMIN: 1,       // Administrator (Office / Payroll / Manager)
  PRINCIPAL: 2,   // Principal Administrator (Company Owner / Director)
} as const;

export type UserRole = typeof USER_ROLES[keyof typeof USER_ROLES];

// Session storage table - Required for Replit Auth
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

// User storage table - Required for Replit Auth
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").unique(),
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  profileImageUrl: varchar("profile_image_url"),
  role: integer("role").default(0).notNull(), // 0 = user, 1 = admin, 2 = principal
  isAdmin: integer("is_admin").default(0).notNull(), // Legacy: 0 = employee, 1+ = admin (kept for backwards compatibility)
  employmentStartDate: date("employment_start_date"),
  employmentEndDate: date("employment_end_date"),
  isActive: boolean("is_active").default(true).notNull(),
  employmentType: varchar("employment_type"), // FT / PT / Casual / Apprentice
  payCategory: varchar("pay_category"), // award / custom
  xeroEmployeeId: varchar("xero_employee_id"), // Linked Xero Employee ID
  xeroLinkedAt: timestamp("xero_linked_at"),
  xeroLinkedBy: varchar("xero_linked_by"),
  productivityEnabled: boolean("productivity_enabled").default(false).notNull(),
  foremanUserId: varchar("foreman_user_id"),
  isApprentice: boolean("is_apprentice").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type UpsertUser = typeof users.$inferInsert;
export type User = typeof users.$inferSelect;

// Permissions table - stores individual permissions for users
export const permissions = pgTable("permissions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  permission: varchar("permission").notNull(), // permission key
  granted: boolean("granted").default(true).notNull(),
  grantedBy: varchar("granted_by").references(() => users.id),
  grantedAt: timestamp("granted_at").defaultNow(),
});

export type Permission = typeof permissions.$inferSelect;
export type InsertPermission = typeof permissions.$inferInsert;

// Permission keys - all available permissions
export const PERMISSION_KEYS = {
  // Account & Access
  CREATE_USERS: 'create_users',
  DISABLE_USERS: 'disable_users',
  RESET_PASSWORDS: 'reset_passwords',
  CHANGE_USER_ROLES: 'change_user_roles',
  SET_EMPLOYMENT_DATES: 'set_employment_dates',
  
  // Timesheet
  SUBMIT_TIMESHEETS: 'submit_timesheets',
  EDIT_OWN_TIMESHEETS: 'edit_own_timesheets',
  EDIT_SUBMITTED_TIMESHEETS: 'edit_submitted_timesheets',
  EDIT_APPROVED_TIMESHEETS: 'edit_approved_timesheets',
  APPROVE_TIMESHEETS: 'approve_timesheets',
  REJECT_TIMESHEETS: 'reject_timesheets',
  LOCK_TIMESHEETS: 'lock_timesheets',
  
  // Legal / Approval
  BYPASS_USER_APPROVAL: 'bypass_user_approval',
  VIEW_AUDIT_LOGS: 'view_audit_logs',
  EXPORT_AUDIT_LOGS: 'export_audit_logs',
  
  // Export & Distribution
  EXPORT_TIMESHEETS: 'export_timesheets',
  EMAIL_TIMESHEETS: 'email_timesheets',
  SET_EMAIL_RECIPIENTS: 'set_email_recipients',
  
  // Reporting
  VIEW_LEAVE_BALANCES: 'view_leave_balances',
  VIEW_OVERTIME_TOTALS: 'view_overtime_totals',
  VIEW_ATTENDANCE_SUMMARIES: 'view_attendance_summaries',
  VIEW_ALL_TIMESHEETS: 'view_all_timesheets',
  
  // User Files
  VIEW_USER_FILES: 'view_user_files',

  // Overtime Policy
  OVERTIME_POLICY_VIEW: 'overtime_policy_view',
  OVERTIME_POLICY_EDIT: 'overtime_policy_edit',
  OVERTIME_POLICY_ASSIGN: 'overtime_policy_assign',

  // Payroll Export
  PAYROLL_EXPORT_VIEW: 'payroll_export_view',
  PAYROLL_EXPORT_RUN: 'payroll_export_run',

  // User Profile
  VIEW_USER_PROFILE: 'view_user_profile',
  VIEW_USER_ACTIVITY_FEED: 'view_user_activity_feed',
  VIEW_USER_PAY_SUMMARY: 'view_user_pay_summary',
} as const;

export type PermissionKey = typeof PERMISSION_KEYS[keyof typeof PERMISSION_KEYS];

// Audit logs table - tracks all important actions
export const auditLogs = pgTable("audit_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id), // User who performed action
  targetUserId: varchar("target_user_id").references(() => users.id), // User affected (if applicable)
  timesheetId: varchar("timesheet_id").references(() => timesheets.id), // Timesheet affected (if applicable)
  action: varchar("action").notNull(), // Action type (submit, approve, edit, etc.)
  details: jsonb("details"), // Additional details about the action
  previousValue: jsonb("previous_value"), // Value before change (for edits)
  newValue: jsonb("new_value"), // Value after change (for edits)
  ipAddress: varchar("ip_address"),
  userAgent: text("user_agent"),
  createdAt: timestamp("created_at").defaultNow(),
});

export type AuditLog = typeof auditLogs.$inferSelect;
export type InsertAuditLog = typeof auditLogs.$inferInsert;

// Audit action types
export const AUDIT_ACTIONS = {
  // Timesheet actions
  TIMESHEET_CREATED: 'timesheet_created',
  TIMESHEET_DRAFT_SAVED: 'timesheet_draft_saved',
  TIMESHEET_SUBMITTED: 'timesheet_submitted',
  TIMESHEET_APPROVED: 'timesheet_approved',
  TIMESHEET_REJECTED: 'timesheet_rejected',
  TIMESHEET_EDITED: 'timesheet_edited',
  TIMESHEET_EDIT_REQUESTED: 'timesheet_edit_requested',
  TIMESHEET_EDIT_APPROVED: 'timesheet_edit_approved',
  TIMESHEET_EDIT_REJECTED: 'timesheet_edit_rejected',
  TIMESHEET_LOCKED: 'timesheet_locked',
  TIMESHEET_UNLOCKED: 'timesheet_unlocked',
  
  // User actions
  USER_CREATED: 'user_created',
  USER_UPDATED: 'user_updated',
  USER_DISABLED: 'user_disabled',
  USER_ENABLED: 'user_enabled',
  USER_ROLE_CHANGED: 'user_role_changed',
  
  // Permission actions
  PERMISSION_GRANTED: 'permission_granted',
  PERMISSION_REVOKED: 'permission_revoked',
  
  // Auth actions
  USER_LOGIN: 'user_login',
  USER_LOGOUT: 'user_logout',
  
  // Export actions
  TIMESHEET_EXPORTED: 'timesheet_exported',
  TIMESHEET_EMAILED: 'timesheet_emailed',
  
  // Xero integration actions
  XERO_EMPLOYEE_LINKED: 'xero_employee_linked',
  XERO_EMPLOYEE_UNLINKED: 'xero_employee_unlinked',
  XERO_PAY_ITEM_MAPPED: 'xero_pay_item_mapped',
  XERO_PAY_ITEM_UNMAPPED: 'xero_pay_item_unmapped',
  XERO_PAYROLL_EXPORTED: 'xero_payroll_exported',
  XERO_EXPORT_FAILED: 'xero_export_failed',
  
  // Foreman approval actions
  TIMESHEET_FOREMAN_APPROVED: 'timesheet_foreman_approved',
  TIMESHEET_FOREMAN_REJECTED: 'timesheet_foreman_rejected',
  
  // Admin flag actions
  ADMIN_FLAG_CREATED: 'admin_flag_created',
  ADMIN_FLAG_RESOLVED: 'admin_flag_resolved',
  
  // Principal override actions
  PRINCIPAL_FORCE_APPROVE: 'principal_force_approve',
  PRINCIPAL_FORCE_UNLOCK: 'principal_force_unlock',
  PRINCIPAL_USER_RESET: 'principal_user_reset',

  // Overtime policy actions
  OVERTIME_POLICY_CREATED: 'overtime_policy_created',
  OVERTIME_POLICY_UPDATED: 'overtime_policy_updated',
  OVERTIME_POLICY_DELETED: 'overtime_policy_deleted',
  OVERTIME_POLICY_ASSIGNED: 'overtime_policy_assigned',
  OVERTIME_POLICY_UNASSIGNED: 'overtime_policy_unassigned',
} as const;

// Settings table for admin configuration
export const settings = pgTable("settings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  key: varchar("key").unique().notNull(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type InsertSettings = typeof settings.$inferInsert;
export type Settings = typeof settings.$inferSelect;

// Xero Pay Item Mappings - maps timesheet categories to Xero earnings rates
export const xeroPayItemMappings = pgTable("xero_pay_item_mappings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  timesheetCategory: varchar("timesheet_category").notNull().unique(), // e.g., 'ordinary_hours', 'overtime_1_5x', 'sick_leave'
  xeroEarningsRateId: varchar("xero_earnings_rate_id"), // Xero earnings rate ID
  xeroEarningsRateName: varchar("xero_earnings_rate_name"), // Human readable name
  isActive: boolean("is_active").default(true).notNull(),
  createdBy: varchar("created_by").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type XeroPayItemMapping = typeof xeroPayItemMappings.$inferSelect;
export type InsertXeroPayItemMapping = typeof xeroPayItemMappings.$inferInsert;

// Xero Export Logs - tracks all exports to Xero for audit purposes
export const xeroExportLogs = pgTable("xero_export_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  exportType: varchar("export_type").notNull(), // 'single' or 'batch'
  exportFormat: varchar("export_format").notNull(), // 'csv' or 'api'
  payPeriodStart: date("pay_period_start").notNull(),
  payPeriodEnd: date("pay_period_end").notNull(),
  timesheetIds: jsonb("timesheet_ids").notNull(), // Array of timesheet IDs included
  employeeIds: jsonb("employee_ids").notNull(), // Array of employee IDs included
  totalOrdinaryHours: decimal("total_ordinary_hours", { precision: 10, scale: 2 }),
  totalOvertimeHours: decimal("total_overtime_hours", { precision: 10, scale: 2 }),
  totalLeaveHours: decimal("total_leave_hours", { precision: 10, scale: 2 }),
  exportedBy: varchar("exported_by").notNull().references(() => users.id),
  exportedAt: timestamp("exported_at").defaultNow(),
  xeroPayRunId: varchar("xero_pay_run_id"), // Xero Pay Run ID when available
  status: varchar("status").default("completed").notNull(), // 'completed', 'failed', 'pending'
  errorMessage: text("error_message"),
  ipAddress: varchar("ip_address"),
  userAgent: text("user_agent"),
});

export type XeroExportLog = typeof xeroExportLogs.$inferSelect;
export type InsertXeroExportLog = typeof xeroExportLogs.$inferInsert;

// Xero timesheet categories for mapping
export const XERO_TIMESHEET_CATEGORIES = {
  ORDINARY_HOURS: 'ordinary_hours',
  OVERTIME_1_5X: 'overtime_1_5x',
  OVERTIME_2X: 'overtime_2x',
  SATURDAY: 'saturday',
  SUNDAY: 'sunday',
  PUBLIC_HOLIDAY: 'public_holiday',
  ANNUAL_LEAVE: 'annual_leave',
  SICK_LEAVE: 'sick_leave',
  PERSONAL_LEAVE: 'personal_leave',
  RDO: 'rdo',
  WORKERS_COMP: 'workers_comp',
  INJURY_LEAVE: 'injury_leave',
  TRAVEL_ALLOWANCE: 'travel_allowance',
  SITE_ALLOWANCE: 'site_allowance',
  TOOL_ALLOWANCE: 'tool_allowance',
} as const;

export type XeroTimesheetCategory = typeof XERO_TIMESHEET_CATEGORIES[keyof typeof XERO_TIMESHEET_CATEGORIES];

// Timesheets table
export const timesheets = pgTable("timesheets", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  employeeName: varchar("employee_name").notNull(),
  weekEnding: date("week_ending").notNull(),
  
  // Daily entries - stored as JSON for flexibility
  monday: jsonb("monday"),
  tuesday: jsonb("tuesday"),
  wednesday: jsonb("wednesday"),
  thursday: jsonb("thursday"),
  friday: jsonb("friday"),
  saturday: jsonb("saturday"),
  sunday: jsonb("sunday"),
  
  // Office use totals
  totalHours: decimal("total_hours", { precision: 5, scale: 2 }),
  overtimeR1: decimal("overtime_r1", { precision: 5, scale: 2 }),
  overtimeR2: decimal("overtime_r2", { precision: 5, scale: 2 }),
  sickLeave: decimal("sick_leave", { precision: 5, scale: 2 }),
  rdo: decimal("rdo", { precision: 5, scale: 2 }),
  annualLeave: decimal("annual_leave", { precision: 5, scale: 2 }),
  
  // Bottom fields
  productivity: text("productivity"),
  totalKilometers: decimal("total_kilometers", { precision: 7, scale: 2 }),
  
  // Signatures
  employeeSignature: text("employee_signature"),
  foremanSignature: text("foreman_signature"),
  signatureDate: date("signature_date"),
  signedByUserId: varchar("signed_by_user_id").references(() => users.id),
  signedAt: timestamp("signed_at"),
  
  // Weekly completion reason (required when any day has non-standard leave)
  weekReason: varchar("week_reason"), // sick_leave, annual_leave, rdo, public_holiday, compassionate_leave, unpaid_leave, tafe_training, workers_comp, other
  weekReasonNotes: text("week_reason_notes"), // required when weekReason is 'other'
  
  // Comments
  comments: text("comments"),
  
  // Attachments (receipts, doctor's certificates, etc.)
  attachments: jsonb("attachments"), // Array of { name, path, type, uploadedAt }
  
  // Status and workflow fields
  status: varchar("status").default("draft").notNull(), // draft, submitted, pending_approval, approved, rejected, pending_edit_approval, locked
  
  // Submission tracking
  submittedAt: timestamp("submitted_at"),
  submittedIpAddress: varchar("submitted_ip_address"),
  submittedUserAgent: text("submitted_user_agent"),
  employeeDeclaration: boolean("employee_declaration").default(false), // "I declare this timesheet is true and correct"
  
  // Foreman approval tracking
  foremanApprovedBy: varchar("foreman_approved_by").references(() => users.id),
  foremanApprovedAt: timestamp("foreman_approved_at"),
  foremanRejectedBy: varchar("foreman_rejected_by").references(() => users.id),
  foremanRejectedAt: timestamp("foreman_rejected_at"),
  foremanRejectionReason: text("foreman_rejection_reason"),
  
  // Admin approval tracking
  approvedBy: varchar("approved_by").references(() => users.id),
  approvedAt: timestamp("approved_at"),
  rejectedBy: varchar("rejected_by").references(() => users.id),
  rejectedAt: timestamp("rejected_at"),
  rejectionReason: text("rejection_reason"),
  
  // Edit approval workflow
  pendingEditBy: varchar("pending_edit_by").references(() => users.id), // Admin who made the edit
  pendingEditAt: timestamp("pending_edit_at"),
  pendingEditData: jsonb("pending_edit_data"), // The proposed changes
  pendingEditReason: text("pending_edit_reason"),
  editApprovedBy: varchar("edit_approved_by").references(() => users.id), // User who approved the edit
  editApprovedAt: timestamp("edit_approved_at"),
  
  // Original data preservation (for edits)
  originalData: jsonb("original_data"), // Snapshot of original submission
  editHistory: jsonb("edit_history"), // Array of { editedBy, editedAt, changes, approvedBy, approvedAt }
  
  // Locking
  isLocked: boolean("is_locked").default(false),
  lockedBy: varchar("locked_by").references(() => users.id),
  lockedAt: timestamp("locked_at"),
  
  // Payroll export tracking
  payrollExportedAt: timestamp("payroll_exported_at"),
  payrollExportedBy: varchar("payroll_exported_by").references(() => users.id),
  payrollExportId: varchar("payroll_export_id"), // Reference to xeroExportLogs.id
  payrollStatus: varchar("payroll_status"), // 'pending', 'exported', 'paid'

  // Overtime policy snapshot (stored at submission for historical reproducibility)
  overtimePolicyId: varchar("overtime_policy_id"),
  overtimePolicySnapshot: jsonb("overtime_policy_snapshot"), // Full policy config at time of submission
  payBreakdown: jsonb("pay_breakdown"), // Calculated pay breakdown at submission
  
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Timesheet status constants
export const TIMESHEET_STATUS = {
  DRAFT: 'draft',
  SUBMITTED: 'submitted',
  PENDING_APPROVAL: 'pending_approval',
  FOREMAN_APPROVED: 'foreman_approved',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  PENDING_EDIT_APPROVAL: 'pending_edit_approval',
  LOCKED: 'locked',
} as const;

export type TimesheetStatus = typeof TIMESHEET_STATUS[keyof typeof TIMESHEET_STATUS];

// Job entry type (for multiple jobs per day)
export const jobEntrySchema = z.object({
  jobNo: z.string().optional(),
  location: z.string().optional(), // Address or location name
  kilometers: z.number().optional(), // Distance to this job
});

export type JobEntry = z.infer<typeof jobEntrySchema>;

// Day type enum - unified classification for each day (single source of truth)
export const DAY_TYPE = {
  WORKDAY: 'workday',
  WEEKEND: 'weekend',
  PUBLIC_HOLIDAY: 'public_holiday',
  COMPANY_HOLIDAY: 'company_holiday',
  SICK_LEAVE: 'sick_leave',
  ANNUAL_LEAVE: 'annual_leave',
  RDO: 'rdo',
  LWOP: 'lwop',
} as const;

export type DayType = typeof DAY_TYPE[keyof typeof DAY_TYPE];

export const DAY_TYPE_VALUES = Object.values(DAY_TYPE) as [string, ...string[]];

export const DAY_TYPE_LABELS: Record<string, string> = {
  workday: 'Workday',
  weekend: 'Weekend (Worked)',
  public_holiday: 'Public Holiday',
  company_holiday: 'Company Holiday',
  sick_leave: 'Sick Leave',
  annual_leave: 'Annual Leave',
  rdo: 'RDO',
  lwop: 'Leave Without Pay',
};

export const HOLIDAY_TYPE = {
  PUBLIC_HOLIDAY: 'PUBLIC_HOLIDAY',
  COMPANY_HOLIDAY: 'COMPANY_HOLIDAY',
} as const;

export type HolidayType = typeof HOLIDAY_TYPE[keyof typeof HOLIDAY_TYPE];

export const HOLIDAY_TYPE_VALUES = Object.values(HOLIDAY_TYPE) as [string, ...string[]];

export const LEAVE_DAY_TYPES = [DAY_TYPE.SICK_LEAVE, DAY_TYPE.ANNUAL_LEAVE, DAY_TYPE.RDO, DAY_TYPE.LWOP] as const;
export const HOLIDAY_DAY_TYPES = [DAY_TYPE.PUBLIC_HOLIDAY, DAY_TYPE.COMPANY_HOLIDAY] as const;
export const WORKED_DAY_TYPES = [DAY_TYPE.WORKDAY, DAY_TYPE.WEEKEND, DAY_TYPE.PUBLIC_HOLIDAY, DAY_TYPE.COMPANY_HOLIDAY] as const;

// Calendar day kind (physical day - not changeable by user)
export const CALENDAR_DAY_KIND = {
  WEEKDAY: 'weekday',
  SATURDAY: 'saturday',
  SUNDAY: 'sunday',
} as const;

// Daily entry type (for JSON fields)
export const dailyEntrySchema = z.object({
  start: z.string().optional(),
  finish: z.string().optional(),
  lunchBreak: z.number().optional(),
  hours: z.number().optional(),
  jobs: z.array(jobEntrySchema).optional(),
  comments: z.string().optional(),
  totalKilometers: z.number().optional(),
  leaveType: z.enum(['none', 'sick', 'annual', 'personal', 'rdo', 'other']).optional(),
  headSupervisorUserId: z.string().optional(),
  headSupervisorName: z.string().optional(),
  dayType: z.string().optional(),
  workedFlag: z.boolean().optional(),
  calendarDayKind: z.enum(['weekday', 'saturday', 'sunday']).optional(),
  supervisorName: z.string().optional(),
  flags: z.array(z.object({
    type: z.string(),
    message: z.string(),
    severity: z.enum(['info', 'warning', 'error']).optional(),
  })).optional(),
  holidayId: z.string().optional(),
  holidayName: z.string().optional(),
  holidayType: z.string().optional(),
  isAutoClassified: z.boolean().optional(),
  isPublicHoliday: z.boolean().optional(),
  publicHolidayName: z.string().optional(),
});

export type DailyEntry = z.infer<typeof dailyEntrySchema>;

// Edit history entry type
export const editHistoryEntrySchema = z.object({
  editedBy: z.string(),
  editedByName: z.string().optional(),
  editedAt: z.string(),
  changes: z.record(z.any()),
  reason: z.string().optional(),
  approvedBy: z.string().optional(),
  approvedByName: z.string().optional(),
  approvedAt: z.string().optional(),
});

export type EditHistoryEntry = z.infer<typeof editHistoryEntrySchema>;

export const insertTimesheetSchema = createInsertSchema(timesheets).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertTimesheet = z.infer<typeof insertTimesheetSchema>;
export type Timesheet = typeof timesheets.$inferSelect;

// Insert schemas for new tables
export const insertPermissionSchema = createInsertSchema(permissions).omit({
  id: true,
  grantedAt: true,
});

export const insertAuditLogSchema = createInsertSchema(auditLogs).omit({
  id: true,
  createdAt: true,
});

// Submission Reminders - tracks reminder schedules and sent reminders
export const submissionReminders = pgTable("submission_reminders", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  weekEnding: date("week_ending").notNull(), // Which pay period this reminder is for
  reminderCount: integer("reminder_count").default(0).notNull(), // Number of reminders sent
  lastReminderSentAt: timestamp("last_reminder_sent_at"),
  nextReminderScheduledAt: timestamp("next_reminder_scheduled_at"),
  escalatedToAdmin: boolean("escalated_to_admin").default(false).notNull(),
  escalatedAt: timestamp("escalated_at"),
  status: varchar("status").default("pending").notNull(), // 'pending', 'submitted', 'escalated', 'cancelled'
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type SubmissionReminder = typeof submissionReminders.$inferSelect;
export type InsertSubmissionReminder = typeof submissionReminders.$inferInsert;

// Reminder Settings - global reminder configuration
export const reminderSettings = pgTable("reminder_settings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  isEnabled: boolean("is_enabled").default(true).notNull(),
  reminderDay: integer("reminder_day").default(5).notNull(), // 0-6 (Sunday-Saturday), default Friday
  reminderTime: varchar("reminder_time").default("09:00").notNull(), // 24-hour format
  timezone: varchar("timezone").default("Australia/Sydney").notNull(),
  maxReminders: integer("max_reminders").default(3).notNull(), // Max reminders before escalation
  reminderIntervalHours: integer("reminder_interval_hours").default(24).notNull(), // Hours between reminders
  escalateToAdminAfter: integer("escalate_to_admin_after").default(3).notNull(), // Escalate after N reminders
  updatedBy: varchar("updated_by").references(() => users.id),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type ReminderSettings = typeof reminderSettings.$inferSelect;
export type InsertReminderSettings = typeof reminderSettings.$inferInsert;

// Declaration Versions - versioned legal declaration text
export const declarationVersions = pgTable("declaration_versions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  version: integer("version").notNull(),
  declarationText: text("declaration_text").notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  createdBy: varchar("created_by").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
  effectiveFrom: timestamp("effective_from").defaultNow(),
  effectiveTo: timestamp("effective_to"),
});

export type DeclarationVersion = typeof declarationVersions.$inferSelect;
export type InsertDeclarationVersion = typeof declarationVersions.$inferInsert;

// Compliance Rules - break time and overtime threshold rules
export const complianceRules = pgTable("compliance_rules", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  ruleType: varchar("rule_type").notNull(), // 'break_time', 'overtime_daily', 'overtime_weekly', 'shift_length'
  ruleName: varchar("rule_name").notNull(),
  ruleDescription: text("rule_description"),
  threshold: decimal("threshold", { precision: 5, scale: 2 }).notNull(), // Hours threshold
  action: varchar("action").default("flag").notNull(), // 'flag', 'warn', 'block'
  isActive: boolean("is_active").default(true).notNull(),
  createdBy: varchar("created_by").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type ComplianceRule = typeof complianceRules.$inferSelect;
export type InsertComplianceRule = typeof complianceRules.$inferInsert;

// Compliance Violations - logged violations of compliance rules
export const complianceViolations = pgTable("compliance_violations", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  timesheetId: varchar("timesheet_id").notNull().references(() => timesheets.id),
  ruleId: varchar("rule_id").notNull().references(() => complianceRules.id),
  dayOfWeek: varchar("day_of_week"), // 'monday', 'tuesday', etc.
  violationDetails: jsonb("violation_details"), // { actualValue, threshold, message }
  acknowledgedBy: varchar("acknowledged_by").references(() => users.id),
  acknowledgedAt: timestamp("acknowledged_at"),
  status: varchar("status").default("open").notNull(), // 'open', 'acknowledged', 'waived'
  createdAt: timestamp("created_at").defaultNow(),
});

export type ComplianceViolation = typeof complianceViolations.$inferSelect;
export type InsertComplianceViolation = typeof complianceViolations.$inferInsert;

// Compliance rule types
export const COMPLIANCE_RULE_TYPES = {
  BREAK_TIME: 'break_time',
  OVERTIME_DAILY: 'overtime_daily',
  OVERTIME_WEEKLY: 'overtime_weekly',
  SHIFT_LENGTH: 'shift_length',
  LONG_SHIFT_NO_BREAK: 'long_shift_no_break',
} as const;

export type ComplianceRuleType = typeof COMPLIANCE_RULE_TYPES[keyof typeof COMPLIANCE_RULE_TYPES];

// Admin Flags - tracks issues requiring admin attention
export const adminFlags = pgTable("admin_flags", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  flagType: varchar("flag_type").notNull(),
  timesheetId: varchar("timesheet_id").references(() => timesheets.id),
  userId: varchar("user_id").references(() => users.id),
  targetUserId: varchar("target_user_id").references(() => users.id),
  details: jsonb("details"),
  status: varchar("status").default("open").notNull(),
  resolvedBy: varchar("resolved_by").references(() => users.id),
  resolvedAt: timestamp("resolved_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

export type AdminFlag = typeof adminFlags.$inferSelect;
export type InsertAdminFlag = typeof adminFlags.$inferInsert;

export const ADMIN_FLAG_TYPES = {
  MISSING_FOREMAN_CONFIG: 'missing_foreman_config',
  APPRENTICE_SUPERVISOR_MISSING: 'apprentice_supervisor_missing',
  APPRENTICE_HOURS_MISMATCH: 'apprentice_hours_mismatch',
  APPRENTICE_SUPERVISOR_NOT_FOUND: 'apprentice_supervisor_not_found',
} as const;

export type AdminFlagType = typeof ADMIN_FLAG_TYPES[keyof typeof ADMIN_FLAG_TYPES];

// Reminder Logs - tracks sent reminders to prevent duplicates
export const reminderLogs = pgTable("reminder_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  weekEnding: date("week_ending").notNull(), // The pay period this reminder is for
  reminderType: varchar("reminder_type").notNull(), // 'missing', 'overdue', 'rejected'
  reminderNumber: integer("reminder_number").default(1).notNull(), // 1st, 2nd, 3rd reminder
  sentAt: timestamp("sent_at").defaultNow().notNull(),
  emailTo: varchar("email_to"), // Email address sent to
  emailSubject: varchar("email_subject"),
  emailStatus: varchar("email_status").default("pending").notNull(), // 'pending', 'sent', 'failed', 'skipped'
  errorMessage: text("error_message"), // If sending failed
  escalatedTo: varchar("escalated_to").references(() => users.id), // If escalated to admin
  escalatedAt: timestamp("escalated_at"),
});

export type ReminderLog = typeof reminderLogs.$inferSelect;
export type InsertReminderLog = typeof reminderLogs.$inferInsert;

// Jobs table - job file entity for admin management
export const jobs = pgTable("jobs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  jobNo: varchar("job_no").notNull().unique(),
  address: text("address").notNull(),
  normalizedAddress: text("normalized_address").notNull(),
  clientName: varchar("client_name"),
  siteContact: varchar("site_contact"),
  sitePhone: varchar("site_phone"),
  supervisor: varchar("supervisor"),
  notes: text("notes"),
  isActive: boolean("is_active").default(true).notNull(),
  createdBy: varchar("created_by").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type Job = typeof jobs.$inferSelect;
export type InsertJob = typeof jobs.$inferInsert;

export const insertJobSchema = createInsertSchema(jobs).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

// Distance Cache - store distance results per origin/destination pair
export const distanceCache = pgTable("distance_cache", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  fromAddress: text("from_address").notNull(),
  toAddress: text("to_address").notNull(),
  normalizedFrom: text("normalized_from").notNull(),
  normalizedTo: text("normalized_to").notNull(),
  distanceKm: decimal("distance_km", { precision: 7, scale: 1 }).notNull(),
  durationMinutes: integer("duration_minutes"),
  fetchedAt: timestamp("fetched_at").defaultNow(),
});

export type DistanceCache = typeof distanceCache.$inferSelect;
export type InsertDistanceCache = typeof distanceCache.$inferInsert;

// Reminder Schedules - multiple independent reminder configurations
export const reminderSchedules = pgTable("reminder_schedules", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name").notNull(),
  isEnabled: boolean("is_enabled").default(true).notNull(),
  days: jsonb("days").notNull(), // Array of day numbers [0-6] (0=Sunday, 5=Friday)
  time: varchar("time").default("17:00").notNull(), // 24-hour format
  timezone: varchar("timezone").default("Australia/Sydney").notNull(),
  targetGroup: varchar("target_group").default("all").notNull(), // 'all', 'specific'
  targetUserIds: jsonb("target_user_ids"), // Array of user IDs if targetGroup='specific'
  isEscalation: boolean("is_escalation").default(false).notNull(),
  templateType: varchar("template_type"), // 'standard', 'strict', 'payroll'
  createdBy: varchar("created_by").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type ReminderSchedule = typeof reminderSchedules.$inferSelect;
export type InsertReminderSchedule = typeof reminderSchedules.$inferInsert;

export const insertReminderScheduleSchema = createInsertSchema(reminderSchedules).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

// Role Templates - predefined permission sets
export const roleTemplates = pgTable("role_templates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name").notNull().unique(),
  description: text("description"),
  permissions: jsonb("permissions").notNull(), // Array of permission keys
  isDefault: boolean("is_default").default(false).notNull(),
  createdBy: varchar("created_by").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type RoleTemplate = typeof roleTemplates.$inferSelect;
export type InsertRoleTemplate = typeof roleTemplates.$inferInsert;

export const insertRoleTemplateSchema = createInsertSchema(roleTemplates).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

// Reminder template types
export const REMINDER_TEMPLATES = {
  STANDARD: 'standard',
  STRICT: 'strict',
  PAYROLL: 'payroll',
} as const;

// Add audit actions for new features
export const REMINDER_AUDIT_ACTIONS = {
  REMINDER_SENT: 'reminder_sent',
  REMINDER_ESCALATED: 'reminder_escalated',
  REMINDER_SETTINGS_UPDATED: 'reminder_settings_updated',
  DECLARATION_VERSION_CREATED: 'declaration_version_created',
  COMPLIANCE_RULE_CREATED: 'compliance_rule_created',
  COMPLIANCE_RULE_UPDATED: 'compliance_rule_updated',
  COMPLIANCE_VIOLATION_FLAGGED: 'compliance_violation_flagged',
  COMPLIANCE_VIOLATION_ACKNOWLEDGED: 'compliance_violation_acknowledged',
  JOB_CREATED: 'job_created',
  JOB_UPDATED: 'job_updated',
  JOB_DISABLED: 'job_disabled',
  ROLE_TEMPLATE_APPLIED: 'role_template_applied',
  BULK_APPROVE: 'bulk_approve',
  BULK_REJECT: 'bulk_reject',
  BULK_LOCK: 'bulk_lock',
} as const;

// Overtime Policies - configurable overtime calculation rules
export const overtimePolicies = pgTable("overtime_policies", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  policyName: varchar("policy_name").notNull(),
  ordinaryDailyHours: decimal("ordinary_daily_hours", { precision: 4, scale: 2 }).default("8.00").notNull(),
  otBand1Hours: decimal("ot_band1_hours", { precision: 4, scale: 2 }).default("2.00").notNull(),
  otBand1Multiplier: decimal("ot_band1_multiplier", { precision: 3, scale: 2 }).default("1.50").notNull(),
  otBand2Multiplier: decimal("ot_band2_multiplier", { precision: 3, scale: 2 }).default("2.00").notNull(),
  minShiftHours: decimal("min_shift_hours", { precision: 4, scale: 2 }),
  roundingIncrement: decimal("rounding_increment", { precision: 3, scale: 2 }).default("0.25").notNull(),
  appliesBy: varchar("applies_by").default("daily").notNull(), // 'daily' or 'weekly'
  policyNotes: text("policy_notes"),
  effectiveFrom: date("effective_from").notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  createdBy: varchar("created_by").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type OvertimePolicy = typeof overtimePolicies.$inferSelect;
export type InsertOvertimePolicy = typeof overtimePolicies.$inferInsert;

export const insertOvertimePolicySchema = createInsertSchema(overtimePolicies).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

// Employee Pay Profiles - links employees to overtime policies
export const employeePayProfiles = pgTable("employee_pay_profiles", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  overtimePolicyId: varchar("overtime_policy_id").notNull().references(() => overtimePolicies.id),
  baseHourlyRate: decimal("base_hourly_rate", { precision: 8, scale: 2 }).notNull(),
  awardTag: varchar("award_tag"),
  agreementTag: varchar("agreement_tag"),
  effectiveFrom: date("effective_from").notNull(),
  effectiveTo: date("effective_to"),
  isActive: boolean("is_active").default(true).notNull(),
  createdBy: varchar("created_by").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type EmployeePayProfile = typeof employeePayProfiles.$inferSelect;
export type InsertEmployeePayProfile = typeof employeePayProfiles.$inferInsert;

export const insertEmployeePayProfileSchema = createInsertSchema(employeePayProfiles).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

// Holidays table - centralized holiday calendar (public + company holidays)
export const holidays = pgTable("holidays", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  date: date("date").notNull(),
  name: varchar("name").notNull(),
  type: varchar("type").notNull().default('PUBLIC_HOLIDAY'), // PUBLIC_HOLIDAY or COMPANY_HOLIDAY
  isPaidDefault: boolean("is_paid_default").default(true).notNull(),
  defaultHours: real("default_hours"), // null = use standard shift hours
  notes: text("notes"),
  isActive: boolean("is_active").default(true).notNull(),
  createdByUserId: varchar("created_by_user_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type Holiday = typeof holidays.$inferSelect;
export type InsertHoliday = typeof holidays.$inferInsert;

export const insertHolidaySchema = createInsertSchema(holidays).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

// Keep legacy alias for backward compatibility during migration
export const publicHolidays = holidays;
export type PublicHoliday = Holiday;
export type InsertPublicHoliday = InsertHoliday;
export const insertPublicHolidaySchema = insertHolidaySchema;

// Standard shift settings keys
export const SHIFT_SETTINGS_KEYS = {
  STANDARD_SHIFT_START: 'standard_shift_start',
  STANDARD_SHIFT_END: 'standard_shift_end',
  DEFAULT_BREAK_MINUTES: 'default_break_minutes',
  WEEK_START_DAY: 'week_start_day',
  LEAVE_HOURS_MODE: 'leave_hours_mode',
} as const;

export const LEAVE_HOURS_MODES = {
  AUTO_FILL_STANDARD_HOURS: 'auto_fill_standard_hours',
  LEAVE_HOURS_MANUAL: 'leave_hours_manual',
} as const;

// Overtime applies-by modes
export const OVERTIME_APPLIES_BY = {
  DAILY: 'daily',
  WEEKLY: 'weekly',
} as const;

export type OvertimeAppliesBy = typeof OVERTIME_APPLIES_BY[keyof typeof OVERTIME_APPLIES_BY];

// Pay breakdown result type (output of calculation engine)
export const payBreakdownSchema = z.object({
  ordinaryHours: z.number(),
  otHoursBand1: z.number(),
  otHoursBand2: z.number(),
  ordinaryPay: z.number(),
  otPayBand1: z.number(),
  otPayBand2: z.number(),
  totalPay: z.number(),
  payableHours: z.number(),
  recordedHours: z.number(),
  policyApplied: z.object({
    policyId: z.string(),
    policyName: z.string(),
    ordinaryDailyHours: z.number(),
    otBand1Hours: z.number(),
    otBand1Multiplier: z.number(),
    otBand2Multiplier: z.number(),
    roundingIncrement: z.number(),
  }),
});

export type PayBreakdown = z.infer<typeof payBreakdownSchema>;

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  timesheets: many(timesheets),
  permissions: many(permissions),
  auditLogs: many(auditLogs),
}));

export const permissionsRelations = relations(permissions, ({ one }) => ({
  user: one(users, {
    fields: [permissions.userId],
    references: [users.id],
  }),
  granter: one(users, {
    fields: [permissions.grantedBy],
    references: [users.id],
  }),
}));

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  user: one(users, {
    fields: [auditLogs.userId],
    references: [users.id],
  }),
  targetUser: one(users, {
    fields: [auditLogs.targetUserId],
    references: [users.id],
  }),
  timesheet: one(timesheets, {
    fields: [auditLogs.timesheetId],
    references: [timesheets.id],
  }),
}));

export const timesheetsRelations = relations(timesheets, ({ one }) => ({
  user: one(users, {
    fields: [timesheets.userId],
    references: [users.id],
  }),
  approver: one(users, {
    fields: [timesheets.approvedBy],
    references: [users.id],
  }),
  rejecter: one(users, {
    fields: [timesheets.rejectedBy],
    references: [users.id],
  }),
}));

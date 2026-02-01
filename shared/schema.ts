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
  
  // Approval tracking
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
  
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Timesheet status constants
export const TIMESHEET_STATUS = {
  DRAFT: 'draft',
  SUBMITTED: 'submitted',
  PENDING_APPROVAL: 'pending_approval',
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

// Daily entry type (for JSON fields)
export const dailyEntrySchema = z.object({
  start: z.string().optional(),
  finish: z.string().optional(),
  hours: z.number().optional(),
  jobs: z.array(jobEntrySchema).optional(), // Multiple jobs per day
  comments: z.string().optional(),
  totalKilometers: z.number().optional(), // Total km for the day
  leaveType: z.enum(['none', 'sick', 'annual', 'personal', 'rdo', 'other']).optional(),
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

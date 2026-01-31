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
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { relations } from "drizzle-orm";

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
  isAdmin: integer("is_admin").default(0).notNull(), // 0 = employee, 1 = admin
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type UpsertUser = typeof users.$inferInsert;
export type User = typeof users.$inferSelect;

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
  
  // Status
  status: varchar("status").default("draft").notNull(), // draft, submitted
  
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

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

export const insertTimesheetSchema = createInsertSchema(timesheets).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertTimesheet = z.infer<typeof insertTimesheetSchema>;
export type Timesheet = typeof timesheets.$inferSelect;

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  timesheets: many(timesheets),
}));

export const timesheetsRelations = relations(timesheets, ({ one }) => ({
  user: one(users, {
    fields: [timesheets.userId],
    references: [users.id],
  }),
}));

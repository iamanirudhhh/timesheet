import {
  users,
  timesheets,
  settings,
  permissions,
  auditLogs,
  xeroPayItemMappings,
  xeroExportLogs,
  submissionReminders,
  reminderSettings,
  declarationVersions,
  complianceRules,
  complianceViolations,
  reminderLogs,
  jobs,
  distanceCache,
  reminderSchedules,
  roleTemplates,
  adminFlags,
  overtimePolicies,
  employeePayProfiles,
  holidays,
  publicHolidays,
  type User,
  type UpsertUser,
  type Timesheet,
  type InsertTimesheet,
  type Settings,
  type InsertSettings,
  type Permission,
  type InsertPermission,
  type AuditLog,
  type InsertAuditLog,
  type XeroPayItemMapping,
  type InsertXeroPayItemMapping,
  type XeroExportLog,
  type InsertXeroExportLog,
  type SubmissionReminder,
  type InsertSubmissionReminder,
  type ReminderSettings,
  type InsertReminderSettings,
  type DeclarationVersion,
  type InsertDeclarationVersion,
  type ComplianceRule,
  type InsertComplianceRule,
  type ComplianceViolation,
  type InsertComplianceViolation,
  type ReminderLog,
  type InsertReminderLog,
  type Job,
  type InsertJob,
  type DistanceCache,
  type InsertDistanceCache,
  type ReminderSchedule,
  type InsertReminderSchedule,
  type RoleTemplate,
  type InsertRoleTemplate,
  type AdminFlag,
  type InsertAdminFlag,
  type OvertimePolicy,
  type InsertOvertimePolicy,
  type EmployeePayProfile,
  type InsertEmployeePayProfile,
  type Holiday,
  type InsertHoliday,
  type PublicHoliday,
  type InsertPublicHoliday,
  USER_ROLES,
  PERMISSION_KEYS,
} from "@shared/schema";
import { db } from "./db";
import { eq, and, desc, inArray, sql, ilike, or } from "drizzle-orm";

export function normalizeAddress(address: string): string {
  let normalized = address.toLowerCase().trim().replace(/\s+/g, ' ');
  const abbreviations: Record<string, string> = {
    ' st ': ' street ', ' st$': ' street',
    ' rd ': ' road ', ' rd$': ' road',
    ' dr ': ' drive ', ' dr$': ' drive',
    ' ave ': ' avenue ', ' ave$': ' avenue',
    ' blvd ': ' boulevard ', ' blvd$': ' boulevard',
    ' ln ': ' lane ', ' ln$': ' lane',
    ' ct ': ' court ', ' ct$': ' court',
    ' pl ': ' place ', ' pl$': ' place',
    ' cres ': ' crescent ', ' cres$': ' crescent',
    ' tce ': ' terrace ', ' tce$': ' terrace',
    ' pde ': ' parade ', ' pde$': ' parade',
    ' hwy ': ' highway ', ' hwy$': ' highway',
    ' cct ': ' circuit ', ' cct$': ' circuit',
  };
  for (const [abbr, full] of Object.entries(abbreviations)) {
    if (abbr.endsWith('$')) {
      const pattern = new RegExp(abbr.replace('$', '') + '$');
      normalized = normalized.replace(pattern, full);
    } else {
      normalized = normalized.replace(new RegExp(abbr, 'g'), full);
    }
  }
  return normalized;
}

export interface IStorage {
  // User operations - Required for Replit Auth
  getUser(id: string): Promise<User | undefined>;
  upsertUser(user: UpsertUser): Promise<User>;
  getAllUsers(): Promise<User[]>;
  updateUser(id: string, data: Partial<UpsertUser>): Promise<User>;
  
  // Permission operations
  getUserPermissions(userId: string): Promise<Permission[]>;
  grantPermission(userId: string, permission: string, grantedBy: string): Promise<Permission>;
  revokePermission(userId: string, permission: string): Promise<void>;
  hasPermission(userId: string, permission: string): Promise<boolean>;
  
  // Audit log operations
  createAuditLog(log: InsertAuditLog): Promise<AuditLog>;
  getAuditLogs(options?: { userId?: string; timesheetId?: string; limit?: number }): Promise<AuditLog[]>;
  
  // Timesheet operations
  createTimesheet(timesheet: InsertTimesheet): Promise<Timesheet>;
  getTimesheetsByUser(userId: string): Promise<Timesheet[]>;
  getAllTimesheets(options?: { status?: string; limit?: number }): Promise<Timesheet[]>;
  getPendingApprovalTimesheets(): Promise<Timesheet[]>;
  getTimesheetById(id: string): Promise<Timesheet | undefined>;
  updateTimesheet(id: string, timesheet: Partial<InsertTimesheet>): Promise<Timesheet>;
  
  // Settings operations
  getSetting(key: string): Promise<Settings | undefined>;
  setSetting(key: string, value: string): Promise<Settings>;

  // Jobs operations
  getAllJobs(options?: { activeOnly?: boolean }): Promise<Job[]>;
  getJobById(id: string): Promise<Job | undefined>;
  getJobByJobNo(jobNo: string): Promise<Job | undefined>;
  searchJobsByAddress(address: string): Promise<Job[]>;
  createJob(data: InsertJob): Promise<Job>;
  updateJob(id: string, data: Partial<InsertJob>): Promise<Job>;

  // Distance Cache operations
  getCachedDistance(fromAddress: string, toAddress: string): Promise<DistanceCache | undefined>;
  cacheDistance(data: InsertDistanceCache): Promise<DistanceCache>;

  // Reminder Schedules operations
  getReminderSchedules(): Promise<ReminderSchedule[]>;
  createReminderSchedule(data: InsertReminderSchedule): Promise<ReminderSchedule>;
  updateReminderSchedule(id: string, data: Partial<InsertReminderSchedule>): Promise<ReminderSchedule>;
  deleteReminderSchedule(id: string): Promise<void>;

  // Role Templates operations
  getRoleTemplates(): Promise<RoleTemplate[]>;
  getRoleTemplateById(id: string): Promise<RoleTemplate | undefined>;
  createRoleTemplate(data: InsertRoleTemplate): Promise<RoleTemplate>;
  updateRoleTemplate(id: string, data: Partial<InsertRoleTemplate>): Promise<RoleTemplate>;
  deleteRoleTemplate(id: string): Promise<void>;
  applyRoleTemplate(userId: string, templateId: string, grantedBy: string): Promise<void>;

  // Admin Flags operations
  getAdminFlags(options?: { status?: string; flagType?: string }): Promise<AdminFlag[]>;
  createAdminFlag(data: InsertAdminFlag): Promise<AdminFlag>;
  resolveAdminFlag(id: string, resolvedBy: string): Promise<AdminFlag>;

  // Foreman operations
  getTimesheetsForForeman(foremanUserId: string): Promise<Timesheet[]>;
  getEmployeesByForeman(foremanUserId: string): Promise<User[]>;

  // Overtime Policy operations
  getOvertimePolicies(options?: { activeOnly?: boolean }): Promise<OvertimePolicy[]>;
  getOvertimePolicyById(id: string): Promise<OvertimePolicy | undefined>;
  createOvertimePolicy(data: InsertOvertimePolicy): Promise<OvertimePolicy>;
  updateOvertimePolicy(id: string, data: Partial<InsertOvertimePolicy>): Promise<OvertimePolicy>;
  deleteOvertimePolicy(id: string): Promise<void>;

  // Employee Pay Profile operations
  getEmployeePayProfiles(options?: { userId?: string; activeOnly?: boolean }): Promise<EmployeePayProfile[]>;
  getEmployeePayProfileById(id: string): Promise<EmployeePayProfile | undefined>;
  getActivePayProfileForUser(userId: string): Promise<EmployeePayProfile | undefined>;
  createEmployeePayProfile(data: InsertEmployeePayProfile): Promise<EmployeePayProfile>;
  updateEmployeePayProfile(id: string, data: Partial<InsertEmployeePayProfile>): Promise<EmployeePayProfile>;
  deleteEmployeePayProfile(id: string): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  // User operations
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(userData)
      .onConflictDoUpdate({
        target: users.id,
        set: {
          ...userData,
          updatedAt: new Date(),
        },
      })
      .returning();
    return user;
  }

  async getAllUsers(): Promise<User[]> {
    return await db.select().from(users).orderBy(users.lastName, users.firstName);
  }

  async updateUser(id: string, data: Partial<UpsertUser>): Promise<User> {
    const [user] = await db
      .update(users)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();
    return user;
  }

  // Permission operations
  async getUserPermissions(userId: string): Promise<Permission[]> {
    return await db
      .select()
      .from(permissions)
      .where(and(eq(permissions.userId, userId), eq(permissions.granted, true)));
  }

  async grantPermission(userId: string, permission: string, grantedBy: string): Promise<Permission> {
    // First try to find existing permission
    const [existing] = await db
      .select()
      .from(permissions)
      .where(and(eq(permissions.userId, userId), eq(permissions.permission, permission)));

    if (existing) {
      // Update existing
      const [updated] = await db
        .update(permissions)
        .set({ granted: true, grantedBy, grantedAt: new Date() })
        .where(eq(permissions.id, existing.id))
        .returning();
      return updated;
    }

    // Create new
    const [perm] = await db
      .insert(permissions)
      .values({ userId, permission, granted: true, grantedBy })
      .returning();
    return perm;
  }

  async revokePermission(userId: string, permission: string): Promise<void> {
    await db
      .update(permissions)
      .set({ granted: false })
      .where(and(eq(permissions.userId, userId), eq(permissions.permission, permission)));
  }

  async hasPermission(userId: string, permission: string): Promise<boolean> {
    // First check if user is principal admin - they have all permissions
    const user = await this.getUser(userId);
    if (user?.role === USER_ROLES.PRINCIPAL) {
      return true;
    }

    // Check explicit permission
    const [perm] = await db
      .select()
      .from(permissions)
      .where(and(
        eq(permissions.userId, userId),
        eq(permissions.permission, permission),
        eq(permissions.granted, true)
      ));
    
    return !!perm;
  }

  // Audit log operations
  async createAuditLog(log: InsertAuditLog): Promise<AuditLog> {
    const [auditLog] = await db
      .insert(auditLogs)
      .values(log)
      .returning();
    return auditLog;
  }

  async getAuditLogs(options?: { userId?: string; timesheetId?: string; limit?: number }): Promise<AuditLog[]> {
    let query = db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt));
    
    const conditions = [];
    if (options?.userId) {
      conditions.push(eq(auditLogs.userId, options.userId));
    }
    if (options?.timesheetId) {
      conditions.push(eq(auditLogs.timesheetId, options.timesheetId));
    }
    
    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }
    
    if (options?.limit) {
      query = query.limit(options.limit) as any;
    }
    
    return await query;
  }

  // Timesheet operations
  async createTimesheet(timesheetData: InsertTimesheet): Promise<Timesheet> {
    const [timesheet] = await db
      .insert(timesheets)
      .values(timesheetData)
      .returning();
    return timesheet;
  }

  async getTimesheetsByUser(userId: string): Promise<Timesheet[]> {
    return await db
      .select()
      .from(timesheets)
      .where(eq(timesheets.userId, userId))
      .orderBy(desc(timesheets.weekEnding));
  }

  async getAllTimesheets(options?: { status?: string; limit?: number }): Promise<Timesheet[]> {
    let query = db.select().from(timesheets).orderBy(desc(timesheets.weekEnding));
    
    if (options?.status) {
      query = query.where(eq(timesheets.status, options.status)) as any;
    }
    
    if (options?.limit) {
      query = query.limit(options.limit) as any;
    }
    
    return await query;
  }

  async getPendingApprovalTimesheets(): Promise<Timesheet[]> {
    return await db
      .select()
      .from(timesheets)
      .where(
        or(
          eq(timesheets.status, 'submitted'),
          eq(timesheets.status, 'foreman_approved')
        )
      )
      .orderBy(desc(timesheets.submittedAt));
  }

  async getTimesheetById(id: string): Promise<Timesheet | undefined> {
    const [timesheet] = await db
      .select()
      .from(timesheets)
      .where(eq(timesheets.id, id));
    return timesheet;
  }

  async updateTimesheet(id: string, timesheetData: Partial<InsertTimesheet>): Promise<Timesheet> {
    const [timesheet] = await db
      .update(timesheets)
      .set({ ...timesheetData, updatedAt: new Date() })
      .where(eq(timesheets.id, id))
      .returning();
    return timesheet;
  }

  // Settings operations
  async getSetting(key: string): Promise<Settings | undefined> {
    const [setting] = await db
      .select()
      .from(settings)
      .where(eq(settings.key, key));
    return setting;
  }

  async setSetting(key: string, value: string): Promise<Settings> {
    const [setting] = await db
      .insert(settings)
      .values({ key, value })
      .onConflictDoUpdate({
        target: settings.key,
        set: { value, updatedAt: new Date() },
      })
      .returning();
    return setting;
  }

  // Xero integration operations
  async updateUserXeroLink(userId: string, data: {
    xeroEmployeeId: string | null;
    employmentType?: string;
    payCategory?: string;
    xeroLinkedBy: string | null;
    xeroLinkedAt: Date | null;
  }): Promise<User> {
    const [user] = await db
      .update(users)
      .set({
        xeroEmployeeId: data.xeroEmployeeId,
        employmentType: data.employmentType,
        payCategory: data.payCategory,
        xeroLinkedBy: data.xeroLinkedBy,
        xeroLinkedAt: data.xeroLinkedAt,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning();
    return user;
  }

  async getXeroPayItemMappings(): Promise<XeroPayItemMapping[]> {
    return await db.select().from(xeroPayItemMappings).orderBy(xeroPayItemMappings.timesheetCategory);
  }

  async upsertXeroPayItemMapping(data: {
    timesheetCategory: string;
    xeroEarningsRateId?: string;
    xeroEarningsRateName?: string;
    createdBy: string;
  }): Promise<XeroPayItemMapping> {
    const [mapping] = await db
      .insert(xeroPayItemMappings)
      .values({
        timesheetCategory: data.timesheetCategory,
        xeroEarningsRateId: data.xeroEarningsRateId,
        xeroEarningsRateName: data.xeroEarningsRateName,
        createdBy: data.createdBy,
      })
      .onConflictDoUpdate({
        target: xeroPayItemMappings.timesheetCategory,
        set: {
          xeroEarningsRateId: data.xeroEarningsRateId,
          xeroEarningsRateName: data.xeroEarningsRateName,
          updatedAt: new Date(),
        },
      })
      .returning();
    return mapping;
  }

  async getApprovedTimesheetsForPayroll(weekEnding?: string): Promise<Timesheet[]> {
    let query = db
      .select()
      .from(timesheets)
      .where(eq(timesheets.status, 'approved'))
      .orderBy(desc(timesheets.weekEnding));
    
    if (weekEnding) {
      query = db
        .select()
        .from(timesheets)
        .where(and(
          eq(timesheets.status, 'approved'),
          eq(timesheets.weekEnding, weekEnding)
        ))
        .orderBy(timesheets.employeeName) as any;
    }
    
    return await query;
  }

  async createXeroExportLog(data: {
    exportType: string;
    exportFormat: string;
    payPeriodStart: string;
    payPeriodEnd: string;
    timesheetIds: string[];
    employeeIds: string[];
    totalOrdinaryHours?: string;
    totalOvertimeHours?: string;
    totalLeaveHours?: string;
    exportedBy: string;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<XeroExportLog> {
    const [exportLog] = await db
      .insert(xeroExportLogs)
      .values({
        exportType: data.exportType,
        exportFormat: data.exportFormat,
        payPeriodStart: data.payPeriodStart,
        payPeriodEnd: data.payPeriodEnd,
        timesheetIds: data.timesheetIds,
        employeeIds: data.employeeIds,
        totalOrdinaryHours: data.totalOrdinaryHours,
        totalOvertimeHours: data.totalOvertimeHours,
        totalLeaveHours: data.totalLeaveHours,
        exportedBy: data.exportedBy,
        ipAddress: data.ipAddress,
        userAgent: data.userAgent,
      })
      .returning();
    return exportLog;
  }

  async getXeroExportLogs(limit: number = 50): Promise<XeroExportLog[]> {
    return await db
      .select()
      .from(xeroExportLogs)
      .orderBy(desc(xeroExportLogs.exportedAt))
      .limit(limit);
  }

  async markTimesheetExported(timesheetId: string, exportedBy: string, exportId: string): Promise<void> {
    await db
      .update(timesheets)
      .set({
        payrollExportedAt: new Date(),
        payrollExportedBy: exportedBy,
        payrollExportId: exportId,
        payrollStatus: 'exported',
        updatedAt: new Date(),
      })
      .where(eq(timesheets.id, timesheetId));
  }

  // Reminder operations
  async getReminderSettings(): Promise<ReminderSettings | undefined> {
    const [settings] = await db.select().from(reminderSettings).limit(1);
    return settings;
  }

  async updateReminderSettings(data: Partial<InsertReminderSettings>, updatedBy: string): Promise<ReminderSettings> {
    const existing = await this.getReminderSettings();
    if (existing) {
      const [updated] = await db
        .update(reminderSettings)
        .set({ ...data, updatedBy, updatedAt: new Date() })
        .where(eq(reminderSettings.id, existing.id))
        .returning();
      return updated;
    } else {
      const [created] = await db
        .insert(reminderSettings)
        .values({ ...data, updatedBy } as any)
        .returning();
      return created;
    }
  }

  async getSubmissionReminders(options?: { userId?: string; weekEnding?: string; status?: string }): Promise<SubmissionReminder[]> {
    let query = db.select().from(submissionReminders);
    const conditions = [];
    if (options?.userId) conditions.push(eq(submissionReminders.userId, options.userId));
    if (options?.weekEnding) conditions.push(eq(submissionReminders.weekEnding, options.weekEnding));
    if (options?.status) conditions.push(eq(submissionReminders.status, options.status));
    if (conditions.length > 0) {
      return await query.where(and(...conditions)).orderBy(desc(submissionReminders.createdAt));
    }
    return await query.orderBy(desc(submissionReminders.createdAt));
  }

  async createSubmissionReminder(data: InsertSubmissionReminder): Promise<SubmissionReminder> {
    const [reminder] = await db.insert(submissionReminders).values(data).returning();
    return reminder;
  }

  async updateSubmissionReminder(id: string, data: Partial<InsertSubmissionReminder>): Promise<SubmissionReminder> {
    const [updated] = await db
      .update(submissionReminders)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(submissionReminders.id, id))
      .returning();
    return updated;
  }

  async getPendingReminders(): Promise<SubmissionReminder[]> {
    return await db
      .select()
      .from(submissionReminders)
      .where(
        and(
          eq(submissionReminders.status, 'pending'),
          sql`${submissionReminders.nextReminderScheduledAt} <= NOW()`
        )
      );
  }

  async markReminderSubmitted(userId: string, weekEnding: string): Promise<void> {
    await db
      .update(submissionReminders)
      .set({ status: 'submitted', updatedAt: new Date() })
      .where(
        and(
          eq(submissionReminders.userId, userId),
          eq(submissionReminders.weekEnding, weekEnding)
        )
      );
  }

  // Declaration version operations
  async getActiveDeclaration(): Promise<DeclarationVersion | undefined> {
    const [declaration] = await db
      .select()
      .from(declarationVersions)
      .where(eq(declarationVersions.isActive, true))
      .orderBy(desc(declarationVersions.version))
      .limit(1);
    return declaration;
  }

  async getAllDeclarationVersions(): Promise<DeclarationVersion[]> {
    return await db
      .select()
      .from(declarationVersions)
      .orderBy(desc(declarationVersions.version));
  }

  async createDeclarationVersion(text: string, createdBy: string): Promise<DeclarationVersion> {
    // Get next version number
    const [latest] = await db
      .select({ maxVersion: sql<number>`COALESCE(MAX(version), 0)` })
      .from(declarationVersions);
    const nextVersion = (latest?.maxVersion || 0) + 1;
    
    // Deactivate all existing versions
    await db.update(declarationVersions).set({ 
      isActive: false, 
      effectiveTo: new Date() 
    });
    
    // Create new version
    const [declaration] = await db
      .insert(declarationVersions)
      .values({
        version: nextVersion,
        declarationText: text,
        isActive: true,
        createdBy,
        effectiveFrom: new Date(),
      })
      .returning();
    return declaration;
  }

  // Compliance rule operations
  async getComplianceRules(): Promise<ComplianceRule[]> {
    return await db
      .select()
      .from(complianceRules)
      .where(eq(complianceRules.isActive, true))
      .orderBy(complianceRules.ruleType);
  }

  async getComplianceRuleById(id: string): Promise<ComplianceRule | undefined> {
    const [rule] = await db
      .select()
      .from(complianceRules)
      .where(eq(complianceRules.id, id));
    return rule;
  }

  async createComplianceRule(data: InsertComplianceRule): Promise<ComplianceRule> {
    const [rule] = await db.insert(complianceRules).values(data).returning();
    return rule;
  }

  async updateComplianceRule(id: string, data: Partial<InsertComplianceRule>): Promise<ComplianceRule> {
    const [updated] = await db
      .update(complianceRules)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(complianceRules.id, id))
      .returning();
    return updated;
  }

  async deleteComplianceRule(id: string): Promise<void> {
    await db.update(complianceRules).set({ isActive: false }).where(eq(complianceRules.id, id));
  }

  // Compliance violation operations
  async getComplianceViolations(options?: { timesheetId?: string; status?: string }): Promise<ComplianceViolation[]> {
    let query = db.select().from(complianceViolations);
    const conditions = [];
    if (options?.timesheetId) conditions.push(eq(complianceViolations.timesheetId, options.timesheetId));
    if (options?.status) conditions.push(eq(complianceViolations.status, options.status));
    if (conditions.length > 0) {
      return await query.where(and(...conditions)).orderBy(desc(complianceViolations.createdAt));
    }
    return await query.orderBy(desc(complianceViolations.createdAt));
  }

  async createComplianceViolation(data: InsertComplianceViolation): Promise<ComplianceViolation> {
    const [violation] = await db.insert(complianceViolations).values(data).returning();
    return violation;
  }

  async acknowledgeComplianceViolation(id: string, acknowledgedBy: string): Promise<ComplianceViolation> {
    const [updated] = await db
      .update(complianceViolations)
      .set({ 
        status: 'acknowledged', 
        acknowledgedBy,
        acknowledgedAt: new Date()
      })
      .where(eq(complianceViolations.id, id))
      .returning();
    return updated;
  }

  async checkTimesheetCompliance(timesheet: Timesheet): Promise<ComplianceViolation[]> {
    const rules = await this.getComplianceRules();
    const violations: ComplianceViolation[] = [];
    
    const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;
    
    for (const rule of rules) {
      const threshold = parseFloat(rule.threshold?.toString() || '0');
      
      if (rule.ruleType === 'shift_length' || rule.ruleType === 'long_shift_no_break') {
        // Check each day for long shifts
        for (const day of days) {
          const entry = timesheet[day] as any;
          if (entry?.hours && entry.hours > threshold) {
            const violation = await this.createComplianceViolation({
              timesheetId: timesheet.id,
              ruleId: rule.id,
              dayOfWeek: day,
              violationDetails: {
                actualValue: entry.hours,
                threshold,
                message: `Shift of ${entry.hours} hours exceeds ${threshold} hour threshold`
              }
            });
            violations.push(violation);
          }
        }
      }
      
      if (rule.ruleType === 'overtime_daily') {
        // Check each day for daily overtime
        for (const day of days) {
          const entry = timesheet[day] as any;
          if (entry?.hours && entry.hours > threshold) {
            const violation = await this.createComplianceViolation({
              timesheetId: timesheet.id,
              ruleId: rule.id,
              dayOfWeek: day,
              violationDetails: {
                actualValue: entry.hours,
                threshold,
                message: `Daily hours ${entry.hours} exceeds ${threshold} hour threshold`
              }
            });
            violations.push(violation);
          }
        }
      }
      
      if (rule.ruleType === 'overtime_weekly') {
        // Check total weekly hours
        const totalHours = parseFloat(timesheet.totalHours?.toString() || '0');
        if (totalHours > threshold) {
          const violation = await this.createComplianceViolation({
            timesheetId: timesheet.id,
            ruleId: rule.id,
            violationDetails: {
              actualValue: totalHours,
              threshold,
              message: `Weekly hours ${totalHours} exceeds ${threshold} hour threshold`
            }
          });
          violations.push(violation);
        }
      }
    }
    
    return violations;
  }

  // Reminder engine methods
  async getAllActiveUsers(): Promise<User[]> {
    return await db.select().from(users).where(eq(users.isActive, true));
  }

  async getAdminUsers(): Promise<User[]> {
    return await db.select().from(users)
      .where(and(
        eq(users.isActive, true),
        sql`${users.role} >= ${USER_ROLES.ADMIN}`
      ));
  }

  async getTimesheetByUserAndWeek(userId: string, weekEnding: string): Promise<Timesheet | undefined> {
    const result = await db.select().from(timesheets)
      .where(and(
        eq(timesheets.userId, userId),
        eq(timesheets.weekEnding, weekEnding)
      ))
      .limit(1);
    return result[0];
  }

  async getReminderLogsForUserWeek(userId: string, weekEnding: string): Promise<ReminderLog[]> {
    return await db.select().from(reminderLogs)
      .where(and(
        eq(reminderLogs.userId, userId),
        eq(reminderLogs.weekEnding, weekEnding)
      ))
      .orderBy(desc(reminderLogs.sentAt));
  }

  async createReminderLog(log: InsertReminderLog): Promise<ReminderLog> {
    const [result] = await db.insert(reminderLogs).values(log).returning();
    return result;
  }

  async getReminderLogs(options?: { userId?: string; weekEnding?: string; limit?: number }): Promise<ReminderLog[]> {
    let query = db.select().from(reminderLogs);
    
    if (options?.userId) {
      query = query.where(eq(reminderLogs.userId, options.userId)) as any;
    }
    if (options?.weekEnding) {
      query = query.where(eq(reminderLogs.weekEnding, options.weekEnding)) as any;
    }
    
    return await query.orderBy(desc(reminderLogs.sentAt)).limit(options?.limit || 100);
  }

  // Jobs operations
  async getAllJobs(options?: { activeOnly?: boolean }): Promise<Job[]> {
    if (options?.activeOnly) {
      return await db.select().from(jobs).where(eq(jobs.isActive, true)).orderBy(jobs.jobNo);
    }
    return await db.select().from(jobs).orderBy(jobs.jobNo);
  }

  async getJobById(id: string): Promise<Job | undefined> {
    const [job] = await db.select().from(jobs).where(eq(jobs.id, id));
    return job;
  }

  async getJobByJobNo(jobNo: string): Promise<Job | undefined> {
    const [job] = await db.select().from(jobs).where(eq(jobs.jobNo, jobNo));
    return job;
  }

  async searchJobsByAddress(address: string): Promise<Job[]> {
    const searchTerm = `%${normalizeAddress(address)}%`;
    return await db.select().from(jobs).where(and(ilike(jobs.normalizedAddress, searchTerm), eq(jobs.isActive, true)));
  }

  async createJob(data: InsertJob): Promise<Job> {
    const [job] = await db.insert(jobs).values(data).returning();
    return job;
  }

  async updateJob(id: string, data: Partial<InsertJob>): Promise<Job> {
    const [job] = await db
      .update(jobs)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(jobs.id, id))
      .returning();
    return job;
  }

  // Distance Cache operations
  async getCachedDistance(fromAddress: string, toAddress: string): Promise<DistanceCache | undefined> {
    const normalizedFrom = normalizeAddress(fromAddress);
    const normalizedTo = normalizeAddress(toAddress);
    const [cached] = await db
      .select()
      .from(distanceCache)
      .where(and(
        sql`LOWER(${distanceCache.normalizedFrom}) = ${normalizedFrom}`,
        sql`LOWER(${distanceCache.normalizedTo}) = ${normalizedTo}`
      ));
    return cached;
  }

  async cacheDistance(data: InsertDistanceCache): Promise<DistanceCache> {
    const [cached] = await db.insert(distanceCache).values(data).returning();
    return cached;
  }

  // Reminder Schedules operations
  async getReminderSchedules(): Promise<ReminderSchedule[]> {
    return await db.select().from(reminderSchedules).orderBy(reminderSchedules.name);
  }

  async createReminderSchedule(data: InsertReminderSchedule): Promise<ReminderSchedule> {
    const [schedule] = await db.insert(reminderSchedules).values(data).returning();
    return schedule;
  }

  async updateReminderSchedule(id: string, data: Partial<InsertReminderSchedule>): Promise<ReminderSchedule> {
    const [schedule] = await db
      .update(reminderSchedules)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(reminderSchedules.id, id))
      .returning();
    return schedule;
  }

  async deleteReminderSchedule(id: string): Promise<void> {
    await db.delete(reminderSchedules).where(eq(reminderSchedules.id, id));
  }

  // Role Templates operations
  async getRoleTemplates(): Promise<RoleTemplate[]> {
    return await db.select().from(roleTemplates).orderBy(roleTemplates.name);
  }

  async getRoleTemplateById(id: string): Promise<RoleTemplate | undefined> {
    const [template] = await db.select().from(roleTemplates).where(eq(roleTemplates.id, id));
    return template;
  }

  async createRoleTemplate(data: InsertRoleTemplate): Promise<RoleTemplate> {
    const [template] = await db.insert(roleTemplates).values(data).returning();
    return template;
  }

  async updateRoleTemplate(id: string, data: Partial<InsertRoleTemplate>): Promise<RoleTemplate> {
    const [template] = await db
      .update(roleTemplates)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(roleTemplates.id, id))
      .returning();
    return template;
  }

  async deleteRoleTemplate(id: string): Promise<void> {
    await db.delete(roleTemplates).where(eq(roleTemplates.id, id));
  }

  async applyRoleTemplate(userId: string, templateId: string, grantedBy: string): Promise<void> {
    const template = await this.getRoleTemplateById(templateId);
    if (!template) {
      throw new Error('Role template not found');
    }

    await db.delete(permissions).where(eq(permissions.userId, userId));

    const templatePermissions = template.permissions as string[];
    for (const permission of templatePermissions) {
      await this.grantPermission(userId, permission, grantedBy);
    }
  }

  // Admin Flags operations
  async getAdminFlags(options?: { status?: string; flagType?: string }): Promise<AdminFlag[]> {
    let query = db.select().from(adminFlags);
    const conditions = [];
    if (options?.status) conditions.push(eq(adminFlags.status, options.status));
    if (options?.flagType) conditions.push(eq(adminFlags.flagType, options.flagType));
    if (conditions.length > 0) {
      return await query.where(and(...conditions)).orderBy(desc(adminFlags.createdAt));
    }
    return await query.orderBy(desc(adminFlags.createdAt));
  }

  async createAdminFlag(data: InsertAdminFlag): Promise<AdminFlag> {
    const [flag] = await db.insert(adminFlags).values(data).returning();
    return flag;
  }

  async resolveAdminFlag(id: string, resolvedBy: string): Promise<AdminFlag> {
    const [flag] = await db
      .update(adminFlags)
      .set({ status: 'resolved', resolvedBy, resolvedAt: new Date() })
      .where(eq(adminFlags.id, id))
      .returning();
    return flag;
  }

  // Foreman operations
  async getTimesheetsForForeman(foremanUserId: string): Promise<Timesheet[]> {
    const assignedEmployees = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.foremanUserId, foremanUserId), eq(users.isActive, true)));
    
    const employeeIds = assignedEmployees.map(e => e.id);
    if (employeeIds.length === 0) return [];

    return await db
      .select()
      .from(timesheets)
      .where(and(
        inArray(timesheets.userId, employeeIds),
        eq(timesheets.status, 'submitted')
      ))
      .orderBy(desc(timesheets.submittedAt));
  }

  async getEmployeesByForeman(foremanUserId: string): Promise<User[]> {
    return await db
      .select()
      .from(users)
      .where(and(eq(users.foremanUserId, foremanUserId), eq(users.isActive, true)))
      .orderBy(users.lastName, users.firstName);
  }

  // Overtime Policy operations
  async getOvertimePolicies(options?: { activeOnly?: boolean }): Promise<OvertimePolicy[]> {
    const conditions = [];
    if (options?.activeOnly) {
      conditions.push(eq(overtimePolicies.isActive, true));
    }
    return await db
      .select()
      .from(overtimePolicies)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(overtimePolicies.createdAt));
  }

  async getOvertimePolicyById(id: string): Promise<OvertimePolicy | undefined> {
    const [policy] = await db.select().from(overtimePolicies).where(eq(overtimePolicies.id, id));
    return policy;
  }

  async createOvertimePolicy(data: InsertOvertimePolicy): Promise<OvertimePolicy> {
    const [policy] = await db.insert(overtimePolicies).values(data).returning();
    return policy;
  }

  async updateOvertimePolicy(id: string, data: Partial<InsertOvertimePolicy>): Promise<OvertimePolicy> {
    const [policy] = await db
      .update(overtimePolicies)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(overtimePolicies.id, id))
      .returning();
    return policy;
  }

  async deleteOvertimePolicy(id: string): Promise<void> {
    await db.delete(overtimePolicies).where(eq(overtimePolicies.id, id));
  }

  // Employee Pay Profile operations
  async getEmployeePayProfiles(options?: { userId?: string; activeOnly?: boolean }): Promise<EmployeePayProfile[]> {
    const conditions = [];
    if (options?.userId) {
      conditions.push(eq(employeePayProfiles.userId, options.userId));
    }
    if (options?.activeOnly) {
      conditions.push(eq(employeePayProfiles.isActive, true));
    }
    return await db
      .select()
      .from(employeePayProfiles)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(employeePayProfiles.createdAt));
  }

  async getEmployeePayProfileById(id: string): Promise<EmployeePayProfile | undefined> {
    const [profile] = await db.select().from(employeePayProfiles).where(eq(employeePayProfiles.id, id));
    return profile;
  }

  async getActivePayProfileForUser(userId: string): Promise<EmployeePayProfile | undefined> {
    const [profile] = await db
      .select()
      .from(employeePayProfiles)
      .where(and(
        eq(employeePayProfiles.userId, userId),
        eq(employeePayProfiles.isActive, true)
      ))
      .orderBy(desc(employeePayProfiles.effectiveFrom))
      .limit(1);
    return profile;
  }

  async createEmployeePayProfile(data: InsertEmployeePayProfile): Promise<EmployeePayProfile> {
    const [profile] = await db.insert(employeePayProfiles).values(data).returning();
    return profile;
  }

  async updateEmployeePayProfile(id: string, data: Partial<InsertEmployeePayProfile>): Promise<EmployeePayProfile> {
    const [profile] = await db
      .update(employeePayProfiles)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(employeePayProfiles.id, id))
      .returning();
    return profile;
  }

  async deleteEmployeePayProfile(id: string): Promise<void> {
    await db.delete(employeePayProfiles).where(eq(employeePayProfiles.id, id));
  }

  // Holiday methods (unified public + company holidays)
  async getHolidays(options?: { activeOnly?: boolean; inactiveOnly?: boolean; year?: number; type?: string }): Promise<Holiday[]> {
    const conditions = [];
    if (options?.inactiveOnly) {
      conditions.push(eq(holidays.isActive, false));
    } else if (options?.activeOnly !== false) {
      conditions.push(eq(holidays.isActive, true));
    }
    if (options?.year) {
      conditions.push(sql`EXTRACT(YEAR FROM ${holidays.date}::date) = ${options.year}`);
    }
    if (options?.type) {
      conditions.push(eq(holidays.type, options.type));
    }
    return await db
      .select()
      .from(holidays)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(holidays.date);
  }

  async getHolidayById(id: string): Promise<Holiday | undefined> {
    const [holiday] = await db.select().from(holidays).where(eq(holidays.id, id));
    return holiday;
  }

  async getHolidaysForDateRange(startDate: string, endDate: string): Promise<Holiday[]> {
    return await db
      .select()
      .from(holidays)
      .where(and(
        eq(holidays.isActive, true),
        sql`${holidays.date} >= ${startDate}::date AND ${holidays.date} <= ${endDate}::date`
      ))
      .orderBy(holidays.date);
  }

  async getHolidayForDate(date: string): Promise<Holiday | null> {
    const [holiday] = await db
      .select()
      .from(holidays)
      .where(and(
        eq(holidays.isActive, true),
        sql`${holidays.date}::date = ${date}::date`
      ));
    return holiday || null;
  }

  async createHoliday(data: InsertHoliday): Promise<Holiday> {
    const [holiday] = await db.insert(holidays).values(data).returning();
    return holiday;
  }

  async updateHoliday(id: string, data: Partial<InsertHoliday>): Promise<Holiday> {
    const [holiday] = await db
      .update(holidays)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(holidays.id, id))
      .returning();
    return holiday;
  }

  async deactivateHoliday(id: string): Promise<Holiday> {
    const [holiday] = await db
      .update(holidays)
      .set({ isActive: false, updatedAt: new Date() })
      .where(eq(holidays.id, id))
      .returning();
    return holiday;
  }

  async deleteHoliday(id: string): Promise<void> {
    await db.delete(holidays).where(eq(holidays.id, id));
  }

  // Legacy aliases for backward compatibility
  async getPublicHolidays(options?: { enabledOnly?: boolean; year?: number }): Promise<Holiday[]> {
    return this.getHolidays({ activeOnly: options?.enabledOnly, year: options?.year });
  }

  async getPublicHolidayById(id: string): Promise<Holiday | undefined> {
    return this.getHolidayById(id);
  }

  async getPublicHolidaysForDateRange(startDate: string, endDate: string): Promise<Holiday[]> {
    return this.getHolidaysForDateRange(startDate, endDate);
  }

  async createPublicHoliday(data: any): Promise<Holiday> {
    return this.createHoliday({
      ...data,
      type: 'PUBLIC_HOLIDAY',
      isActive: data.isEnabled !== undefined ? data.isEnabled : true,
      createdByUserId: data.createdBy,
    });
  }

  async updatePublicHoliday(id: string, data: any): Promise<Holiday> {
    const mapped: any = { ...data };
    if (data.isEnabled !== undefined) {
      mapped.isActive = data.isEnabled;
      delete mapped.isEnabled;
    }
    if (data.createdBy !== undefined) {
      mapped.createdByUserId = data.createdBy;
      delete mapped.createdBy;
    }
    return this.updateHoliday(id, mapped);
  }

  async deletePublicHoliday(id: string): Promise<void> {
    return this.deleteHoliday(id);
  }

  async getShiftSettings(): Promise<Record<string, string>> {
    const rows = await db
      .select()
      .from(settings)
      .where(sql`${settings.key} IN ('standard_shift_start', 'standard_shift_end', 'default_break_minutes', 'week_start_day', 'leave_hours_mode')`);
    const result: Record<string, string> = {
      standard_shift_start: '07:00',
      standard_shift_end: '15:30',
      default_break_minutes: '30',
      week_start_day: 'monday',
      leave_hours_mode: 'auto_fill_standard_hours',
    };
    for (const row of rows) {
      result[row.key] = row.value;
    }
    return result;
  }

  async updateShiftSettings(settingsMap: Record<string, string>): Promise<void> {
    for (const [key, value] of Object.entries(settingsMap)) {
      const existing = await db.select().from(settings).where(eq(settings.key, key));
      if (existing.length > 0) {
        await db.update(settings).set({ value, updatedAt: new Date() }).where(eq(settings.key, key));
      } else {
        await db.insert(settings).values({ key, value });
      }
    }
  }
}

export const storage = new DatabaseStorage();

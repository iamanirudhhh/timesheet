import {
  users,
  timesheets,
  settings,
  permissions,
  auditLogs,
  xeroPayItemMappings,
  xeroExportLogs,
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
  USER_ROLES,
  PERMISSION_KEYS,
} from "@shared/schema";
import { db } from "./db";
import { eq, and, desc, inArray, sql } from "drizzle-orm";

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
      .where(eq(timesheets.status, 'submitted'))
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
}

export const storage = new DatabaseStorage();

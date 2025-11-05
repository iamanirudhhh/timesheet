import {
  users,
  timesheets,
  settings,
  type User,
  type UpsertUser,
  type Timesheet,
  type InsertTimesheet,
  type Settings,
  type InsertSettings,
} from "@shared/schema";
import { db } from "./db";
import { eq } from "drizzle-orm";

export interface IStorage {
  // User operations - Required for Replit Auth
  getUser(id: string): Promise<User | undefined>;
  upsertUser(user: UpsertUser): Promise<User>;
  
  // Timesheet operations
  createTimesheet(timesheet: InsertTimesheet): Promise<Timesheet>;
  getTimesheetsByUser(userId: string): Promise<Timesheet[]>;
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
      .where(eq(timesheets.userId, userId));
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
}

export const storage = new DatabaseStorage();

import type { Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import path from "path";
import { fileURLToPath } from "url";
import { storage, normalizeAddress } from "./storage";
import { setupAuth, isAuthenticated } from "./replitAuth";
import { z } from "zod";
import { 
  dailyEntrySchema, 
  jobEntrySchema, 
  USER_ROLES, 
  PERMISSION_KEYS, 
  AUDIT_ACTIONS,
  TIMESHEET_STATUS,
  REMINDER_AUDIT_ACTIONS,
  ADMIN_FLAG_TYPES,
  DAY_TYPE,
  LEAVE_DAY_TYPES,
  WORKED_DAY_TYPES,
  HOLIDAY_DAY_TYPES,
  HOLIDAY_TYPE,
} from "@shared/schema";
import { registerObjectStorageRoutes } from "./replit_integrations/object_storage";
import { reminderScheduler } from "./reminderScheduler";
import { emailService } from "./emailService";
import { calculateDailyPayBreakdown, calculateWeeklyPayBreakdown } from "./overtimeCalc";

// Middleware to check if user has a specific permission
const hasPermission = (permission: string) => {
  return async (req: any, res: Response, next: NextFunction) => {
    try {
      const userId = req.user?.claims?.sub;
      if (!userId) {
        return res.status(401).json({ message: "Unauthorized" });
      }

      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(401).json({ message: "User not found" });
      }

      // Principal admins have all permissions
      if (user.role === USER_ROLES.PRINCIPAL) {
        return next();
      }

      // Check specific permission
      const hasPerm = await storage.hasPermission(userId, permission);
      if (!hasPerm) {
        return res.status(403).json({ message: "Insufficient permissions" });
      }

      next();
    } catch (error) {
      console.error("Permission check error:", error);
      res.status(500).json({ message: "Permission check failed" });
    }
  };
};

// Middleware to check if user is admin or principal
const isAdminOrPrincipal = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.claims?.sub;
    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const user = await storage.getUser(userId);
    if (!user || !user.isActive) {
      return res.status(403).json({ message: "Account is deactivated" });
    }
    if (user.role !== USER_ROLES.ADMIN && user.role !== USER_ROLES.PRINCIPAL) {
      return res.status(403).json({ message: "Admin access required" });
    }

    next();
  } catch (error) {
    console.error("Admin check error:", error);
    res.status(500).json({ message: "Admin check failed" });
  }
};

// Middleware to check if user is principal admin
const isPrincipalAdmin = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.claims?.sub;
    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const user = await storage.getUser(userId);
    if (!user || !user.isActive) {
      return res.status(403).json({ message: "Account is deactivated" });
    }
    if (user.role !== USER_ROLES.PRINCIPAL) {
      return res.status(403).json({ message: "Principal admin access required" });
    }

    next();
  } catch (error) {
    console.error("Principal admin check error:", error);
    res.status(500).json({ message: "Principal admin check failed" });
  }
};

// Middleware to verify the user is a foreman (has employees assigned to them)
const isForeman = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.claims?.sub;
    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const user = await storage.getUser(userId);
    if (!user || !user.isActive) {
      return res.status(403).json({ message: "Account is deactivated" });
    }

    const employees = await storage.getEmployeesByForeman(userId);
    if ((!employees || employees.length === 0) && user.role !== USER_ROLES.ADMIN && user.role !== USER_ROLES.PRINCIPAL) {
      return res.status(403).json({ message: "Foreman access required" });
    }

    next();
  } catch (error) {
    console.error("Foreman check error:", error);
    res.status(500).json({ message: "Foreman check failed" });
  }
};

// Helper to get client IP
const getClientIp = (req: Request): string => {
  return (req.headers['x-forwarded-for'] as string)?.split(',')[0] || req.socket.remoteAddress || '';
};

// Helper function to normalize daily entries and recalculate totals
const WEEKEND_DAYS = new Set(['saturday', 'sunday']);

const normalizeDailyEntry = (entry: any, dayName?: string): any => {
  if (!entry) return entry;
  
  const isWeekend = dayName ? WEEKEND_DAYS.has(dayName) : false;
  
  // Auto-set dayType if not provided
  let dayType = entry.dayType;
  if (!dayType && dayName) {
    dayType = isWeekend ? DAY_TYPE.WEEKEND : DAY_TYPE.WORKDAY;
  }
  
  const isHolidayType = dayType === DAY_TYPE.PUBLIC_HOLIDAY || dayType === DAY_TYPE.COMPANY_HOLIDAY;
  const isWeekendType = dayType === DAY_TYPE.WEEKEND || isWeekend;
  const isNonWorkDefault = isWeekendType || isHolidayType;
  const workedFlag = entry.workedFlag !== undefined ? entry.workedFlag : (isNonWorkDefault ? false : true);
  
  if (isNonWorkDefault && workedFlag === false) {
    return {
      ...entry,
      dayType,
      workedFlag: false,
      hours: 0,
      start: '',
      finish: '',
      lunchBreak: undefined,
      jobs: [],
      totalKilometers: undefined,
      leaveType: entry.leaveType || 'none',
    };
  }
  
  // Ensure jobs array exists and normalize it
  const jobs = Array.isArray(entry.jobs) ? entry.jobs.map((job: any) => ({
    jobNo: job?.jobNo || '',
    location: job?.location || '',
    kilometers: typeof job?.kilometers === 'number' ? job.kilometers : undefined,
  })) : [];
  
  // Recalculate totalKilometers from jobs
  const totalKilometers = jobs.reduce((sum: number, job: any) => sum + (job.kilometers || 0), 0);
  
  // Server-side hours recalculation from start/finish/break for consistency
  let hours = entry.hours;
  if (entry.start && entry.finish && String(entry.start).includes(':') && String(entry.finish).includes(':')) {
    const startParts = String(entry.start).split(':').map(Number);
    const finishParts = String(entry.finish).split(':').map(Number);
    const sH = startParts[0], sM = startParts[1] || 0;
    const fH = finishParts[0], fM = finishParts[1] || 0;
    if (!isNaN(sH) && !isNaN(sM) && !isNaN(fH) && !isNaN(fM)) {
      let startMins = sH * 60 + sM;
      let finishMins = fH * 60 + fM;
      if (finishMins <= startMins) finishMins += 24 * 60;
      const diff = finishMins - startMins;
      const breakMins = Math.min(parseFloat(String(entry.lunchBreak || 0)) || 0, diff);
      const netHours = (diff - breakMins) / 60;
      hours = Math.round(Math.max(0, netHours) * 100) / 100;
    }
  }

  return {
    ...entry,
    dayType,
    workedFlag,
    hours,
    jobs,
    totalKilometers: totalKilometers > 0 ? totalKilometers : undefined,
  };
};

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;

const DAY_OFFSETS: Record<string, number> = {
  monday: 6, tuesday: 5, wednesday: 4, thursday: 3, friday: 2, saturday: 1, sunday: 0,
};

async function applyHolidayToTimesheets(holidayDate: string, holidayId: string, holidayName: string, holidayType: string, isActive: boolean) {
  const allTimesheets = await storage.getAllTimesheets();
  let updatedCount = 0;
  
  for (const ts of allTimesheets) {
    if (['submitted', 'approved', 'locked'].includes(ts.status)) continue;
    
    const we = new Date(ts.weekEnding + 'T00:00:00');
    for (const day of DAYS) {
      const offset = DAY_OFFSETS[day];
      const dayDate = new Date(we);
      dayDate.setDate(we.getDate() - offset);
      const dateStr = dayDate.toISOString().split('T')[0];
      
      if (dateStr !== holidayDate) continue;
      
      const entry = (ts as any)[day] || {};
      
      if (isActive) {
        if (entry.isAutoClassified === false) continue;
        
        const hasWorkData = entry.hours > 0 && entry.jobs?.length > 0 && entry.jobs.some((j: any) => j.location?.trim());
        
        const dayType = holidayType === HOLIDAY_TYPE.COMPANY_HOLIDAY ? DAY_TYPE.COMPANY_HOLIDAY : DAY_TYPE.PUBLIC_HOLIDAY;
        
        const updatedEntry = {
          ...entry,
          dayType,
          holidayId,
          holidayName,
          holidayType,
          isAutoClassified: true,
          isPublicHoliday: true,
          publicHolidayName: holidayName,
        };
        
        if (!hasWorkData) {
          updatedEntry.workedFlag = false;
          updatedEntry.start = '';
          updatedEntry.finish = '';
          updatedEntry.lunchBreak = undefined;
          updatedEntry.hours = 0;
          updatedEntry.jobs = [];
        } else {
          updatedEntry.workedFlag = true;
          if (!updatedEntry.flags) updatedEntry.flags = [];
          if (!updatedEntry.flags.some((f: any) => f.type === 'worked_holiday')) {
            updatedEntry.flags.push({
              type: 'worked_holiday',
              message: `Worked on ${holidayName}`,
              severity: 'warning',
            });
          }
          if (!updatedEntry.comments?.trim()) {
            updatedEntry.flags.push({
              type: 'missing_holiday_notes',
              message: 'Notes required for worked holiday',
              severity: 'error',
            });
          }
        }
        
        await storage.updateTimesheet(ts.id, { [day]: updatedEntry } as any);
        updatedCount++;
      } else {
        if (entry.holidayId === holidayId && entry.isAutoClassified !== false) {
          const dayOfWeek = dayDate.getDay();
          const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
          const revertedEntry = {
            ...entry,
            dayType: isWeekend ? DAY_TYPE.WEEKEND : DAY_TYPE.WORKDAY,
            holidayId: undefined,
            holidayName: undefined,
            holidayType: undefined,
            isPublicHoliday: false,
            publicHolidayName: undefined,
            isAutoClassified: true,
            workedFlag: !isWeekend,
          };
          if (!isWeekend) {
            if (!revertedEntry.start) {
              revertedEntry.hours = 0;
            }
          } else {
            revertedEntry.hours = 0;
            revertedEntry.jobs = [];
          }
          if (revertedEntry.flags) {
            revertedEntry.flags = revertedEntry.flags.filter((f: any) => f.type !== 'worked_holiday' && f.type !== 'missing_holiday_notes');
          }
          await storage.updateTimesheet(ts.id, { [day]: revertedEntry } as any);
          updatedCount++;
        }
      }
    }
  }
  return updatedCount;
}

export async function registerRoutes(app: Express): Promise<Server> {
  // Auth middleware
  await setupAuth(app);
  
  // Object storage routes for file uploads
  registerObjectStorageRoutes(app);

  app.get('/api/download/feature-breakdown', (_req, res) => {
    const filePath = path.resolve('Prestige_Plumbing_Feature_Breakdown.docx');
    res.download(filePath, 'Prestige_Plumbing_Feature_Breakdown.docx');
  });

  // Auth routes
  app.get('/api/auth/user', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;

      // In "no database" mode, storage.getUser may fail. Fall back to a
      // synthetic in-memory dev user so the UI can proceed.
      let user: any | undefined;
      try {
        user = await storage.getUser(userId);
      } catch (err) {
        console.warn("storage.getUser failed, returning synthetic dev user:", err);
      }

      if (!user) {
        user = {
          id: userId,
          email: "admin@prestigeplumbing.com",
          firstName: "Dev",
          lastName: "Admin",
          role: USER_ROLES.PRINCIPAL,
          isAdmin: 1,
          isActive: true,
        };
      }

      res.json(user);
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });

  // Helper function to safely convert to number or null
  const toNumberOrNull = (val: any): number | null => {
    if (val === null || val === undefined || val === '') return null;
    const num = typeof val === 'string' ? parseFloat(val) : Number(val);
    return isNaN(num) ? null : num;
  };

  // Timesheet routes
  app.post('/api/timesheets/draft', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;

      // Validate weekEnding is a Sunday
      if (req.body.weekEnding) {
        const weDate = new Date(req.body.weekEnding + 'T00:00:00');
        if (weDate.getDay() !== 0) {
          return res.status(400).json({ error: 'Week ending date must be a Sunday.' });
        }
      }
      
      // Normalize daily entries and recalculate totals
      const normalizedDays: Record<string, any> = {};
      let totalKilometersFromDays = 0;
      
      for (const day of DAYS) {
        const normalized = normalizeDailyEntry(req.body[day], day);
        normalizedDays[day] = normalized;
        if (normalized?.totalKilometers) {
          totalKilometersFromDays += normalized.totalKilometers;
        }
      }
      
      // Clean and prepare data - properly coerce numbers
      const cleanedData = {
        ...req.body,
        ...normalizedDays,
        userId,
        status: 'draft',
        totalHours: toNumberOrNull(req.body.totalHours),
        overtimeR1: toNumberOrNull(req.body.overtimeR1),
        overtimeR2: toNumberOrNull(req.body.overtimeR2),
        sickLeave: toNumberOrNull(req.body.sickLeave),
        rdo: toNumberOrNull(req.body.rdo),
        annualLeave: toNumberOrNull(req.body.annualLeave),
        totalKilometers: totalKilometersFromDays > 0 ? totalKilometersFromDays : toNumberOrNull(req.body.totalKilometers),
      };

      const timesheet = await storage.createTimesheet(cleanedData);
      res.json(timesheet);
    } catch (error) {
      console.error("Error saving draft:", error);
      res.status(500).json({ message: "Failed to save draft" });
    }
  });

  const submitLocks = new Set<string>();

  app.post('/api/timesheets/submit', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;

      // Validate weekEnding is a Sunday
      if (req.body.weekEnding) {
        const weDate = new Date(req.body.weekEnding + 'T00:00:00');
        if (weDate.getDay() !== 0) {
          return res.status(400).json({ error: 'Week ending date must be a Sunday.' });
        }
      }

      // Idempotency guard: prevent rapid double-click submissions
      const lockKey = `${userId}:${req.body.weekEnding}`;
      if (submitLocks.has(lockKey)) {
        return res.status(409).json({ error: 'Submission already in progress. Please wait.' });
      }
      submitLocks.add(lockKey);
      setTimeout(() => submitLocks.delete(lockKey), 10000);

      // Duplicate submission check: prevent double pay rows
      const existingTimesheets = await storage.getTimesheetsByUser(userId);
      const duplicateSubmission = existingTimesheets.find(
        t => t.weekEnding === req.body.weekEnding && 
          t.status !== 'draft' && t.status !== 'rejected'
      );
      if (duplicateSubmission) {
        submitLocks.delete(lockKey);
        return res.status(409).json({ 
          error: `A timesheet for the week ending ${req.body.weekEnding} has already been submitted (status: ${duplicateSubmission.status}). Duplicate submissions are not allowed.` 
        });
      }
      
      if (req.body.employeeDeclaration !== true) {
        return res.status(400).json({ 
          error: 'Employee declaration is required. You must confirm that the information provided is true and accurate before submitting.' 
        });
      }

      if (!req.body.employeeSignature || !req.body.employeeSignature.trim()) {
        return res.status(400).json({ error: 'Employee signature is required before submitting.' });
      }

      if (!req.body.signatureDate) {
        return res.status(400).json({ error: 'Signature date is required before submitting.' });
      }

      for (const day of DAYS) {
        const entry = req.body[day];
        if (!entry) continue;
        
        const isWeekend = WEEKEND_DAYS.has(day);
        const dayType = entry.dayType;
        const isLeaveDayType = dayType && (LEAVE_DAY_TYPES as readonly string[]).includes(dayType);
        const isWorkedDayType = dayType && (WORKED_DAY_TYPES as readonly string[]).includes(dayType);
        const wFlag = entry.workedFlag;
        
        // Leave day types: hours allowed (for pay), but no jobs/location required
        if (isLeaveDayType) {
          continue;
        }
        
        // Holiday with workedFlag=false: skip location check
        const isHolidayType = dayType && (HOLIDAY_DAY_TYPES as readonly string[]).includes(dayType);
        if (isHolidayType && wFlag === false) {
          continue;
        }

        // Weekend with workedFlag=false: skip location check, force 0 hours
        if ((isWeekend || dayType === DAY_TYPE.WEEKEND) && wFlag === false) {
          const attemptedHours = parseFloat(String(entry.hours || 0));
          if (attemptedHours > 0) {
            return res.status(400).json({ error: `${day}: Cannot have hours > 0 when "Worked this day?" is set to No. Either toggle it on or set hours to 0.` });
          }
          continue;
        }
        
        // Weekend with workedFlag=true: require hours > 0 (recalculate from start/finish/break first)
        if ((isWeekend || dayType === DAY_TYPE.WEEKEND) && wFlag === true) {
          let wkHours = parseFloat(String(entry.hours || 0));
          if (entry.start && entry.finish) {
            const [sH2, sM2] = String(entry.start).split(':').map(Number);
            const [fH2, fM2] = String(entry.finish).split(':').map(Number);
            if (!isNaN(sH2) && !isNaN(sM2) && !isNaN(fH2) && !isNaN(fM2)) {
              let sMins = sH2 * 60 + sM2;
              let fMins = fH2 * 60 + fM2;
              if (fMins <= sMins) fMins += 24 * 60;
              const brk = parseFloat(String(entry.lunchBreak || 0)) || 0;
              wkHours = Math.max(0, (fMins - sMins - brk) / 60);
            }
          }
          if (wkHours <= 0) {
            return res.status(400).json({ error: `${day}: If you worked this weekend day, hours must be greater than 0. If you didn't work, switch "Worked this day?" to No.` });
          }
        }
        
        if (entry.start && entry.finish && entry.lunchBreak !== undefined) {
          const [sH, sM] = String(entry.start).split(':').map(Number);
          const [fH, fM] = String(entry.finish).split(':').map(Number);
          let startMins = sH * 60 + sM;
          let finishMins = fH * 60 + fM;
          if (finishMins <= startMins) finishMins += 24 * 60;
          const shiftDuration = finishMins - startMins;
          const breakMins = parseFloat(String(entry.lunchBreak || 0));
          if (breakMins > shiftDuration) {
            return res.status(400).json({ error: `${day}: Break (${breakMins} min) cannot exceed shift length (${shiftDuration} min).` });
          }
        }

        const hasHours = parseFloat(String(entry.hours || 0)) > 0;
        const hasStart = entry.start && String(entry.start).trim().length > 0;
        const isLeaveOnly = entry.leaveType && entry.leaveType !== 'none' && !hasHours && !hasStart;
        if (isLeaveOnly) continue;
        if (!hasHours && !hasStart) continue;
        const jobs = entry.jobs || [];
        if (jobs.length === 0) {
          return res.status(400).json({ error: `Job location is required for ${day}. Please add at least one job with a location.` });
        }
        for (let i = 0; i < jobs.length; i++) {
          if (!jobs[i].location || !String(jobs[i].location).trim()) {
            return res.status(400).json({ error: `Job location is required for ${day}, Job ${i + 1}.` });
          }
        }
      }

      // Check if week has any non-standard leave days → require weekReason
      const hasNonStandardLeave = DAYS.some(day => {
        const entry = req.body[day];
        const dt = entry?.dayType;
        if (dt && (LEAVE_DAY_TYPES as readonly string[]).includes(dt)) return true;
        return entry?.leaveType && entry.leaveType !== 'none';
      });

      if (hasNonStandardLeave) {
        if (!req.body.weekReason || !String(req.body.weekReason).trim()) {
          return res.status(400).json({ error: 'Week reason is required when the week contains leave days.' });
        }
        if (req.body.weekReason === 'other') {
          if (!req.body.weekReasonNotes || String(req.body.weekReasonNotes).trim().length < 10) {
            return res.status(400).json({ error: 'Please provide notes for the week reason (minimum 10 characters) when "Other" is selected.' });
          }
        }
      }

      // Normalize daily entries and recalculate totals
      const normalizedDays: Record<string, any> = {};
      let totalKilometersFromDays = 0;
      
      for (const day of DAYS) {
        const normalized = normalizeDailyEntry(req.body[day], day);
        normalizedDays[day] = normalized;
        if (normalized?.totalKilometers) {
          totalKilometersFromDays += normalized.totalKilometers;
        }
      }
      
      // Server-side totalHours recalculation from normalized daily entries
      let serverTotalHours = 0;
      for (const day of DAYS) {
        const entry = normalizedDays[day];
        if (entry?.hours) {
          serverTotalHours += parseFloat(String(entry.hours));
        }
      }
      serverTotalHours = Math.round(serverTotalHours * 100) / 100;

      // Clean and prepare data - properly coerce numbers
      const cleanedData = {
        ...req.body,
        ...normalizedDays,
        userId,
        status: TIMESHEET_STATUS.SUBMITTED,
        submittedAt: new Date(),
        submittedIpAddress: getClientIp(req),
        submittedUserAgent: req.headers['user-agent'],
        employeeDeclaration: req.body.employeeDeclaration === true,
        signedByUserId: userId,
        signedAt: new Date(),
        totalHours: serverTotalHours,
        overtimeR1: toNumberOrNull(req.body.overtimeR1),
        overtimeR2: toNumberOrNull(req.body.overtimeR2),
        sickLeave: toNumberOrNull(req.body.sickLeave),
        rdo: toNumberOrNull(req.body.rdo),
        annualLeave: toNumberOrNull(req.body.annualLeave),
        totalKilometers: totalKilometersFromDays > 0 ? totalKilometersFromDays : toNumberOrNull(req.body.totalKilometers),
      };

      // Attach overtime policy snapshot for historical reproducibility
      try {
        const payProfile = await storage.getActivePayProfileForUser(userId);
        if (payProfile) {
          const policy = await storage.getOvertimePolicyById(payProfile.overtimePolicyId);
          if (policy) {
            cleanedData.overtimePolicyId = policy.id;
            cleanedData.overtimePolicySnapshot = {
              policyId: policy.id,
              policyName: policy.policyName,
              ordinaryDailyHours: policy.ordinaryDailyHours,
              otBand1Hours: policy.otBand1Hours,
              otBand1Multiplier: policy.otBand1Multiplier,
              otBand2Multiplier: policy.otBand2Multiplier,
              minShiftHours: policy.minShiftHours,
              roundingIncrement: policy.roundingIncrement,
              appliesBy: policy.appliesBy,
            };

            const dailyHours = DAYS.map(d => {
              const entry = cleanedData[d];
              return entry?.hours ? parseFloat(String(entry.hours)) : 0;
            });
            const baseRate = parseFloat(payProfile.baseHourlyRate);
            const { weekly } = calculateWeeklyPayBreakdown(dailyHours, baseRate, policy);
            cleanedData.payBreakdown = weekly;
          }
        }
      } catch (e) {
        console.error("Non-blocking error attaching OT policy snapshot:", e);
      }

      const timesheet = await storage.createTimesheet(cleanedData);
      
      // Create audit log for submission
      await storage.createAuditLog({
        userId,
        timesheetId: timesheet.id,
        action: AUDIT_ACTIONS.TIMESHEET_SUBMITTED,
        details: { weekEnding: cleanedData.weekEnding },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });
      
      // Foreman notification and apprentice cross-check (async, non-blocking)
      (async () => {
        try {
          const employee = await storage.getUser(userId);
          if (!employee) return;

          // If employee has a foreman, notify them
          if (employee.foremanUserId) {
            const foreman = await storage.getUser(employee.foremanUserId);
            if (foreman?.email) {
              await emailService.send({
                to: foreman.email,
                subject: `Timesheet submitted by ${employee.firstName} ${employee.lastName}`,
                text: `${employee.firstName} ${employee.lastName} has submitted a timesheet for the week ending ${cleanedData.weekEnding}. Please review and approve it in your Foreman Inbox.`,
                html: `<p><strong>${employee.firstName} ${employee.lastName}</strong> has submitted a timesheet for the week ending <strong>${cleanedData.weekEnding}</strong>.</p><p>Please review and approve it in your <a href="/foreman">Foreman Inbox</a>.</p>`,
              });
            }
          } else if (employee.role === 0) {
            // Employee with no foreman assigned - flag for admin
            await storage.createAdminFlag({
              flagType: ADMIN_FLAG_TYPES.MISSING_FOREMAN_CONFIG,
              timesheetId: timesheet.id,
              userId: employee.id,
              details: { 
                employeeName: `${employee.firstName} ${employee.lastName}`,
                weekEnding: cleanedData.weekEnding,
                message: 'Employee submitted timesheet but has no foreman assigned'
              },
            });
          }

          // Apprentice supervisor cross-check
          if (employee.isApprentice) {
            const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;
            for (const day of days) {
              const entry = cleanedData[day] as any;
              if (!entry?.hours || entry.hours <= 0) continue;

              const supervisorUserId = entry.headSupervisorUserId;
              const supervisorName = entry.headSupervisorName;

              // Check if supervisor user exists (if userId provided)
              if (supervisorUserId) {
                const supervisor = await storage.getUser(supervisorUserId);
                if (!supervisor) {
                  await storage.createAdminFlag({
                    flagType: ADMIN_FLAG_TYPES.APPRENTICE_SUPERVISOR_NOT_FOUND,
                    timesheetId: timesheet.id,
                    userId: employee.id,
                    details: {
                      apprenticeName: `${employee.firstName} ${employee.lastName}`,
                      day,
                      supervisorUserId,
                      supervisorName: supervisorName || 'Unknown',
                      message: `Supervisor user not found for ${day}`
                    },
                  });
                  continue;
                }

                // Compare hours with supervisor's timesheet for the same week
                const supervisorTimesheet = await storage.getTimesheetByUserAndWeek(supervisorUserId, cleanedData.weekEnding);
                if (supervisorTimesheet) {
                  const supervisorEntry = (supervisorTimesheet as any)[day] as any;
                  const supervisorHours = supervisorEntry?.hours || 0;
                  const apprenticeHours = entry.hours || 0;
                  if (Math.abs(apprenticeHours - supervisorHours) > 0.5) {
                    await storage.createAdminFlag({
                      flagType: ADMIN_FLAG_TYPES.APPRENTICE_HOURS_MISMATCH,
                      timesheetId: timesheet.id,
                      userId: employee.id,
                      targetUserId: supervisorUserId,
                      details: {
                        apprenticeName: `${employee.firstName} ${employee.lastName}`,
                        supervisorName: `${supervisor.firstName} ${supervisor.lastName}`,
                        day,
                        apprenticeHours,
                        supervisorHours,
                        message: `Hours mismatch on ${day}: apprentice ${apprenticeHours}h vs supervisor ${supervisorHours}h`
                      },
                    });

                    // Notify admins
                    const admins = await storage.getAdminUsers();
                    for (const admin of admins) {
                      if (admin.email) {
                        await emailService.send({
                          to: admin.email,
                          subject: `[Alert] Apprentice hours mismatch - ${employee.firstName} ${employee.lastName}`,
                          text: `Possible incorrect submission: ${employee.firstName} ${employee.lastName} reported ${apprenticeHours}h on ${day}, but supervisor ${supervisor.firstName} ${supervisor.lastName} reported ${supervisorHours}h.`,
                        });
                      }
                    }
                  }
                }
              }
            }
          }
        } catch (err) {
          console.error("Error in post-submit processing:", err);
        }
      })();
      
      res.json(timesheet);
    } catch (error) {
      submitLocks.delete(`${req.user?.claims?.sub}:${req.body.weekEnding}`);
      console.error("Error submitting timesheet:", error);
      res.status(500).json({ message: "Failed to submit timesheet" });
    }
  });

  app.get('/api/timesheets', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const timesheets = await storage.getTimesheetsByUser(userId);
      res.json(timesheets);
    } catch (error) {
      console.error("Error fetching timesheets:", error);
      res.status(500).json({ message: "Failed to fetch timesheets" });
    }
  });

  // Get user's timesheet history organized by year/month/week
  app.get('/api/timesheets/history/organized', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const timesheets = await storage.getTimesheetsByUser(userId);
      
      // Organize by year -> month -> week
      const organized: Record<string, Record<string, any[]>> = {};
      
      timesheets.forEach((ts: any) => {
        if (!ts.weekEnding) return;
        
        const date = new Date(ts.weekEnding);
        const year = date.getFullYear().toString();
        const month = date.toLocaleString('default', { month: 'long' });
        
        if (!organized[year]) organized[year] = {};
        if (!organized[year][month]) organized[year][month] = [];
        
        organized[year][month].push({
          id: ts.id,
          weekEnding: ts.weekEnding,
          status: ts.status,
          totalHours: ts.totalHours,
          totalKilometers: ts.totalKilometers,
          submittedAt: ts.submittedAt,
          approvedAt: ts.approvedAt,
        });
      });
      
      res.json(organized);
    } catch (error) {
      console.error("Error fetching organized history:", error);
      res.status(500).json({ message: "Failed to fetch timesheet history" });
    }
  });

  // Get timesheet reminders - missing/overdue timesheets
  app.get('/api/timesheets/reminders', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const timesheets = await storage.getTimesheetsByUser(userId);
      
      const now = new Date();
      const currentWeekEnd = new Date(now);
      // Get next Sunday
      currentWeekEnd.setDate(currentWeekEnd.getDate() + (7 - currentWeekEnd.getDay()));
      currentWeekEnd.setHours(0, 0, 0, 0);
      
      // Get last 4 weeks of week-ending dates
      const weeksToCheck: string[] = [];
      for (let i = 0; i < 4; i++) {
        const weekEnd = new Date(currentWeekEnd);
        weekEnd.setDate(weekEnd.getDate() - (i * 7));
        weeksToCheck.push(weekEnd.toISOString().split('T')[0]);
      }
      
      // Check which weeks have submitted/approved timesheets
      const submittedWeeks = new Set(
        timesheets
          .filter((ts: any) => ts.status === 'submitted' || ts.status === 'approved')
          .map((ts: any) => ts.weekEnding?.split('T')[0])
      );
      
      const missingWeeks = weeksToCheck.filter(week => !submittedWeeks.has(week));
      
      // Get current week's timesheet status
      const currentWeekTimesheet = timesheets.find(
        (ts: any) => ts.weekEnding?.split('T')[0] === weeksToCheck[0]
      );
      
      // Check for pending edit approvals
      const pendingEdits = timesheets.filter(
        (ts: any) => ts.status === 'pending_edit_approval'
      );
      
      // Check for rejected timesheets needing resubmission
      const rejectedTimesheets = timesheets.filter(
        (ts: any) => ts.status === 'rejected'
      );
      
      res.json({
        missingWeeks: missingWeeks.slice(1), // Exclude current week
        currentWeekStatus: currentWeekTimesheet?.status || 'not_started',
        pendingEdits: pendingEdits.length,
        rejectedTimesheets: rejectedTimesheets.length,
        nextDueDate: weeksToCheck[0],
        reminders: [
          ...missingWeeks.slice(1).map(week => ({
            type: 'missing',
            message: `Timesheet for week ending ${week} has not been submitted`,
            priority: 'high',
          })),
          ...pendingEdits.map(ts => ({
            type: 'pending_edit',
            message: `Management has requested changes to your timesheet for week ending ${ts.weekEnding?.split('T')[0]}`,
            priority: 'medium',
            timesheetId: ts.id,
          })),
          ...rejectedTimesheets.map(ts => ({
            type: 'rejected',
            message: `Your timesheet for week ending ${ts.weekEnding?.split('T')[0]} was rejected and needs resubmission`,
            priority: 'high',
            timesheetId: ts.id,
          })),
        ],
      });
    } catch (error) {
      console.error("Error fetching reminders:", error);
      res.status(500).json({ message: "Failed to fetch reminders" });
    }
  });

  // Get user employment summary/stats
  app.get('/api/users/:id/employment-summary', isAuthenticated, async (req: any, res) => {
    try {
      const requesterId = req.user.claims.sub;
      const targetUserId = req.params.id;
      
      const requester = await storage.getUser(requesterId);
      
      // Users can only view their own summary unless admin/principal
      if (targetUserId !== requesterId && 
          requester?.role !== USER_ROLES.ADMIN && 
          requester?.role !== USER_ROLES.PRINCIPAL) {
        return res.status(403).json({ message: "Cannot view other users' employment summary" });
      }
      
      const targetUser = await storage.getUser(targetUserId);
      if (!targetUser) {
        return res.status(404).json({ message: "User not found" });
      }
      
      const timesheets = await storage.getTimesheetsByUser(targetUserId);
      const approvedTimesheets = timesheets.filter((ts: any) => ts.status === 'approved');
      
      // Calculate totals
      let totalOrdinaryHours = 0;
      let totalOvertimeR1 = 0;
      let totalOvertimeR2 = 0;
      let totalSickLeave = 0;
      let totalAnnualLeave = 0;
      let totalRdo = 0;
      let totalKilometers = 0;
      
      approvedTimesheets.forEach((ts: any) => {
        totalOrdinaryHours += ts.totalHours || 0;
        totalOvertimeR1 += ts.overtimeR1 || 0;
        totalOvertimeR2 += ts.overtimeR2 || 0;
        totalSickLeave += ts.sickLeave || 0;
        totalAnnualLeave += ts.annualLeave || 0;
        totalRdo += ts.rdo || 0;
        totalKilometers += ts.totalKilometers || 0;
      });
      
      res.json({
        user: {
          id: targetUser.id,
          firstName: targetUser.firstName,
          lastName: targetUser.lastName,
          email: targetUser.email,
          employmentStartDate: targetUser.employmentStartDate,
          employmentEndDate: targetUser.employmentEndDate,
          isActive: targetUser.isActive,
        },
        summary: {
          totalTimesheets: timesheets.length,
          approvedTimesheets: approvedTimesheets.length,
          pendingTimesheets: timesheets.filter((ts: any) => ts.status === 'submitted').length,
          draftTimesheets: timesheets.filter((ts: any) => ts.status === 'draft').length,
        },
        totals: {
          ordinaryHours: totalOrdinaryHours,
          overtimeR1: totalOvertimeR1,
          overtimeR2: totalOvertimeR2,
          sickLeave: totalSickLeave,
          annualLeave: totalAnnualLeave,
          rdo: totalRdo,
          kilometers: totalKilometers,
          totalHoursWorked: totalOrdinaryHours + totalOvertimeR1 + totalOvertimeR2,
        },
      });
    } catch (error) {
      console.error("Error fetching employment summary:", error);
      res.status(500).json({ message: "Failed to fetch employment summary" });
    }
  });

  app.get('/api/timesheets/:id', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const timesheet = await storage.getTimesheetById(req.params.id);
      if (!timesheet) {
        return res.status(404).json({ message: "Timesheet not found" });
      }

      // IDOR protection: employees can only view their own timesheets
      const user = await storage.getUser(userId);
      if (timesheet.userId !== userId && user?.role !== USER_ROLES.ADMIN && user?.role !== USER_ROLES.PRINCIPAL) {
        // Allow foremen to see their assigned employees' timesheets
        const timesheetOwner = await storage.getUser(timesheet.userId);
        if (!timesheetOwner || timesheetOwner.foremanUserId !== userId) {
          return res.status(403).json({ message: "Access denied" });
        }
      }

      res.json(timesheet);
    } catch (error) {
      console.error("Error fetching timesheet:", error);
      res.status(500).json({ message: "Failed to fetch timesheet" });
    }
  });

  // Settings routes
  app.get('/api/settings/email', isAuthenticated, async (req: any, res) => {
    try {
      const setting = await storage.getSetting('recipient_email');
      res.json({ email: setting?.value || '' });
    } catch (error) {
      console.error("Error fetching settings:", error);
      res.status(500).json({ message: "Failed to fetch settings" });
    }
  });

  app.post('/api/settings/email', isAuthenticated, async (req: any, res) => {
    try {
      const user = await storage.getUser(req.user.claims.sub);
      if (!user || user.isAdmin !== 1) {
        return res.status(403).json({ message: "Forbidden: Admin access required" });
      }

      const { email } = req.body;
      if (!email) {
        return res.status(400).json({ message: "Email is required" });
      }

      await storage.setSetting('recipient_email', email);
      res.json({ success: true });
    } catch (error) {
      console.error("Error saving settings:", error);
      res.status(500).json({ message: "Failed to save settings" });
    }
  });

  // Distance calculation endpoint using Google Maps Distance Matrix API (with caching)
  app.post('/api/calculate-distance', isAuthenticated, async (req: any, res) => {
    try {
      const { origin, destination } = req.body;
      
      if (!origin || !destination) {
        return res.status(400).json({ message: "Origin and destination are required" });
      }

      // Check cache first
      const cached = await storage.getCachedDistance(origin, destination);
      if (cached) {
        const km = parseFloat(cached.distanceKm?.toString() || '0');
        return res.json({
          kilometers: km,
          distance: `${km} km`,
          duration: cached.durationMinutes ? `${cached.durationMinutes} mins` : undefined,
          cached: true
        });
      }

      const apiKey = process.env.GOOGLE_MAPS_API_KEY;
      if (!apiKey) {
        return res.status(503).json({ 
          message: "Distance calculation is not configured. Please add a Google Maps API key.",
          kilometers: null
        });
      }

      // Call Google Maps Distance Matrix API
      const url = new URL('https://maps.googleapis.com/maps/api/distancematrix/json');
      url.searchParams.append('origins', origin);
      url.searchParams.append('destinations', destination);
      url.searchParams.append('mode', 'driving');
      url.searchParams.append('units', 'metric');
      url.searchParams.append('key', apiKey);

      const response = await fetch(url.toString());
      const data = await response.json();

      if (data.status !== 'OK') {
        return res.status(400).json({ 
          message: `API Error: ${data.error_message || data.status}`,
          kilometers: null
        });
      }

      const element = data.rows?.[0]?.elements?.[0];
      if (!element || element.status !== 'OK') {
        return res.status(400).json({ 
          message: "Could not calculate distance between these locations",
          kilometers: null
        });
      }

      // Distance is returned in meters, convert to kilometers
      const distanceInMeters = element.distance.value;
      const kilometers = Math.round(distanceInMeters / 1000); // Round to whole number
      const durationMinutes = element.duration?.value ? Math.round(element.duration.value / 60) : undefined;

      // Save to cache
      try {
        await storage.cacheDistance({
          fromAddress: origin,
          toAddress: destination,
          normalizedFrom: normalizeAddress(origin),
          normalizedTo: normalizeAddress(destination),
          distanceKm: kilometers.toString(),
          durationMinutes: durationMinutes,
        });
      } catch (cacheErr) {
        console.error("Failed to cache distance:", cacheErr);
      }

      res.json({ 
        kilometers,
        distance: element.distance.text,
        duration: element.duration.text,
        cached: false
      });
    } catch (error) {
      console.error("Error calculating distance:", error);
      res.status(500).json({ message: "Failed to calculate distance" });
    }
  });

  // ============= USER MANAGEMENT ROUTES =============

  // Get all users (admin only)
  app.get('/api/admin/users', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const users = await storage.getAllUsers();
      res.json(users);
    } catch (error) {
      console.error("Error fetching users:", error);
      res.status(500).json({ message: "Failed to fetch users" });
    }
  });

  // Update user role (principal admin only)
  app.patch('/api/admin/users/:id/role', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      const { role } = req.body;
      const targetUserId = req.params.id;
      const actorId = req.user.claims.sub;

      if (role === undefined || ![USER_ROLES.USER, USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL].includes(role)) {
        return res.status(400).json({ message: "Invalid role" });
      }

      const targetUser = await storage.getUser(targetUserId);
      if (!targetUser) {
        return res.status(404).json({ message: "User not found" });
      }

      const previousRole = targetUser.role;
      const updatedUser = await storage.updateUser(targetUserId, { 
        role, 
        isAdmin: role >= USER_ROLES.ADMIN ? 1 : 0 
      });

      // Create audit log
      await storage.createAuditLog({
        userId: actorId,
        targetUserId,
        action: AUDIT_ACTIONS.USER_ROLE_CHANGED,
        previousValue: { role: previousRole },
        newValue: { role },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json(updatedUser);
    } catch (error) {
      console.error("Error updating user role:", error);
      res.status(500).json({ message: "Failed to update user role" });
    }
  });

  // Disable/enable user (admin only)
  app.patch('/api/admin/users/:id/status', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const { isActive } = req.body;
      const targetUserId = req.params.id;
      const actorId = req.user.claims.sub;

      if (typeof isActive !== 'boolean') {
        return res.status(400).json({ message: "isActive must be a boolean" });
      }

      const targetUser = await storage.getUser(targetUserId);
      if (!targetUser) {
        return res.status(404).json({ message: "User not found" });
      }

      const updatedUser = await storage.updateUser(targetUserId, { isActive });

      // Create audit log
      await storage.createAuditLog({
        userId: actorId,
        targetUserId,
        action: isActive ? AUDIT_ACTIONS.USER_ENABLED : AUDIT_ACTIONS.USER_DISABLED,
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json(updatedUser);
    } catch (error) {
      console.error("Error updating user status:", error);
      res.status(500).json({ message: "Failed to update user status" });
    }
  });

  // Assign foreman to employee (admin/principal only)
  app.patch('/api/admin/users/:id/foreman', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const { foremanUserId } = req.body;
      const targetUserId = req.params.id;
      const actorId = req.user.claims.sub;

      const targetUser = await storage.getUser(targetUserId);
      if (!targetUser) {
        return res.status(404).json({ message: "User not found" });
      }

      const updatedUser = await storage.updateUser(targetUserId, { foremanUserId: foremanUserId || null });

      await storage.createAuditLog({
        userId: actorId,
        targetUserId,
        action: 'foreman_assigned',
        details: { foremanUserId: foremanUserId || null },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json(updatedUser);
    } catch (error) {
      console.error("Error assigning foreman:", error);
      res.status(500).json({ message: "Failed to assign foreman" });
    }
  });

  // Toggle apprentice status (admin/principal only)
  app.patch('/api/admin/users/:id/apprentice', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const { isApprentice } = req.body;
      const targetUserId = req.params.id;
      const actorId = req.user.claims.sub;

      if (typeof isApprentice !== 'boolean') {
        return res.status(400).json({ message: "isApprentice must be a boolean" });
      }

      const targetUser = await storage.getUser(targetUserId);
      if (!targetUser) {
        return res.status(404).json({ message: "User not found" });
      }

      const updatedUser = await storage.updateUser(targetUserId, { isApprentice });

      await storage.createAuditLog({
        userId: actorId,
        targetUserId,
        action: 'apprentice_status_changed',
        details: { isApprentice },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json(updatedUser);
    } catch (error) {
      console.error("Error updating apprentice status:", error);
      res.status(500).json({ message: "Failed to update apprentice status" });
    }
  });

  // ============= PERMISSION ROUTES =============

  app.get('/api/users/:id/file', isAuthenticated, hasPermission(PERMISSION_KEYS.VIEW_USER_FILES), async (req: any, res) => {
    try {
      const targetUserId = req.params.id;
      const targetUser = await storage.getUser(targetUserId);
      if (!targetUser) {
        return res.status(404).json({ message: "User not found" });
      }

      const timesheets = await storage.getTimesheetsByUser(targetUserId);
      const auditLogs = await storage.getAuditLogs({ userId: targetUserId, limit: 200 });
      const permissions = await storage.getUserPermissions(targetUserId);

      res.json({
        user: targetUser,
        timesheets,
        auditLogs,
        permissions,
      });
    } catch (error) {
      console.error("Error fetching user file:", error);
      res.status(500).json({ message: "Failed to fetch user file" });
    }
  });

  // Get user permissions (admin can view all, users can view own)
  app.get('/api/users/:id/permissions', isAuthenticated, async (req: any, res) => {
    try {
      const requesterId = req.user.claims.sub;
      const targetUserId = req.params.id;
      
      const requester = await storage.getUser(requesterId);
      
      // Users can only view their own permissions unless admin/principal
      if (targetUserId !== requesterId && 
          requester?.role !== USER_ROLES.ADMIN && 
          requester?.role !== USER_ROLES.PRINCIPAL) {
        return res.status(403).json({ message: "Cannot view other users' permissions" });
      }

      const permissions = await storage.getUserPermissions(targetUserId);
      res.json(permissions);
    } catch (error) {
      console.error("Error fetching permissions:", error);
      res.status(500).json({ message: "Failed to fetch permissions" });
    }
  });

  // Grant permission (principal admin only)
  app.post('/api/admin/users/:id/permissions', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      const { permission } = req.body;
      const targetUserId = req.params.id;
      const actorId = req.user.claims.sub;

      if (!permission) {
        return res.status(400).json({ message: "Permission is required" });
      }

      const perm = await storage.grantPermission(targetUserId, permission, actorId);

      // Create audit log
      await storage.createAuditLog({
        userId: actorId,
        targetUserId,
        action: AUDIT_ACTIONS.PERMISSION_GRANTED,
        details: { permission },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json(perm);
    } catch (error) {
      console.error("Error granting permission:", error);
      res.status(500).json({ message: "Failed to grant permission" });
    }
  });

  // Revoke permission (principal admin only)
  app.delete('/api/admin/users/:id/permissions/:permission', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      const targetUserId = req.params.id;
      const permission = req.params.permission;
      const actorId = req.user.claims.sub;

      await storage.revokePermission(targetUserId, permission);

      // Create audit log
      await storage.createAuditLog({
        userId: actorId,
        targetUserId,
        action: AUDIT_ACTIONS.PERMISSION_REVOKED,
        details: { permission },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json({ success: true });
    } catch (error) {
      console.error("Error revoking permission:", error);
      res.status(500).json({ message: "Failed to revoke permission" });
    }
  });

  // Apply role template to a user (principal admin only)
  app.post('/api/admin/users/:id/apply-role-template', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      const { template } = req.body;
      const targetUserId = req.params.id;
      const actorId = req.user.claims.sub;

      const ROLE_TEMPLATES: Record<string, { role: number; permissions: string[] }> = {
        employee: {
          role: 0,
          permissions: ['submit_timesheets', 'edit_own_timesheets'],
        },
        senior_employee: {
          role: 0,
          permissions: ['submit_timesheets', 'edit_own_timesheets', 'view_team_timesheets'],
        },
        supervisor: {
          role: 1,
          permissions: ['submit_timesheets', 'edit_own_timesheets', 'approve_timesheets', 'edit_submitted_timesheets', 'view_team_timesheets'],
        },
        admin: {
          role: 1,
          permissions: ['submit_timesheets', 'edit_own_timesheets', 'approve_timesheets', 'edit_submitted_timesheets', 'edit_approved_timesheets', 'create_users', 'disable_users', 'set_employment_dates', 'view_team_timesheets'],
        },
        full_admin: {
          role: 1,
          permissions: Object.values(PERMISSION_KEYS),
        },
      };

      const roleTemplate = ROLE_TEMPLATES[template];
      if (!roleTemplate) {
        return res.status(400).json({ message: "Invalid template. Valid templates: " + Object.keys(ROLE_TEMPLATES).join(', ') });
      }

      // Update user role
      await storage.updateUser(targetUserId, { role: roleTemplate.role, isAdmin: roleTemplate.role >= USER_ROLES.ADMIN ? 1 : 0 });

      // Clear existing permissions
      const existingPerms = await storage.getUserPermissions(targetUserId);
      for (const perm of existingPerms) {
        await storage.revokePermission(targetUserId, perm.permission);
      }

      // Grant template permissions
      for (const permission of roleTemplate.permissions) {
        await storage.grantPermission(targetUserId, permission, actorId);
      }

      await storage.createAuditLog({
        userId: actorId,
        targetUserId,
        action: AUDIT_ACTIONS.USER_ROLE_CHANGED,
        details: { template, role: roleTemplate.role, permissions: roleTemplate.permissions },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json({ message: `Template '${template}' applied successfully`, role: roleTemplate.role, permissions: roleTemplate.permissions });
    } catch (error) {
      console.error("Error applying role template:", error);
      res.status(500).json({ message: "Failed to apply role template" });
    }
  });

  // Bulk approve timesheets (admin only)
  app.post('/api/admin/timesheets/bulk-approve', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const { timesheetIds } = req.body;
      const actorId = req.user.claims.sub;

      if (!Array.isArray(timesheetIds) || timesheetIds.length === 0) {
        return res.status(400).json({ message: "timesheetIds array is required" });
      }

      const results = [];
      for (const id of timesheetIds) {
        try {
          const ts = await storage.getTimesheetById(id);
          if (!ts) {
            results.push({ id, status: 'skipped', reason: 'Not found' });
            continue;
          }
          // Check if foreman approval is required
          const emp = await storage.getUser(ts.userId);
          const needsForeman = !!emp?.foremanUserId;
          const validStatus = needsForeman ? 'foreman_approved' : 'submitted';
          if (ts.status !== validStatus) {
            results.push({ id, status: 'skipped', reason: `Not in ${validStatus} status` });
            continue;
          }
          await storage.updateTimesheet(id, {
            status: 'approved',
            approvedBy: actorId,
            approvedAt: new Date(),
            isLocked: true,
            lockedBy: actorId,
            lockedAt: new Date(),
          } as any);
          await storage.createAuditLog({
            userId: actorId,
            timesheetId: id,
            targetUserId: ts.userId,
            action: AUDIT_ACTIONS.TIMESHEET_APPROVED,
            details: { bulkAction: true },
            ipAddress: getClientIp(req),
            userAgent: req.headers['user-agent'],
          });
          results.push({ id, status: 'approved' });
        } catch (err: any) {
          results.push({ id, status: 'error', reason: err.message });
        }
      }

      res.json({ results, approved: results.filter(r => r.status === 'approved').length, total: timesheetIds.length });
    } catch (error) {
      console.error("Error bulk approving:", error);
      res.status(500).json({ message: "Failed to bulk approve timesheets" });
    }
  });

  // ============= TIMESHEET APPROVAL WORKFLOW ROUTES =============

  // Get pending approval timesheets (admin only)
  app.get('/api/admin/timesheets/pending', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const timesheets = await storage.getPendingApprovalTimesheets();
      res.json(timesheets);
    } catch (error) {
      console.error("Error fetching pending timesheets:", error);
      res.status(500).json({ message: "Failed to fetch pending timesheets" });
    }
  });

  // Workforce summary (admin only)
  app.get('/api/admin/workforce-summary', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const { weekEnding } = req.query;
      const users = await storage.getAllUsers();
      const allTimesheets = await storage.getAllTimesheets({});
      
      // Filter by week if specified
      const timesheets = weekEnding
        ? allTimesheets.filter((ts: any) => ts.weekEnding === weekEnding)
        : allTimesheets;
      
      // Calculate workforce totals
      let totalHours = 0;
      let totalOvertime = 0;
      let totalKilometers = 0;
      let totalSickLeave = 0;
      let totalAnnualLeave = 0;
      
      const submittedCount = timesheets.filter((ts: any) => ts.status === 'submitted').length;
      const approvedCount = timesheets.filter((ts: any) => ts.status === 'approved').length;
      const pendingCount = submittedCount;
      
      timesheets.forEach((ts: any) => {
        if (ts.status === 'approved') {
          totalHours += ts.totalHours || 0;
          totalOvertime += (ts.overtimeR1 || 0) + (ts.overtimeR2 || 0);
          totalKilometers += ts.totalKilometers || 0;
          totalSickLeave += ts.sickLeave || 0;
          totalAnnualLeave += ts.annualLeave || 0;
        }
      });
      
      // Find overdue submissions (users without timesheet for current week)
      const activeUsers = users.filter((u: any) => u.isActive);
      const usersWithTimesheets = new Set(timesheets.map((ts: any) => ts.userId));
      const overdueUsers = activeUsers.filter((u: any) => !usersWithTimesheets.has(u.id));
      
      // Compliance flags
      const complianceFlags = {
        overdueSubmissions: overdueUsers.length,
        pendingApprovals: pendingCount,
        highOvertimeAlerts: timesheets.filter((ts: any) => 
          ((ts.overtimeR1 || 0) + (ts.overtimeR2 || 0)) > 10
        ).length,
      };
      
      res.json({
        totalEmployees: activeUsers.length,
        timesheetStats: {
          submitted: submittedCount,
          approved: approvedCount,
          pending: pendingCount,
        },
        totals: {
          hours: totalHours,
          overtime: totalOvertime,
          kilometers: totalKilometers,
          sickLeave: totalSickLeave,
          annualLeave: totalAnnualLeave,
        },
        complianceFlags,
        overdueUsers: overdueUsers.map((u: any) => ({
          id: u.id,
          name: `${u.firstName} ${u.lastName}`,
          email: u.email,
        })),
      });
    } catch (error) {
      console.error("Error fetching workforce summary:", error);
      res.status(500).json({ message: "Failed to fetch workforce summary" });
    }
  });

  // Get all timesheets (admin only)
  app.get('/api/admin/timesheets', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const { status, limit } = req.query;
      const timesheets = await storage.getAllTimesheets({
        status: status as string,
        limit: limit ? parseInt(limit as string) : undefined
      });
      res.json(timesheets);
    } catch (error) {
      console.error("Error fetching all timesheets:", error);
      res.status(500).json({ message: "Failed to fetch timesheets" });
    }
  });

  // Approve timesheet (admin only) - requires foreman approval first if employee has a foreman
  app.post('/api/admin/timesheets/:id/approve', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const timesheetId = req.params.id;
      const actorId = req.user.claims.sub;

      const timesheet = await storage.getTimesheetById(timesheetId);
      if (!timesheet) {
        return res.status(404).json({ message: "Timesheet not found" });
      }

      // Concurrency check: detect stale data
      if (req.body.expectedUpdatedAt && timesheet.updatedAt) {
        const expected = new Date(req.body.expectedUpdatedAt).getTime();
        const actual = new Date(timesheet.updatedAt).getTime();
        if (actual > expected) {
          return res.status(409).json({ message: "This timesheet has been modified since you opened it. Please refresh and try again." });
        }
      }

      // Check if foreman approval is required
      const employee = await storage.getUser(timesheet.userId);
      const requiresForemanApproval = !!employee?.foremanUserId;

      if (requiresForemanApproval) {
        if (timesheet.status !== TIMESHEET_STATUS.FOREMAN_APPROVED) {
          return res.status(400).json({ message: "Timesheet must be foreman-approved before admin approval" });
        }
      } else {
        if (timesheet.status !== TIMESHEET_STATUS.SUBMITTED) {
          return res.status(400).json({ message: "Timesheet must be in submitted status to approve" });
        }
      }

      const updatedTimesheet = await storage.updateTimesheet(timesheetId, {
        status: TIMESHEET_STATUS.APPROVED,
        approvedBy: actorId,
        approvedAt: new Date(),
        isLocked: true,
        lockedBy: actorId,
        lockedAt: new Date(),
      } as any);

      await storage.createAuditLog({
        userId: actorId,
        timesheetId,
        targetUserId: timesheet.userId,
        action: AUDIT_ACTIONS.TIMESHEET_APPROVED,
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json(updatedTimesheet);
    } catch (error) {
      console.error("Error approving timesheet:", error);
      res.status(500).json({ message: "Failed to approve timesheet" });
    }
  });

  // Reject timesheet (admin only)
  app.post('/api/admin/timesheets/:id/reject', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const timesheetId = req.params.id;
      const { reason } = req.body;
      const actorId = req.user.claims.sub;

      if (!reason) {
        return res.status(400).json({ message: "Rejection reason is required" });
      }

      const timesheet = await storage.getTimesheetById(timesheetId);
      if (!timesheet) {
        return res.status(404).json({ message: "Timesheet not found" });
      }

      const rejectableStatuses = [TIMESHEET_STATUS.SUBMITTED, TIMESHEET_STATUS.FOREMAN_APPROVED];
      if (!rejectableStatuses.includes(timesheet.status as any)) {
        return res.status(400).json({ message: "Timesheet must be in submitted or foreman-approved status to reject" });
      }

      const updatedTimesheet = await storage.updateTimesheet(timesheetId, {
        status: TIMESHEET_STATUS.REJECTED,
        rejectedBy: actorId,
        rejectedAt: new Date(),
        rejectionReason: reason,
      } as any);

      // Create audit log
      await storage.createAuditLog({
        userId: actorId,
        timesheetId,
        targetUserId: timesheet.userId,
        action: AUDIT_ACTIONS.TIMESHEET_REJECTED,
        details: { reason },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json(updatedTimesheet);
    } catch (error) {
      console.error("Error rejecting timesheet:", error);
      res.status(500).json({ message: "Failed to reject timesheet" });
    }
  });

  // Admin edits a timesheet (requires user approval)
  app.post('/api/admin/timesheets/:id/edit', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const timesheetId = req.params.id;
      const { changes, reason } = req.body;
      const actorId = req.user.claims.sub;

      if (!changes || !reason) {
        return res.status(400).json({ message: "Changes and reason are required" });
      }

      const timesheet = await storage.getTimesheetById(timesheetId);
      if (!timesheet) {
        return res.status(404).json({ message: "Timesheet not found" });
      }

      // If admin edit introduces leave days, check if weekReason is needed
      const daysToCheck = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;
      const existingHasLeave = daysToCheck.some(d => {
        const entry = (timesheet as any)[d];
        return entry?.leaveType && entry.leaveType !== 'none';
      });
      const changesIntroduceLeave = daysToCheck.some(d => {
        const changed = changes[d];
        return changed?.leaveType && changed.leaveType !== 'none';
      });
      if (!existingHasLeave && changesIntroduceLeave) {
        if (!changes.weekReason || !String(changes.weekReason).trim()) {
          return res.status(400).json({ message: "Week reason is required when changes introduce leave days" });
        }
        if (changes.weekReason === 'other') {
          if (!changes.weekReasonNotes || String(changes.weekReasonNotes).trim().length < 10) {
            return res.status(400).json({ message: "Please provide notes for the week reason (minimum 10 characters) when 'Other' is selected" });
          }
        }
      }

      // Store original data if not already stored
      const originalData = timesheet.originalData || {
        monday: timesheet.monday,
        tuesday: timesheet.tuesday,
        wednesday: timesheet.wednesday,
        thursday: timesheet.thursday,
        friday: timesheet.friday,
        saturday: timesheet.saturday,
        sunday: timesheet.sunday,
        totalHours: timesheet.totalHours,
        overtimeR1: timesheet.overtimeR1,
        overtimeR2: timesheet.overtimeR2,
        sickLeave: timesheet.sickLeave,
        rdo: timesheet.rdo,
        annualLeave: timesheet.annualLeave,
        totalKilometers: timesheet.totalKilometers,
      };

      const updatedTimesheet = await storage.updateTimesheet(timesheetId, {
        status: TIMESHEET_STATUS.PENDING_EDIT_APPROVAL,
        pendingEditBy: actorId,
        pendingEditAt: new Date(),
        pendingEditData: changes,
        pendingEditReason: reason,
        originalData,
      } as any);

      // Create audit log
      await storage.createAuditLog({
        userId: actorId,
        timesheetId,
        targetUserId: timesheet.userId,
        action: AUDIT_ACTIONS.TIMESHEET_EDIT_REQUESTED,
        details: { reason },
        previousValue: originalData,
        newValue: changes,
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json(updatedTimesheet);
    } catch (error) {
      console.error("Error editing timesheet:", error);
      res.status(500).json({ message: "Failed to edit timesheet" });
    }
  });

  // User approves/rejects an edit to their timesheet
  app.post('/api/timesheets/:id/edit-response', isAuthenticated, async (req: any, res) => {
    try {
      const timesheetId = req.params.id;
      const { approved } = req.body;
      const userId = req.user.claims.sub;

      const timesheet = await storage.getTimesheetById(timesheetId);
      if (!timesheet) {
        return res.status(404).json({ message: "Timesheet not found" });
      }

      // Check that this is the owner of the timesheet
      if (timesheet.userId !== userId) {
        return res.status(403).json({ message: "You can only respond to edits on your own timesheets" });
      }

      if (timesheet.status !== TIMESHEET_STATUS.PENDING_EDIT_APPROVAL) {
        return res.status(400).json({ message: "No pending edit to respond to" });
      }

      if (approved) {
        // Apply the pending changes
        const pendingData = timesheet.pendingEditData as any;
        const editHistory = (timesheet.editHistory as any[]) || [];
        
        // Add to edit history
        editHistory.push({
          editedBy: timesheet.pendingEditBy,
          editedAt: timesheet.pendingEditAt?.toISOString(),
          changes: pendingData,
          reason: timesheet.pendingEditReason,
          approvedBy: userId,
          approvedAt: new Date().toISOString(),
        });

        // After employee acknowledges admin edit, reset to SUBMITTED for foreman re-approval
        const updatedTimesheet = await storage.updateTimesheet(timesheetId, {
          ...pendingData,
          status: TIMESHEET_STATUS.SUBMITTED,
          approvedBy: null,
          approvedAt: null,
          pendingEditBy: null,
          pendingEditAt: null,
          pendingEditData: null,
          pendingEditReason: null,
          editApprovedBy: userId,
          editApprovedAt: new Date(),
          editHistory,
        } as any);

        // Create audit log
        await storage.createAuditLog({
          userId,
          timesheetId,
          action: AUDIT_ACTIONS.TIMESHEET_EDIT_APPROVED,
          ipAddress: getClientIp(req),
          userAgent: req.headers['user-agent'],
        });

        res.json(updatedTimesheet);
      } else {
        // Reject the edit - revert to original status
        const updatedTimesheet = await storage.updateTimesheet(timesheetId, {
          status: TIMESHEET_STATUS.APPROVED, // Back to approved
          pendingEditBy: null,
          pendingEditAt: null,
          pendingEditData: null,
          pendingEditReason: null,
        } as any);

        // Create audit log
        await storage.createAuditLog({
          userId,
          timesheetId,
          action: AUDIT_ACTIONS.TIMESHEET_EDIT_REJECTED,
          ipAddress: getClientIp(req),
          userAgent: req.headers['user-agent'],
        });

        res.json(updatedTimesheet);
      }
    } catch (error) {
      console.error("Error responding to edit:", error);
      res.status(500).json({ message: "Failed to respond to edit" });
    }
  });

  // Lock/unlock timesheet (admin only)
  app.post('/api/admin/timesheets/:id/lock', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const timesheetId = req.params.id;
      const { lock } = req.body;
      const actorId = req.user.claims.sub;

      const timesheet = await storage.getTimesheetById(timesheetId);
      if (!timesheet) {
        return res.status(404).json({ message: "Timesheet not found" });
      }

      const updatedTimesheet = await storage.updateTimesheet(timesheetId, {
        isLocked: lock,
        lockedBy: lock ? actorId : null,
        lockedAt: lock ? new Date() : null,
      } as any);

      // Create audit log
      await storage.createAuditLog({
        userId: actorId,
        timesheetId,
        targetUserId: timesheet.userId,
        action: lock ? AUDIT_ACTIONS.TIMESHEET_LOCKED : AUDIT_ACTIONS.TIMESHEET_UNLOCKED,
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json(updatedTimesheet);
    } catch (error) {
      console.error("Error locking/unlocking timesheet:", error);
      res.status(500).json({ message: "Failed to lock/unlock timesheet" });
    }
  });

  // ============= FOREMAN ROUTES =============

  // Get foreman inbox - timesheets submitted by assigned employees
  app.get('/api/foreman/inbox', isAuthenticated, isForeman, async (req: any, res) => {
    try {
      const foremanId = req.user.claims.sub;
      const timesheets = await storage.getTimesheetsForForeman(foremanId);
      res.json(timesheets);
    } catch (error) {
      console.error("Error fetching foreman inbox:", error);
      res.status(500).json({ message: "Failed to fetch foreman inbox" });
    }
  });

  // Get foreman's assigned employees
  app.get('/api/foreman/employees', isAuthenticated, isForeman, async (req: any, res) => {
    try {
      const foremanId = req.user.claims.sub;
      const employees = await storage.getEmployeesByForeman(foremanId);
      res.json(employees);
    } catch (error) {
      console.error("Error fetching foreman employees:", error);
      res.status(500).json({ message: "Failed to fetch foreman employees" });
    }
  });

  // Foreman approves a timesheet
  app.post('/api/foreman/timesheets/:id/approve', isAuthenticated, isForeman, async (req: any, res) => {
    try {
      const timesheetId = req.params.id;
      const foremanId = req.user.claims.sub;

      const timesheet = await storage.getTimesheetById(timesheetId);
      if (!timesheet) {
        return res.status(404).json({ message: "Timesheet not found" });
      }

      if (timesheet.status !== TIMESHEET_STATUS.SUBMITTED) {
        return res.status(400).json({ message: "Timesheet must be in submitted status" });
      }

      // Concurrency check: detect stale data
      if (req.body.expectedUpdatedAt && timesheet.updatedAt) {
        const expected = new Date(req.body.expectedUpdatedAt).getTime();
        const actual = new Date(timesheet.updatedAt).getTime();
        if (actual > expected) {
          return res.status(409).json({ message: "This timesheet has been modified since you opened it. Please refresh and try again." });
        }
      }

      // Verify this foreman is assigned to this employee
      const employee = await storage.getUser(timesheet.userId);
      if (!employee || employee.foremanUserId !== foremanId) {
        return res.status(403).json({ message: "You are not the assigned foreman for this employee" });
      }

      const updatedTimesheet = await storage.updateTimesheet(timesheetId, {
        status: TIMESHEET_STATUS.FOREMAN_APPROVED,
        foremanApprovedBy: foremanId,
        foremanApprovedAt: new Date(),
      } as any);

      await storage.createAuditLog({
        userId: foremanId,
        timesheetId,
        targetUserId: timesheet.userId,
        action: AUDIT_ACTIONS.TIMESHEET_FOREMAN_APPROVED,
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json(updatedTimesheet);
    } catch (error) {
      console.error("Error foreman approving timesheet:", error);
      res.status(500).json({ message: "Failed to approve timesheet" });
    }
  });

  // Foreman rejects a timesheet
  app.post('/api/foreman/timesheets/:id/reject', isAuthenticated, isForeman, async (req: any, res) => {
    try {
      const timesheetId = req.params.id;
      const { reason } = req.body;
      const foremanId = req.user.claims.sub;

      if (!reason) {
        return res.status(400).json({ message: "Rejection reason is required" });
      }

      const timesheet = await storage.getTimesheetById(timesheetId);
      if (!timesheet) {
        return res.status(404).json({ message: "Timesheet not found" });
      }

      if (timesheet.status !== TIMESHEET_STATUS.SUBMITTED) {
        return res.status(400).json({ message: "Timesheet must be in submitted status" });
      }

      // Verify this foreman is assigned to this employee
      const employee = await storage.getUser(timesheet.userId);
      if (!employee || employee.foremanUserId !== foremanId) {
        return res.status(403).json({ message: "You are not the assigned foreman for this employee" });
      }

      const updatedTimesheet = await storage.updateTimesheet(timesheetId, {
        status: TIMESHEET_STATUS.REJECTED,
        foremanRejectedBy: foremanId,
        foremanRejectedAt: new Date(),
        foremanRejectionReason: reason,
        rejectedBy: foremanId,
        rejectedAt: new Date(),
        rejectionReason: reason,
      } as any);

      await storage.createAuditLog({
        userId: foremanId,
        timesheetId,
        targetUserId: timesheet.userId,
        action: AUDIT_ACTIONS.TIMESHEET_FOREMAN_REJECTED,
        details: { reason },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json(updatedTimesheet);
    } catch (error) {
      console.error("Error foreman rejecting timesheet:", error);
      res.status(500).json({ message: "Failed to reject timesheet" });
    }
  });

  // ============= ADMIN FLAGS ROUTES =============

  // Get admin flags
  app.get('/api/admin/flags', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const { status, flagType } = req.query;
      const flags = await storage.getAdminFlags({ 
        status: status as string, 
        flagType: flagType as string 
      });
      res.json(flags);
    } catch (error) {
      console.error("Error fetching admin flags:", error);
      res.status(500).json({ message: "Failed to fetch admin flags" });
    }
  });

  // Resolve an admin flag
  app.post('/api/admin/flags/:id/resolve', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const flagId = req.params.id;
      const actorId = req.user.claims.sub;

      const flag = await storage.resolveAdminFlag(flagId, actorId);

      await storage.createAuditLog({
        userId: actorId,
        action: AUDIT_ACTIONS.ADMIN_FLAG_RESOLVED,
        details: { flagId, flagType: flag.flagType },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json(flag);
    } catch (error) {
      console.error("Error resolving admin flag:", error);
      res.status(500).json({ message: "Failed to resolve admin flag" });
    }
  });

  // ============= PRINCIPAL ADMIN OVERRIDE ROUTES =============
  
  // Principal force approve timesheet (bypasses normal workflow)
  app.post('/api/principal/timesheets/:id/force-approve', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      const timesheetId = req.params.id;
      const { reason } = req.body;
      const actorId = req.user.claims.sub;

      if (!reason) {
        return res.status(400).json({ message: "Reason is required for force approval" });
      }

      const timesheet = await storage.getTimesheetById(timesheetId);
      if (!timesheet) {
        return res.status(404).json({ message: "Timesheet not found" });
      }

      const updatedTimesheet = await storage.updateTimesheet(timesheetId, {
        status: TIMESHEET_STATUS.APPROVED,
        approvedBy: actorId,
        approvedAt: new Date(),
        pendingEditBy: null,
        pendingEditData: null,
        pendingEditReason: null,
      } as any);

      await storage.createAuditLog({
        userId: actorId,
        timesheetId,
        targetUserId: timesheet.userId,
        action: 'PRINCIPAL_FORCE_APPROVE',
        details: { reason, originalStatus: timesheet.status },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json(updatedTimesheet);
    } catch (error) {
      console.error("Error force approving timesheet:", error);
      res.status(500).json({ message: "Failed to force approve timesheet" });
    }
  });

  // Principal force unlock timesheet
  app.post('/api/principal/timesheets/:id/force-unlock', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      const timesheetId = req.params.id;
      const { reason } = req.body;
      const actorId = req.user.claims.sub;

      if (!reason) {
        return res.status(400).json({ message: "Reason is required for force unlock" });
      }

      const timesheet = await storage.getTimesheetById(timesheetId);
      if (!timesheet) {
        return res.status(404).json({ message: "Timesheet not found" });
      }

      const updatedTimesheet = await storage.updateTimesheet(timesheetId, {
        isLocked: false,
        lockedBy: null,
        lockedAt: null,
      } as any);

      await storage.createAuditLog({
        userId: actorId,
        timesheetId,
        targetUserId: timesheet.userId,
        action: 'PRINCIPAL_FORCE_UNLOCK',
        details: { reason, wasLockedBy: timesheet.lockedBy },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json(updatedTimesheet);
    } catch (error) {
      console.error("Error force unlocking timesheet:", error);
      res.status(500).json({ message: "Failed to force unlock timesheet" });
    }
  });

  // Principal override timesheet values (direct edit without user approval)
  app.post('/api/principal/timesheets/:id/override', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      const timesheetId = req.params.id;
      const { changes, reason } = req.body;
      const actorId = req.user.claims.sub;

      if (!changes || !reason) {
        return res.status(400).json({ message: "Changes and reason are required" });
      }

      const timesheet = await storage.getTimesheetById(timesheetId);
      if (!timesheet) {
        return res.status(404).json({ message: "Timesheet not found" });
      }

      // Store previous values
      const previousValues = {
        monday: timesheet.monday,
        tuesday: timesheet.tuesday,
        wednesday: timesheet.wednesday,
        thursday: timesheet.thursday,
        friday: timesheet.friday,
        saturday: timesheet.saturday,
        sunday: timesheet.sunday,
        totalHours: timesheet.totalHours,
        overtimeR1: timesheet.overtimeR1,
        overtimeR2: timesheet.overtimeR2,
        sickLeave: timesheet.sickLeave,
        rdo: timesheet.rdo,
        annualLeave: timesheet.annualLeave,
        totalKilometers: timesheet.totalKilometers,
      };

      // Append to edit history
      const editHistory = Array.isArray(timesheet.editHistory) ? [...timesheet.editHistory] : [];
      editHistory.push({
        editedBy: actorId,
        editedAt: new Date().toISOString(),
        reason,
        previousValues,
        newValues: changes,
        type: 'principal_override',
      });

      const updatedTimesheet = await storage.updateTimesheet(timesheetId, {
        ...changes,
        editHistory,
        originalData: timesheet.originalData || previousValues,
      } as any);

      await storage.createAuditLog({
        userId: actorId,
        timesheetId,
        targetUserId: timesheet.userId,
        action: 'PRINCIPAL_OVERRIDE_EDIT',
        details: { reason },
        previousValue: previousValues,
        newValue: changes,
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json(updatedTimesheet);
    } catch (error) {
      console.error("Error overriding timesheet:", error);
      res.status(500).json({ message: "Failed to override timesheet" });
    }
  });

  // Principal reset user status
  app.post('/api/principal/users/:id/reset', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      const targetUserId = req.params.id;
      const { reason } = req.body;
      const actorId = req.user.claims.sub;

      if (!reason) {
        return res.status(400).json({ message: "Reason is required" });
      }

      const targetUser = await storage.getUser(targetUserId);
      if (!targetUser) {
        return res.status(404).json({ message: "User not found" });
      }

      // Reset user to default employee state
      const updatedUser = await storage.updateUser(targetUserId, {
        role: USER_ROLES.USER,
        isActive: true,
      });

      // Revoke all custom permissions
      const userPermissions = await storage.getUserPermissions(targetUserId);
      for (const perm of userPermissions) {
        await storage.revokePermission(targetUserId, perm.permission);
      }

      await storage.createAuditLog({
        userId: actorId,
        targetUserId,
        action: 'PRINCIPAL_USER_RESET',
        details: { reason, previousRole: targetUser.role, previousActive: targetUser.isActive },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json(updatedUser);
    } catch (error) {
      console.error("Error resetting user:", error);
      res.status(500).json({ message: "Failed to reset user" });
    }
  });

  // ============= AUDIT LOG ROUTES =============

  // Get audit logs (admin only, principal can view all)
  app.get('/api/admin/audit-logs', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const { userId, timesheetId, limit } = req.query;
      const logs = await storage.getAuditLogs({
        userId: userId as string,
        timesheetId: timesheetId as string,
        limit: limit ? parseInt(limit as string) : 100
      });
      res.json(logs);
    } catch (error) {
      console.error("Error fetching audit logs:", error);
      res.status(500).json({ message: "Failed to fetch audit logs" });
    }
  });

  // Get permission keys list (for admin UI)
  app.get('/api/admin/permission-keys', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    res.json(PERMISSION_KEYS);
  });

  // Get user roles list (for admin UI)
  app.get('/api/admin/user-roles', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    res.json(USER_ROLES);
  });

  // Export timesheet as CSV
  app.get('/api/timesheets/:id/export/csv', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const timesheetId = req.params.id;
      
      const timesheet = await storage.getTimesheetById(timesheetId);
      if (!timesheet) {
        return res.status(404).json({ message: "Timesheet not found" });
      }
      
      // Check permission - user can export their own, admin can export any
      const user = await storage.getUser(userId);
      if (timesheet.userId !== userId && user?.role !== USER_ROLES.ADMIN && user?.role !== USER_ROLES.PRINCIPAL) {
        return res.status(403).json({ message: "Cannot export other users' timesheets" });
      }
      
      // Generate CSV
      const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
      const dayLabels = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
      
      let csv = 'Day,Day Type,Start,Finish,Hours,Jobs,Total KM,Leave Type,Comments\n';
      
      days.forEach((day, index) => {
        const entry = (timesheet as any)[day] || {};
        const jobs = entry.jobs?.map((j: any) => `${j.jobNo || ''} - ${j.location || ''}`).join('; ') || '';
        csv += `${dayLabels[index]},${entry.dayType || 'workday'},${entry.start || ''},${entry.finish || ''},${entry.hours || 0},"${jobs}",${entry.totalKilometers || 0},${entry.leaveType || 'none'},"${entry.comments || ''}"\n`;
      });
      
      csv += `\nSummary\n`;
      csv += `Employee,${timesheet.employeeName}\n`;
      csv += `Week Ending,${timesheet.weekEnding}\n`;
      csv += `Total Hours,${timesheet.totalHours || 0}\n`;
      csv += `Overtime R1,${timesheet.overtimeR1 || 0}\n`;
      csv += `Overtime R2,${timesheet.overtimeR2 || 0}\n`;
      csv += `Total Kilometers,${timesheet.totalKilometers || 0}\n`;
      csv += `Status,${timesheet.status}\n`;
      if (timesheet.weekReason) {
        csv += `Week Reason,${timesheet.weekReason}\n`;
        if (timesheet.weekReasonNotes) {
          csv += `Week Reason Notes,"${timesheet.weekReasonNotes}"\n`;
        }
      }

      // OT breakdown from stored pay breakdown
      const pb = (timesheet as any).payBreakdown;
      if (pb) {
        csv += `\nOvertime Breakdown\n`;
        csv += `Ordinary Hours,${pb.ordinaryHours || 0}\n`;
        csv += `OT Band 1 Hours,${pb.otHoursBand1 || 0}\n`;
        csv += `OT Band 2 Hours,${pb.otHoursBand2 || 0}\n`;
        csv += `Ordinary Pay,${pb.ordinaryPay || 0}\n`;
        csv += `OT Band 1 Pay,${pb.otPayBand1 || 0}\n`;
        csv += `OT Band 2 Pay,${pb.otPayBand2 || 0}\n`;
        csv += `Total Pay,${pb.totalPay || 0}\n`;
      }

      const policySnapshot = (timesheet as any).overtimePolicySnapshot;
      if (policySnapshot) {
        csv += `Policy Applied,"${policySnapshot.policyName}"\n`;
      }

      if (timesheet.approvedAt) {
        csv += `Approved At,${new Date(timesheet.approvedAt).toISOString()}\n`;
      }
      
      // Log export
      await storage.createAuditLog({
        userId,
        timesheetId,
        action: 'export_csv',
        details: { format: 'csv' },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });
      
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="timesheet-${timesheet.weekEnding}.csv"`);
      res.send(csv);
    } catch (error) {
      console.error("Failed to export CSV:", error);
      res.status(500).json({ message: "Failed to export timesheet" });
    }
  });

  // Export timesheet as PDF
  app.get('/api/timesheets/:id/export/pdf', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const timesheetId = req.params.id;
      
      const timesheet = await storage.getTimesheetById(timesheetId);
      if (!timesheet) {
        return res.status(404).json({ message: "Timesheet not found" });
      }
      
      // Check permission
      const user = await storage.getUser(userId);
      if (timesheet.userId !== userId && user?.role !== USER_ROLES.ADMIN && user?.role !== USER_ROLES.PRINCIPAL) {
        return res.status(403).json({ message: "Cannot export other users' timesheets" });
      }
      
      // Dynamic import for PDFKit
      const PDFDocument = (await import('pdfkit')).default;
      const doc = new PDFDocument({ margin: 50 });
      
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="timesheet-${timesheet.weekEnding}.pdf"`);
      
      doc.pipe(res);
      
      // Header
      doc.fontSize(20).text('Prestige Plumbing & Drains', { align: 'center' });
      doc.fontSize(16).text('Weekly Timesheet', { align: 'center' });
      doc.moveDown();
      
      // Employee info
      doc.fontSize(12);
      doc.text(`Employee: ${timesheet.employeeName}`);
      doc.text(`Week Ending: ${timesheet.weekEnding}`);
      doc.text(`Status: ${timesheet.status?.toUpperCase()}`);
      if (timesheet.weekReason) {
        const reasonLabel = timesheet.weekReason.replace(/_/g, ' ').replace(/\b\w/g, (l: string) => l.toUpperCase());
        doc.text(`Week Reason: ${reasonLabel}`);
        if (timesheet.weekReasonNotes) {
          doc.text(`Week Reason Notes: ${timesheet.weekReasonNotes}`);
        }
      }
      doc.moveDown();
      
      // Daily entries table
      const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
      const dayLabels = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
      
      doc.fontSize(10);
      doc.text('Day', 50, doc.y, { continued: true, width: 70 });
      doc.text('Start', 120, doc.y, { continued: true, width: 50 });
      doc.text('Finish', 170, doc.y, { continued: true, width: 50 });
      doc.text('Hours', 220, doc.y, { continued: true, width: 40 });
      doc.text('KM', 260, doc.y, { continued: true, width: 40 });
      doc.text('Leave', 300, doc.y);
      doc.moveDown(0.5);
      
      doc.moveTo(50, doc.y).lineTo(550, doc.y).stroke();
      doc.moveDown(0.5);
      
      days.forEach((day, index) => {
        const entry = (timesheet as any)[day] || {};
        doc.text(dayLabels[index], 50, doc.y, { continued: true, width: 70 });
        doc.text(entry.start || '-', 120, doc.y, { continued: true, width: 50 });
        doc.text(entry.finish || '-', 170, doc.y, { continued: true, width: 50 });
        doc.text(String(entry.hours || 0), 220, doc.y, { continued: true, width: 40 });
        doc.text(String(entry.totalKilometers || 0), 260, doc.y, { continued: true, width: 40 });
        doc.text(entry.leaveType || '-', 300, doc.y);
        doc.moveDown(0.3);
      });
      
      doc.moveDown();
      doc.moveTo(50, doc.y).lineTo(550, doc.y).stroke();
      doc.moveDown();
      
      // Summary
      doc.fontSize(12).text('Summary', { underline: true });
      doc.fontSize(10);
      doc.text(`Total Hours: ${timesheet.totalHours || 0}`);
      doc.text(`Overtime R1: ${timesheet.overtimeR1 || 0}`);
      doc.text(`Overtime R2: ${timesheet.overtimeR2 || 0}`);
      doc.text(`Sick Leave: ${timesheet.sickLeave || 0}`);
      doc.text(`Annual Leave: ${timesheet.annualLeave || 0}`);
      doc.text(`RDO: ${timesheet.rdo || 0}`);
      doc.text(`Total Kilometers: ${timesheet.totalKilometers || 0}`);
      
      doc.moveDown(2);
      
      // Signatures section
      if (timesheet.employeeSignature) {
        doc.text('Employee Signature: [Signed]');
      }
      if (timesheet.signatureDate) {
        doc.text(`Signature Date: ${timesheet.signatureDate}`);
      }
      
      // Employee declaration
      if (timesheet.employeeDeclaration) {
        doc.moveDown();
        doc.fontSize(8).text('I declare that the information provided in this timesheet is true and accurate.');
      }
      
      // Footer with submission info
      doc.moveDown(2);
      doc.fontSize(8);
      if (timesheet.submittedAt) {
        doc.text(`Submitted: ${new Date(timesheet.submittedAt).toLocaleString()}`);
      }
      if (timesheet.approvedAt) {
        doc.text(`Approved: ${new Date(timesheet.approvedAt).toLocaleString()}`);
      }
      
      doc.end();
      
      // Log export
      await storage.createAuditLog({
        userId,
        timesheetId,
        action: 'export_pdf',
        details: { format: 'pdf' },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });
      
    } catch (error) {
      console.error("Failed to export PDF:", error);
      res.status(500).json({ message: "Failed to export timesheet" });
    }
  });

  // Export multiple timesheets as combined PDF (admin only)
  app.post('/api/admin/timesheets/export/pdf', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { timesheetIds, weekEnding } = req.body;
      
      if (!timesheetIds || !Array.isArray(timesheetIds) || timesheetIds.length === 0) {
        return res.status(400).json({ message: "No timesheets selected for export" });
      }
      
      const PDFDocument = (await import('pdfkit')).default;
      const doc = new PDFDocument({ margin: 50 });
      
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="timesheets-${weekEnding || 'combined'}.pdf"`);
      
      doc.pipe(res);
      
      const pdfStatusFilter = req.body.statusFilter !== undefined ? req.body.statusFilter : TIMESHEET_STATUS.APPROVED;
      let pageIndex = 0;
      for (let i = 0; i < timesheetIds.length; i++) {
        const timesheet = await storage.getTimesheetById(timesheetIds[i]);
        if (!timesheet) continue;

        // Status filtering: default to Approved only
        if (pdfStatusFilter && timesheet.status !== pdfStatusFilter) continue;
        
        if (pageIndex > 0) {
          doc.addPage();
        }
        pageIndex++;
        
        // Header
        doc.fontSize(20).text('Prestige Plumbing & Drains', { align: 'center' });
        doc.fontSize(16).text('Weekly Timesheet', { align: 'center' });
        doc.moveDown();
        
        // Employee info
        doc.fontSize(12);
        doc.text(`Employee: ${timesheet.employeeName}`);
        doc.text(`Week Ending: ${timesheet.weekEnding}`);
        doc.text(`Status: ${timesheet.status?.toUpperCase()}`);
        doc.moveDown();
        
        // Daily entries
        const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
        const dayLabels = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
        
        doc.fontSize(10);
        days.forEach((day, index) => {
          const entry = (timesheet as any)[day] || {};
          doc.text(`${dayLabels[index]}: ${entry.start || '-'} - ${entry.finish || '-'} (${entry.hours || 0}h)`);
        });
        
        doc.moveDown();
        doc.text(`Total Hours: ${timesheet.totalHours || 0}`);
        doc.text(`Total Kilometers: ${timesheet.totalKilometers || 0}`);
      }
      
      doc.end();
      
      // Log export
      await storage.createAuditLog({
        userId,
        action: 'export_combined_pdf',
        details: { timesheetIds, count: timesheetIds.length },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });
      
    } catch (error) {
      console.error("Failed to export combined PDF:", error);
      res.status(500).json({ message: "Failed to export timesheets" });
    }
  });

  // Export timesheets as CSV (admin only - payroll export)
  app.post('/api/admin/timesheets/export/csv', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { timesheetIds, weekEnding } = req.body;
      
      if (!timesheetIds || !Array.isArray(timesheetIds) || timesheetIds.length === 0) {
        return res.status(400).json({ message: "No timesheets selected for export" });
      }
      
      let csv = 'Employee,Week Ending,Mon Hours,Mon DayType,Tue Hours,Tue DayType,Wed Hours,Wed DayType,Thu Hours,Thu DayType,Fri Hours,Fri DayType,Sat Hours,Sat DayType,Sun Hours,Sun DayType,Total Hours,Ordinary Hours,OT Band1 Hours,OT Band2 Hours,Ordinary Pay,OT Band1 Pay,OT Band2 Pay,Total Pay,Overtime R1,Overtime R2,Sick Leave,Annual Leave,RDO,Total KM,Status,Policy Name,Approved At,Approved By\n';
      
      const dayKeys = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
      
      for (const id of timesheetIds) {
        const ts = await storage.getTimesheetById(id);
        if (!ts) continue;

        // Status filtering: default to Approved only unless explicitly overridden
        const statusFilter = req.body.statusFilter !== undefined ? req.body.statusFilter : TIMESHEET_STATUS.APPROVED;
        if (statusFilter && ts.status !== statusFilter) continue;
        
        const dayData = dayKeys.map(d => {
          const e = (ts as any)[d] || {};
          return { hours: e.hours || 0, dayType: e.dayType || 'workday' };
        });

        const pb = (ts as any).payBreakdown || {};
        const policySnapshot = (ts as any).overtimePolicySnapshot;
        const policyName = policySnapshot?.policyName || '';
        const approvedAt = ts.approvedAt ? new Date(ts.approvedAt).toISOString() : '';
        const approvedBy = (ts as any).approvedBy || '';
        
        const dayColumns = dayData.map(d => `${d.hours},${d.dayType}`).join(',');
        csv += `"${ts.employeeName}",${ts.weekEnding},${dayColumns},${ts.totalHours || 0},${pb.ordinaryHours || ''},${pb.otHoursBand1 || ''},${pb.otHoursBand2 || ''},${pb.ordinaryPay || ''},${pb.otPayBand1 || ''},${pb.otPayBand2 || ''},${pb.totalPay || ''},${ts.overtimeR1 || 0},${ts.overtimeR2 || 0},${ts.sickLeave || 0},${ts.annualLeave || 0},${ts.rdo || 0},${ts.totalKilometers || 0},${ts.status},"${policyName}",${approvedAt},"${approvedBy}"\n`;
      }
      
      // Log export
      await storage.createAuditLog({
        userId,
        action: 'export_payroll_csv',
        details: { timesheetIds, count: timesheetIds.length },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });
      
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="payroll-${weekEnding || 'export'}.csv"`);
      res.send(csv);
    } catch (error) {
      console.error("Failed to export CSV:", error);
      res.status(500).json({ message: "Failed to export timesheets" });
    }
  });

  // ============= XERO INTEGRATION ROUTES =============

  // Link employee to Xero (principal only)
  app.post('/api/admin/users/:id/xero-link', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      const principalId = req.user.claims.sub;
      const targetUserId = req.params.id;
      const { xeroEmployeeId, employmentType, payCategory } = req.body;

      if (!xeroEmployeeId) {
        return res.status(400).json({ message: "Xero Employee ID is required" });
      }

      const targetUser = await storage.getUser(targetUserId);
      if (!targetUser) {
        return res.status(404).json({ message: "User not found" });
      }

      const previousXeroId = targetUser.xeroEmployeeId;

      // Update user with Xero link
      await storage.updateUserXeroLink(targetUserId, {
        xeroEmployeeId,
        employmentType,
        payCategory,
        xeroLinkedBy: principalId,
        xeroLinkedAt: new Date(),
      });

      // Log the action
      await storage.createAuditLog({
        userId: principalId,
        targetUserId,
        action: AUDIT_ACTIONS.XERO_EMPLOYEE_LINKED,
        previousValue: previousXeroId ? { xeroEmployeeId: previousXeroId } : null,
        newValue: { xeroEmployeeId, employmentType, payCategory },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json({ message: "Xero link updated successfully" });
    } catch (error) {
      console.error("Failed to link Xero employee:", error);
      res.status(500).json({ message: "Failed to update Xero link" });
    }
  });

  // Unlink employee from Xero (principal only)
  app.delete('/api/admin/users/:id/xero-link', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      const principalId = req.user.claims.sub;
      const targetUserId = req.params.id;

      const targetUser = await storage.getUser(targetUserId);
      if (!targetUser) {
        return res.status(404).json({ message: "User not found" });
      }

      const previousXeroId = targetUser.xeroEmployeeId;

      // Remove Xero link
      await storage.updateUserXeroLink(targetUserId, {
        xeroEmployeeId: null,
        xeroLinkedBy: null,
        xeroLinkedAt: null,
      });

      // Log the action
      await storage.createAuditLog({
        userId: principalId,
        targetUserId,
        action: AUDIT_ACTIONS.XERO_EMPLOYEE_UNLINKED,
        previousValue: { xeroEmployeeId: previousXeroId },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json({ message: "Xero link removed successfully" });
    } catch (error) {
      console.error("Failed to unlink Xero employee:", error);
      res.status(500).json({ message: "Failed to remove Xero link" });
    }
  });

  // Get pay item mappings
  app.get('/api/admin/xero/pay-items', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const mappings = await storage.getXeroPayItemMappings();
      res.json(mappings);
    } catch (error) {
      console.error("Failed to get pay item mappings:", error);
      res.status(500).json({ message: "Failed to get pay item mappings" });
    }
  });

  // Update pay item mapping (principal only)
  app.post('/api/admin/xero/pay-items', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      const principalId = req.user.claims.sub;
      const { timesheetCategory, xeroEarningsRateId, xeroEarningsRateName } = req.body;

      if (!timesheetCategory) {
        return res.status(400).json({ message: "Timesheet category is required" });
      }

      await storage.upsertXeroPayItemMapping({
        timesheetCategory,
        xeroEarningsRateId,
        xeroEarningsRateName,
        createdBy: principalId,
      });

      // Log the action
      await storage.createAuditLog({
        userId: principalId,
        action: AUDIT_ACTIONS.XERO_PAY_ITEM_MAPPED,
        details: { timesheetCategory, xeroEarningsRateId, xeroEarningsRateName },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json({ message: "Pay item mapping updated successfully" });
    } catch (error) {
      console.error("Failed to update pay item mapping:", error);
      res.status(500).json({ message: "Failed to update pay item mapping" });
    }
  });

  // Get payroll readiness status
  app.get('/api/admin/xero/payroll-readiness', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const { weekEnding } = req.query;
      
      // Get approved timesheets for the period
      const approvedTimesheets = await storage.getApprovedTimesheetsForPayroll(weekEnding as string);
      
      // Get all users with Xero links
      const users = await storage.getAllUsers();
      const linkedUsers = users.filter(u => u.xeroEmployeeId);
      const unlinkedUsers = users.filter(u => u.isActive && !u.xeroEmployeeId);
      
      // Get pay item mappings
      const mappings = await storage.getXeroPayItemMappings();
      const mappedCategories = mappings.filter(m => m.xeroEarningsRateId).map(m => m.timesheetCategory);
      
      // Check for missing mappings
      const requiredCategories = ['ordinary_hours', 'overtime_1_5x', 'overtime_2x', 'sick_leave', 'annual_leave', 'rdo'];
      const missingMappings = requiredCategories.filter(c => !mappedCategories.includes(c));
      
      // Check timesheets for issues
      const issues: any[] = [];
      const readyTimesheets: any[] = [];
      
      for (const ts of approvedTimesheets) {
        const user = users.find(u => u.id === ts.userId);
        
        if (!user?.xeroEmployeeId) {
          issues.push({
            type: 'unlinked_employee',
            timesheetId: ts.id,
            employeeName: ts.employeeName,
            message: `${ts.employeeName} is not linked to Xero`
          });
        } else if (ts.payrollExportedAt) {
          issues.push({
            type: 'already_exported',
            timesheetId: ts.id,
            employeeName: ts.employeeName,
            message: `${ts.employeeName}'s timesheet was already exported`
          });
        } else {
          readyTimesheets.push({
            ...ts,
            xeroEmployeeId: user.xeroEmployeeId
          });
        }
      }
      
      res.json({
        readyCount: readyTimesheets.length,
        readyTimesheets,
        issues,
        linkedUsersCount: linkedUsers.length,
        unlinkedUsers: unlinkedUsers.map(u => ({ id: u.id, name: `${u.firstName} ${u.lastName}`, email: u.email })),
        missingMappings,
        canExport: readyTimesheets.length > 0 && missingMappings.length === 0
      });
    } catch (error) {
      console.error("Failed to get payroll readiness:", error);
      res.status(500).json({ message: "Failed to get payroll readiness" });
    }
  });

  // Export to Xero-compatible CSV
  app.post('/api/admin/xero/export', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { timesheetIds, payPeriodStart, payPeriodEnd } = req.body;

      if (!timesheetIds || !Array.isArray(timesheetIds) || timesheetIds.length === 0) {
        return res.status(400).json({ message: "No timesheets selected for export" });
      }

      // Validate all timesheets are exportable
      const users = await storage.getAllUsers();
      const mappings = await storage.getXeroPayItemMappings();
      const mappingMap = new Map(mappings.map(m => [m.timesheetCategory, m]));

      const exportData: any[] = [];
      const employeeIds: string[] = [];
      let totalOrdinaryHours = 0;
      let totalOvertimeHours = 0;
      let totalLeaveHours = 0;

      for (const tsId of timesheetIds) {
        const ts = await storage.getTimesheetById(tsId);
        if (!ts) {
          return res.status(400).json({ message: `Timesheet ${tsId} not found` });
        }

        if (ts.status !== 'approved') {
          return res.status(400).json({ message: `Timesheet for ${ts.employeeName} is not approved` });
        }

        const user = users.find(u => u.id === ts.userId);
        if (!user?.xeroEmployeeId) {
          return res.status(400).json({ message: `${ts.employeeName} is not linked to Xero` });
        }

        employeeIds.push(ts.userId);
        
        // Calculate totals
        const ordinaryHours = parseFloat(String(ts.totalHours || 0));
        const overtimeHours = parseFloat(String(ts.overtimeR1 || 0)) + parseFloat(String(ts.overtimeR2 || 0));
        const leaveHours = parseFloat(String(ts.sickLeave || 0)) + parseFloat(String(ts.annualLeave || 0)) + parseFloat(String(ts.rdo || 0));
        
        totalOrdinaryHours += ordinaryHours;
        totalOvertimeHours += overtimeHours;
        totalLeaveHours += leaveHours;

        exportData.push({
          xeroEmployeeId: user.xeroEmployeeId,
          employeeName: ts.employeeName,
          weekEnding: ts.weekEnding,
          ordinaryHours,
          overtimeR1: parseFloat(String(ts.overtimeR1 || 0)),
          overtimeR2: parseFloat(String(ts.overtimeR2 || 0)),
          sickLeave: parseFloat(String(ts.sickLeave || 0)),
          annualLeave: parseFloat(String(ts.annualLeave || 0)),
          rdo: parseFloat(String(ts.rdo || 0)),
          totalKilometers: parseFloat(String(ts.totalKilometers || 0)),
          timesheetId: ts.id
        });
      }

      // Generate Xero-compatible CSV
      let csv = 'Xero Employee ID,Employee Name,Pay Period End,Ordinary Hours,Overtime 1.5x,Overtime 2.0x,Annual Leave,Personal Leave,RDO,Travel KM,Timesheet Reference\n';

      for (const row of exportData) {
        csv += `${row.xeroEmployeeId},"${row.employeeName}",${row.weekEnding},${row.ordinaryHours},${row.overtimeR1},${row.overtimeR2},${row.annualLeave},${row.sickLeave},${row.rdo},${row.totalKilometers},${row.timesheetId}\n`;
      }

      // Create export log
      const exportLog = await storage.createXeroExportLog({
        exportType: 'batch',
        exportFormat: 'csv',
        payPeriodStart: payPeriodStart || exportData[0]?.weekEnding,
        payPeriodEnd: payPeriodEnd || exportData[0]?.weekEnding,
        timesheetIds,
        employeeIds,
        totalOrdinaryHours: String(totalOrdinaryHours),
        totalOvertimeHours: String(totalOvertimeHours),
        totalLeaveHours: String(totalLeaveHours),
        exportedBy: userId,
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      // Mark timesheets as exported
      for (const tsId of timesheetIds) {
        await storage.markTimesheetExported(tsId, userId, exportLog.id);
      }

      // Log the action
      await storage.createAuditLog({
        userId,
        action: AUDIT_ACTIONS.XERO_PAYROLL_EXPORTED,
        details: { 
          exportId: exportLog.id,
          timesheetCount: timesheetIds.length,
          totalOrdinaryHours,
          totalOvertimeHours,
          totalLeaveHours
        },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="xero-payroll-${payPeriodEnd || 'export'}.csv"`);
      res.send(csv);
    } catch (error) {
      console.error("Failed to export to Xero:", error);
      res.status(500).json({ message: "Failed to export to Xero" });
    }
  });

  // Get Xero export history
  app.get('/api/admin/xero/exports', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const { limit } = req.query;
      const exports = await storage.getXeroExportLogs(limit ? parseInt(limit as string) : 50);
      res.json(exports);
    } catch (error) {
      console.error("Failed to get export history:", error);
      res.status(500).json({ message: "Failed to get export history" });
    }
  });

  // ============= REMINDER SYSTEM ROUTES =============

  // Get reminder settings
  app.get('/api/admin/reminder-settings', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const settings = await storage.getReminderSettings();
      res.json(settings || {
        isEnabled: true,
        reminderDay: 5,
        reminderTime: "09:00",
        timezone: "Australia/Sydney",
        maxReminders: 3,
        reminderIntervalHours: 24,
        escalateToAdminAfter: 3
      });
    } catch (error) {
      console.error("Failed to get reminder settings:", error);
      res.status(500).json({ message: "Failed to get reminder settings" });
    }
  });

  // Update reminder settings (principal only)
  app.post('/api/admin/reminder-settings', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      const updatedBy = req.user?.claims?.sub;
      const settings = await storage.updateReminderSettings(req.body, updatedBy);
      
      await storage.createAuditLog({
        userId: updatedBy,
        action: 'reminder_settings_updated',
        details: req.body,
      });
      
      res.json(settings);
    } catch (error) {
      console.error("Failed to update reminder settings:", error);
      res.status(500).json({ message: "Failed to update reminder settings" });
    }
  });

  // Get submission reminders
  app.get('/api/admin/reminders', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const { userId, weekEnding, status } = req.query;
      const reminders = await storage.getSubmissionReminders({
        userId: userId as string,
        weekEnding: weekEnding as string,
        status: status as string
      });
      res.json(reminders);
    } catch (error) {
      console.error("Failed to get reminders:", error);
      res.status(500).json({ message: "Failed to get reminders" });
    }
  });

  // Get user's own reminders
  app.get('/api/timesheets/reminders', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user?.claims?.sub;
      if (!userId) {
        return res.status(401).json({ message: "Unauthorized" });
      }
      
      const reminders = await storage.getSubmissionReminders({ userId });
      
      // Get timesheets that are missing or overdue
      const userTimesheets = await storage.getTimesheetsByUser(userId);
      const today = new Date();
      const currentWeekEnding = getWeekEnding(today);
      
      // Find missing timesheets for recent weeks
      const missingWeeks = [];
      for (let i = 0; i < 4; i++) {
        const weekEnding = new Date(currentWeekEnding);
        weekEnding.setDate(weekEnding.getDate() - (i * 7));
        const weekEndingStr = weekEnding.toISOString().split('T')[0];
        
        const hasTimesheet = userTimesheets.some(t => 
          t.weekEnding === weekEndingStr && 
          (t.status === 'submitted' || t.status === 'approved' || t.status === 'locked')
        );
        
        if (!hasTimesheet) {
          missingWeeks.push(weekEndingStr);
        }
      }
      
      // Get rejected timesheets
      const rejectedTimesheets = userTimesheets.filter(t => t.status === 'rejected');
      
      res.json({
        reminders,
        missingWeeks,
        rejectedTimesheets: rejectedTimesheets.map(t => ({
          id: t.id,
          weekEnding: t.weekEnding,
          rejectionReason: t.rejectionReason
        }))
      });
    } catch (error) {
      console.error("Failed to get user reminders:", error);
      res.status(500).json({ message: "Failed to get reminders" });
    }
  });

  // ============= COMPLIANCE RULES ROUTES =============

  // Get all compliance rules
  app.get('/api/admin/compliance-rules', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const rules = await storage.getComplianceRules();
      res.json(rules);
    } catch (error) {
      console.error("Failed to get compliance rules:", error);
      res.status(500).json({ message: "Failed to get compliance rules" });
    }
  });

  // Create compliance rule (principal only)
  app.post('/api/admin/compliance-rules', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      const createdBy = req.user?.claims?.sub;
      const { name, ruleType, threshold, description } = req.body;
      
      // Map frontend field names to database field names
      const ruleData = {
        ruleName: name,
        ruleType,
        threshold: String(threshold),
        ruleDescription: description || null,
        createdBy,
      };
      
      const rule = await storage.createComplianceRule(ruleData);
      
      await storage.createAuditLog({
        userId: createdBy,
        action: 'compliance_rule_created',
        details: rule,
      });
      
      res.json(rule);
    } catch (error) {
      console.error("Failed to create compliance rule:", error);
      res.status(500).json({ message: "Failed to create compliance rule" });
    }
  });

  // Update compliance rule (principal only)
  app.patch('/api/admin/compliance-rules/:id', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      const userId = req.user?.claims?.sub;
      const ruleId = req.params.id;
      const { name, ruleType, threshold, description, isActive } = req.body;
      
      // Map frontend field names to database field names
      const updateData: any = {};
      if (name !== undefined) updateData.ruleName = name;
      if (ruleType !== undefined) updateData.ruleType = ruleType;
      if (threshold !== undefined) updateData.threshold = String(threshold);
      if (description !== undefined) updateData.ruleDescription = description;
      if (isActive !== undefined) updateData.isActive = isActive;
      
      const previousRule = await storage.getComplianceRuleById(ruleId);
      const rule = await storage.updateComplianceRule(ruleId, updateData);
      
      await storage.createAuditLog({
        userId,
        action: 'compliance_rule_updated',
        previousValue: previousRule,
        newValue: rule,
      });
      
      res.json(rule);
    } catch (error) {
      console.error("Failed to update compliance rule:", error);
      res.status(500).json({ message: "Failed to update compliance rule" });
    }
  });

  // Delete compliance rule (principal only)
  app.delete('/api/admin/compliance-rules/:id', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      const userId = req.user?.claims?.sub;
      await storage.deleteComplianceRule(req.params.id);
      
      await storage.createAuditLog({
        userId,
        action: 'compliance_rule_deleted',
        details: { ruleId: req.params.id },
      });
      
      res.json({ message: "Compliance rule deleted" });
    } catch (error) {
      console.error("Failed to delete compliance rule:", error);
      res.status(500).json({ message: "Failed to delete compliance rule" });
    }
  });

  // Get compliance violations for a timesheet
  app.get('/api/timesheets/:id/violations', isAuthenticated, async (req: any, res) => {
    try {
      const violations = await storage.getComplianceViolations({ timesheetId: req.params.id });
      res.json(violations);
    } catch (error) {
      console.error("Failed to get violations:", error);
      res.status(500).json({ message: "Failed to get violations" });
    }
  });

  // Acknowledge a violation
  app.post('/api/admin/violations/:id/acknowledge', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const acknowledgedBy = req.user?.claims?.sub;
      const violation = await storage.acknowledgeComplianceViolation(req.params.id, acknowledgedBy);
      
      await storage.createAuditLog({
        userId: acknowledgedBy,
        action: 'compliance_violation_acknowledged',
        details: { violationId: req.params.id },
      });
      
      res.json(violation);
    } catch (error) {
      console.error("Failed to acknowledge violation:", error);
      res.status(500).json({ message: "Failed to acknowledge violation" });
    }
  });

  // ============= DECLARATION VERSION ROUTES =============

  // Get active declaration text
  app.get('/api/declaration', async (req: any, res) => {
    try {
      const declaration = await storage.getActiveDeclaration();
      res.json(declaration || {
        version: 1,
        declarationText: "I hereby declare that all information provided in this timesheet is true and accurate to the best of my knowledge. I understand that false or misleading information may result in disciplinary action."
      });
    } catch (error) {
      console.error("Failed to get declaration:", error);
      res.status(500).json({ message: "Failed to get declaration" });
    }
  });

  // Get all declaration versions (admin/principal)
  app.get('/api/admin/declarations', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const declarations = await storage.getAllDeclarationVersions();
      res.json(declarations);
    } catch (error) {
      console.error("Failed to get declarations:", error);
      res.status(500).json({ message: "Failed to get declarations" });
    }
  });

  // Create new declaration version (principal only)
  app.post('/api/admin/declarations', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      const createdBy = req.user?.claims?.sub;
      const { declarationText } = req.body;
      
      if (!declarationText?.trim()) {
        return res.status(400).json({ message: "Declaration text is required" });
      }
      
      const declaration = await storage.createDeclarationVersion(declarationText, createdBy);
      
      await storage.createAuditLog({
        userId: createdBy,
        action: 'declaration_version_created',
        newValue: declaration,
      });
      
      res.json(declaration);
    } catch (error) {
      console.error("Failed to create declaration:", error);
      res.status(500).json({ message: "Failed to create declaration" });
    }
  });

  // ============= AUDIT LOG EXPORT ROUTE =============

  // Export audit logs as CSV
  app.get('/api/admin/audit-logs/export', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const { userId, startDate, endDate, action } = req.query;
      const logs = await storage.getAuditLogs({ userId: userId as string, limit: 10000 });
      
      // Filter by date and action if provided
      let filteredLogs = logs;
      if (startDate) {
        filteredLogs = filteredLogs.filter(l => new Date(l.createdAt!) >= new Date(startDate as string));
      }
      if (endDate) {
        filteredLogs = filteredLogs.filter(l => new Date(l.createdAt!) <= new Date(endDate as string));
      }
      if (action) {
        filteredLogs = filteredLogs.filter(l => l.action === action);
      }
      
      // Generate CSV
      let csv = 'ID,Date,User ID,Action,Target User ID,Timesheet ID,Details,IP Address\n';
      for (const log of filteredLogs) {
        const date = log.createdAt ? new Date(log.createdAt).toISOString() : '';
        const details = log.details ? JSON.stringify(log.details).replace(/"/g, '""') : '';
        csv += `"${log.id}","${date}","${log.userId || ''}","${log.action}","${log.targetUserId || ''}","${log.timesheetId || ''}","${details}","${log.ipAddress || ''}"\n`;
      }
      
      // Log the export action
      await storage.createAuditLog({
        userId: req.user?.claims?.sub,
        action: 'audit_logs_exported',
        details: { count: filteredLogs.length, startDate, endDate, action },
      });
      
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="audit-logs-${new Date().toISOString().split('T')[0]}.csv"`);
      res.send(csv);
    } catch (error) {
      console.error("Failed to export audit logs:", error);
      res.status(500).json({ message: "Failed to export audit logs" });
    }
  });

  // Helper function to get week ending date
  function getWeekEnding(date: Date): Date {
    const d = new Date(date);
    const day = d.getDay();
    const diff = day === 0 ? 0 : 7 - day; // Days until Sunday
    d.setDate(d.getDate() + diff);
    return d;
  }

  // Reminder scheduler status and control endpoints
  app.get('/api/admin/reminder-scheduler/status', isAuthenticated, isPrincipalAdmin, async (req, res) => {
    try {
      const status = reminderScheduler.getStatus();
      const emailStatus = emailService.getStatus();
      res.json({ ...status, email: emailStatus });
    } catch (error) {
      console.error("Failed to get scheduler status:", error);
      res.status(500).json({ message: "Failed to get scheduler status" });
    }
  });

  app.post('/api/admin/reminder-scheduler/start', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      await reminderScheduler.start();
      await storage.createAuditLog({
        userId: req.user?.claims?.sub,
        action: 'reminder_scheduler_started',
        details: {},
      });
      res.json({ message: "Reminder scheduler started", status: reminderScheduler.getStatus() });
    } catch (error) {
      console.error("Failed to start scheduler:", error);
      res.status(500).json({ message: "Failed to start scheduler" });
    }
  });

  app.post('/api/admin/reminder-scheduler/stop', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      reminderScheduler.stop();
      await storage.createAuditLog({
        userId: req.user?.claims?.sub,
        action: 'reminder_scheduler_stopped',
        details: {},
      });
      res.json({ message: "Reminder scheduler stopped", status: reminderScheduler.getStatus() });
    } catch (error) {
      console.error("Failed to stop scheduler:", error);
      res.status(500).json({ message: "Failed to stop scheduler" });
    }
  });

  app.post('/api/admin/reminder-scheduler/run-now', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      await reminderScheduler.runNow();
      await storage.createAuditLog({
        userId: req.user?.claims?.sub,
        action: 'reminder_scheduler_manual_run',
        details: {},
      });
      res.json({ message: "Reminder job triggered", status: reminderScheduler.getStatus() });
    } catch (error) {
      console.error("Failed to run scheduler:", error);
      res.status(500).json({ message: "Failed to run scheduler" });
    }
  });

  // Get reminder logs
  app.get('/api/admin/reminder-logs', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const { userId, weekEnding, limit } = req.query;
      const logs = await storage.getReminderLogs({
        userId: userId as string,
        weekEnding: weekEnding as string,
        limit: limit ? parseInt(limit as string) : 100,
      });
      res.json(logs);
    } catch (error) {
      console.error("Failed to get reminder logs:", error);
      res.status(500).json({ message: "Failed to get reminder logs" });
    }
  });

  // ============= JOBS ROUTES =============

  app.get('/api/admin/jobs', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const activeOnly = req.query.activeOnly === 'true';
      const jobsList = await storage.getAllJobs({ activeOnly });
      res.json(jobsList);
    } catch (error) {
      console.error("Error fetching jobs:", error);
      res.status(500).json({ message: "Failed to fetch jobs" });
    }
  });

  app.post('/api/admin/jobs', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { address, ...rest } = req.body;
      if (!address) {
        return res.status(400).json({ message: "Address is required" });
      }
      const job = await storage.createJob({
        ...rest,
        address,
        normalizedAddress: normalizeAddress(address),
        createdBy: userId,
      });
      await storage.createAuditLog({
        userId,
        action: REMINDER_AUDIT_ACTIONS.JOB_CREATED,
        details: { jobNo: job.jobNo, address: job.address },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });
      res.json(job);
    } catch (error) {
      console.error("Error creating job:", error);
      res.status(500).json({ message: "Failed to create job" });
    }
  });

  app.patch('/api/admin/jobs/:id', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { address, ...rest } = req.body;
      const updateData: any = { ...rest };
      if (address) {
        updateData.address = address;
        updateData.normalizedAddress = normalizeAddress(address);
      }
      const job = await storage.updateJob(req.params.id, updateData);
      await storage.createAuditLog({
        userId,
        action: REMINDER_AUDIT_ACTIONS.JOB_UPDATED,
        details: { jobId: req.params.id },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });
      res.json(job);
    } catch (error) {
      console.error("Error updating job:", error);
      res.status(500).json({ message: "Failed to update job" });
    }
  });

  app.get('/api/jobs/lookup', isAuthenticated, async (req: any, res) => {
    try {
      const address = req.query.address as string;
      if (!address) {
        return res.status(400).json({ message: "Address query parameter is required" });
      }
      const jobsList = await storage.searchJobsByAddress(address);
      res.json(jobsList);
    } catch (error) {
      console.error("Error looking up jobs:", error);
      res.status(500).json({ message: "Failed to lookup jobs" });
    }
  });

  app.get('/api/jobs/search', isAuthenticated, async (req: any, res) => {
    try {
      const query = (req.query.q as string || '').toLowerCase();
      if (!query) {
        return res.status(400).json({ message: "Search query parameter 'q' is required" });
      }
      const allJobs = await storage.getAllJobs({ activeOnly: true });
      const filtered = allJobs.filter(job =>
        job.jobNo.toLowerCase().includes(query) ||
        job.address.toLowerCase().includes(query) ||
        (job.clientName && job.clientName.toLowerCase().includes(query))
      );
      res.json(filtered);
    } catch (error) {
      console.error("Error searching jobs:", error);
      res.status(500).json({ message: "Failed to search jobs" });
    }
  });

  // ============= DISTANCE CACHE ROUTES =============

  app.get('/api/distance-cache', isAuthenticated, async (req: any, res) => {
    try {
      const from = req.query.from as string;
      const to = req.query.to as string;
      if (!from || !to) {
        return res.status(400).json({ message: "Both 'from' and 'to' query parameters are required" });
      }
      const cached = await storage.getCachedDistance(from, to);
      if (!cached) {
        return res.status(404).json({ message: "No cached distance found" });
      }
      res.json(cached);
    } catch (error) {
      console.error("Error checking distance cache:", error);
      res.status(500).json({ message: "Failed to check distance cache" });
    }
  });

  // ============= REMINDER SCHEDULES ROUTES =============

  app.get('/api/admin/reminder-schedules', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      const schedules = await storage.getReminderSchedules();
      res.json(schedules);
    } catch (error) {
      console.error("Error fetching reminder schedules:", error);
      res.status(500).json({ message: "Failed to fetch reminder schedules" });
    }
  });

  app.post('/api/admin/reminder-schedules', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const schedule = await storage.createReminderSchedule({
        ...req.body,
        createdBy: userId,
      });
      await storage.createAuditLog({
        userId,
        action: REMINDER_AUDIT_ACTIONS.REMINDER_SETTINGS_UPDATED,
        details: { scheduleId: schedule.id, name: schedule.name },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });
      res.json(schedule);
    } catch (error) {
      console.error("Error creating reminder schedule:", error);
      res.status(500).json({ message: "Failed to create reminder schedule" });
    }
  });

  app.patch('/api/admin/reminder-schedules/:id', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const schedule = await storage.updateReminderSchedule(req.params.id, req.body);
      await storage.createAuditLog({
        userId,
        action: REMINDER_AUDIT_ACTIONS.REMINDER_SETTINGS_UPDATED,
        details: { scheduleId: schedule.id },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });
      res.json(schedule);
    } catch (error) {
      console.error("Error updating reminder schedule:", error);
      res.status(500).json({ message: "Failed to update reminder schedule" });
    }
  });

  app.delete('/api/admin/reminder-schedules/:id', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      await storage.deleteReminderSchedule(req.params.id);
      await storage.createAuditLog({
        userId,
        action: REMINDER_AUDIT_ACTIONS.REMINDER_SETTINGS_UPDATED,
        details: { scheduleId: req.params.id, action: 'deleted' },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting reminder schedule:", error);
      res.status(500).json({ message: "Failed to delete reminder schedule" });
    }
  });

  app.post('/api/admin/reminder-schedules/apply-template', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { template } = req.body;
      if (!template || !['standard', 'strict', 'payroll'].includes(template)) {
        return res.status(400).json({ message: "Template must be 'standard', 'strict', or 'payroll'" });
      }

      const templateConfigs: Record<string, Array<{ name: string; days: number[]; time: string; isEscalation: boolean }>> = {
        standard: [
          { name: 'Standard Friday Reminder', days: [5], time: '17:00', isEscalation: false },
          { name: 'Standard Monday Escalation', days: [1], time: '09:00', isEscalation: true },
        ],
        strict: [
          { name: 'Strict Daily Reminder', days: [1, 2, 3, 4, 5], time: '18:00', isEscalation: false },
          { name: 'Strict Friday Escalation', days: [5], time: '18:00', isEscalation: true },
        ],
        payroll: [
          { name: 'Payroll Thursday Reminder', days: [4], time: '17:00', isEscalation: false },
          { name: 'Payroll Friday Escalation', days: [5], time: '09:00', isEscalation: true },
        ],
      };

      const configs = templateConfigs[template];
      const created = [];
      for (const config of configs) {
        const schedule = await storage.createReminderSchedule({
          name: config.name,
          days: config.days,
          time: config.time,
          isEscalation: config.isEscalation,
          templateType: template,
          createdBy: userId,
          isEnabled: true,
          timezone: 'Australia/Sydney',
          targetGroup: 'all',
        });
        created.push(schedule);
      }

      await storage.createAuditLog({
        userId,
        action: REMINDER_AUDIT_ACTIONS.REMINDER_SETTINGS_UPDATED,
        details: { template, schedulesCreated: created.length },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json(created);
    } catch (error) {
      console.error("Error applying reminder template:", error);
      res.status(500).json({ message: "Failed to apply reminder template" });
    }
  });

  // ============= ROLE TEMPLATES ROUTES =============

  app.get('/api/admin/role-templates', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      const templates = await storage.getRoleTemplates();
      res.json(templates);
    } catch (error) {
      console.error("Error fetching role templates:", error);
      res.status(500).json({ message: "Failed to fetch role templates" });
    }
  });

  app.post('/api/admin/role-templates', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const template = await storage.createRoleTemplate({
        ...req.body,
        createdBy: userId,
      });
      res.json(template);
    } catch (error) {
      console.error("Error creating role template:", error);
      res.status(500).json({ message: "Failed to create role template" });
    }
  });

  app.patch('/api/admin/role-templates/:id', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      const template = await storage.updateRoleTemplate(req.params.id, req.body);
      res.json(template);
    } catch (error) {
      console.error("Error updating role template:", error);
      res.status(500).json({ message: "Failed to update role template" });
    }
  });

  app.delete('/api/admin/role-templates/:id', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      await storage.deleteRoleTemplate(req.params.id);
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting role template:", error);
      res.status(500).json({ message: "Failed to delete role template" });
    }
  });

  app.post('/api/admin/role-templates/:id/apply/:userId', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      const actorId = req.user.claims.sub;
      const { id: templateId, userId: targetUserId } = req.params;

      const template = await storage.getRoleTemplateById(templateId);
      if (!template) {
        return res.status(404).json({ message: "Role template not found" });
      }

      const targetUser = await storage.getUser(targetUserId);
      if (!targetUser) {
        return res.status(404).json({ message: "User not found" });
      }

      await storage.applyRoleTemplate(targetUserId, templateId, actorId);

      await storage.createAuditLog({
        userId: actorId,
        targetUserId,
        action: REMINDER_AUDIT_ACTIONS.ROLE_TEMPLATE_APPLIED,
        details: { templateId, templateName: template.name, permissions: template.permissions },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json({ success: true, message: `Template '${template.name}' applied to user` });
    } catch (error) {
      console.error("Error applying role template:", error);
      res.status(500).json({ message: "Failed to apply role template" });
    }
  });

  // ============= BULK ACTIONS ROUTES =============

  app.post('/api/admin/timesheets/bulk-reject', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { timesheetIds, reason } = req.body;

      if (!Array.isArray(timesheetIds) || timesheetIds.length === 0) {
        return res.status(400).json({ message: "timesheetIds array is required" });
      }
      if (!reason) {
        return res.status(400).json({ message: "Rejection reason is required" });
      }

      const results = [];
      for (const tsId of timesheetIds) {
        const timesheet = await storage.getTimesheetById(tsId);
        if (timesheet && timesheet.status === TIMESHEET_STATUS.SUBMITTED) {
          const updated = await storage.updateTimesheet(tsId, {
            status: TIMESHEET_STATUS.REJECTED,
            rejectedBy: userId,
            rejectedAt: new Date(),
            rejectionReason: reason,
          });
          results.push(updated);
        }
      }

      await storage.createAuditLog({
        userId,
        action: REMINDER_AUDIT_ACTIONS.BULK_REJECT,
        details: { timesheetIds, rejectedCount: results.length, reason },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json({ rejected: results.length, timesheets: results });
    } catch (error) {
      console.error("Error bulk rejecting timesheets:", error);
      res.status(500).json({ message: "Failed to bulk reject timesheets" });
    }
  });

  app.post('/api/admin/timesheets/bulk-lock', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { timesheetIds } = req.body;

      if (!Array.isArray(timesheetIds) || timesheetIds.length === 0) {
        return res.status(400).json({ message: "timesheetIds array is required" });
      }

      const results = [];
      for (const tsId of timesheetIds) {
        const timesheet = await storage.getTimesheetById(tsId);
        if (timesheet && !timesheet.isLocked) {
          const updated = await storage.updateTimesheet(tsId, {
            isLocked: true,
            lockedBy: userId,
            lockedAt: new Date(),
          });
          results.push(updated);
        }
      }

      await storage.createAuditLog({
        userId,
        action: REMINDER_AUDIT_ACTIONS.BULK_LOCK,
        details: { timesheetIds, lockedCount: results.length },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json({ locked: results.length, timesheets: results });
    } catch (error) {
      console.error("Error bulk locking timesheets:", error);
      res.status(500).json({ message: "Failed to bulk lock timesheets" });
    }
  });

  // ═══════════════════════════════════════════════════════════════
  // OVERTIME POLICY ROUTES
  // ═══════════════════════════════════════════════════════════════

  // Get all overtime policies (admin/principal or with permission)
  app.get('/api/admin/overtime-policies', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      if (!user) return res.status(401).json({ message: "User not found" });

      if (user.role !== USER_ROLES.ADMIN && user.role !== USER_ROLES.PRINCIPAL) {
        const hasPerm = await storage.hasPermission(userId, PERMISSION_KEYS.OVERTIME_POLICY_VIEW);
        if (!hasPerm) return res.status(403).json({ message: "Insufficient permissions" });
      }

      const activeOnly = req.query.activeOnly === 'true';
      const policies = await storage.getOvertimePolicies({ activeOnly });
      res.json(policies);
    } catch (error) {
      console.error("Error fetching overtime policies:", error);
      res.status(500).json({ message: "Failed to fetch overtime policies" });
    }
  });

  // Get single overtime policy
  app.get('/api/admin/overtime-policies/:id', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      if (!user) return res.status(401).json({ message: "User not found" });

      if (user.role !== USER_ROLES.ADMIN && user.role !== USER_ROLES.PRINCIPAL) {
        const hasPerm = await storage.hasPermission(userId, PERMISSION_KEYS.OVERTIME_POLICY_VIEW);
        if (!hasPerm) return res.status(403).json({ message: "Insufficient permissions" });
      }

      const policy = await storage.getOvertimePolicyById(req.params.id);
      if (!policy) return res.status(404).json({ message: "Policy not found" });
      res.json(policy);
    } catch (error) {
      console.error("Error fetching overtime policy:", error);
      res.status(500).json({ message: "Failed to fetch overtime policy" });
    }
  });

  // Create overtime policy (principal only, or with OVERTIME_POLICY_EDIT permission)
  const overtimePolicySchema = z.object({
    policyName: z.string().min(1, "Policy name is required").max(200),
    ordinaryDailyHours: z.string().refine(v => !isNaN(parseFloat(v)) && parseFloat(v) >= 0, "Must be a non-negative number"),
    otBand1Hours: z.string().refine(v => !isNaN(parseFloat(v)) && parseFloat(v) >= 0, "Must be a non-negative number"),
    otBand1Multiplier: z.string().refine(v => !isNaN(parseFloat(v)) && parseFloat(v) >= 1, "Must be >= 1"),
    otBand2Multiplier: z.string().refine(v => !isNaN(parseFloat(v)) && parseFloat(v) >= 1, "Must be >= 1"),
    minShiftHours: z.string().refine(v => v === null || v === '' || (!isNaN(parseFloat(v)) && parseFloat(v) >= 0), "Must be a non-negative number or empty").nullable().optional(),
    roundingIncrement: z.string().refine(v => !isNaN(parseFloat(v)) && parseFloat(v) >= 0, "Must be a non-negative number"),
    appliesBy: z.enum(["daily", "weekly"]).default("daily"),
    effectiveFrom: z.string().default(() => new Date().toISOString().split('T')[0]),
    isActive: z.boolean().optional().default(true),
  });

  const payProfileSchema = z.object({
    userId: z.string().min(1, "User ID is required"),
    overtimePolicyId: z.string().min(1, "Policy ID is required"),
    baseHourlyRate: z.string().refine(v => !isNaN(parseFloat(v)) && parseFloat(v) >= 0, "Must be a non-negative number"),
    effectiveFrom: z.string().default(() => new Date().toISOString().split('T')[0]),
    effectiveTo: z.string().nullable().optional(),
    awardTag: z.string().nullable().optional(),
    agreementTag: z.string().nullable().optional(),
    isActive: z.boolean().optional().default(true),
  });

  app.post('/api/admin/overtime-policies', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      if (!user) return res.status(401).json({ message: "User not found" });

      if (user.role !== USER_ROLES.PRINCIPAL) {
        const hasPerm = await storage.hasPermission(userId, PERMISSION_KEYS.OVERTIME_POLICY_EDIT);
        if (!hasPerm) return res.status(403).json({ message: "Only Principal Admin or users with OVERTIME_POLICY_EDIT permission can create policies" });
      }

      const parsed = overtimePolicySchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: "Validation failed", errors: parsed.error.flatten().fieldErrors });
      }

      const policy = await storage.createOvertimePolicy({
        ...parsed.data,
        createdBy: userId,
      });

      await storage.createAuditLog({
        userId,
        action: AUDIT_ACTIONS.OVERTIME_POLICY_CREATED,
        details: { policyName: policy.policyName, policyId: policy.id },
        newValue: policy as any,
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.status(201).json(policy);
    } catch (error) {
      console.error("Error creating overtime policy:", error);
      res.status(500).json({ message: "Failed to create overtime policy" });
    }
  });

  // Update overtime policy
  app.patch('/api/admin/overtime-policies/:id', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      if (!user) return res.status(401).json({ message: "User not found" });

      if (user.role !== USER_ROLES.PRINCIPAL) {
        const hasPerm = await storage.hasPermission(userId, PERMISSION_KEYS.OVERTIME_POLICY_EDIT);
        if (!hasPerm) return res.status(403).json({ message: "Insufficient permissions" });
      }

      const existing = await storage.getOvertimePolicyById(req.params.id);
      if (!existing) return res.status(404).json({ message: "Policy not found" });

      const parsed = overtimePolicySchema.partial().safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: "Validation failed", errors: parsed.error.flatten().fieldErrors });
      }

      const policy = await storage.updateOvertimePolicy(req.params.id, parsed.data);

      await storage.createAuditLog({
        userId,
        action: AUDIT_ACTIONS.OVERTIME_POLICY_UPDATED,
        details: { policyName: policy.policyName, policyId: policy.id },
        previousValue: existing as any,
        newValue: policy as any,
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json(policy);
    } catch (error) {
      console.error("Error updating overtime policy:", error);
      res.status(500).json({ message: "Failed to update overtime policy" });
    }
  });

  // Delete overtime policy (principal only)
  app.delete('/api/admin/overtime-policies/:id', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const existing = await storage.getOvertimePolicyById(req.params.id);
      if (!existing) return res.status(404).json({ message: "Policy not found" });

      // Check if any active pay profiles reference this policy
      const profiles = await storage.getEmployeePayProfiles({ activeOnly: true });
      const referencingProfiles = profiles.filter(p => p.overtimePolicyId === req.params.id);
      if (referencingProfiles.length > 0) {
        return res.status(400).json({ 
          message: `Cannot delete policy: ${referencingProfiles.length} active employee pay profile(s) still reference it. Deactivate or reassign them first.` 
        });
      }

      await storage.deleteOvertimePolicy(req.params.id);

      await storage.createAuditLog({
        userId,
        action: AUDIT_ACTIONS.OVERTIME_POLICY_DELETED,
        details: { policyName: existing.policyName, policyId: existing.id },
        previousValue: existing as any,
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json({ message: "Policy deleted" });
    } catch (error) {
      console.error("Error deleting overtime policy:", error);
      res.status(500).json({ message: "Failed to delete overtime policy" });
    }
  });

  // ═══════════════════════════════════════════════════════════════
  // EMPLOYEE PAY PROFILE ROUTES
  // ═══════════════════════════════════════════════════════════════

  // Get all employee pay profiles (admin/principal)
  app.get('/api/admin/pay-profiles', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const userId = req.query.userId as string | undefined;
      const activeOnly = req.query.activeOnly === 'true';
      const profiles = await storage.getEmployeePayProfiles({ userId, activeOnly });
      res.json(profiles);
    } catch (error) {
      console.error("Error fetching pay profiles:", error);
      res.status(500).json({ message: "Failed to fetch pay profiles" });
    }
  });

  // Get current user's own pay profile (for live OT display)
  app.get('/api/my-pay-profile', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const profile = await storage.getActivePayProfileForUser(userId);
      if (!profile) return res.json(null);

      const policy = await storage.getOvertimePolicyById(profile.overtimePolicyId);
      res.json({ profile, policy });
    } catch (error) {
      console.error("Error fetching user pay profile:", error);
      res.status(500).json({ message: "Failed to fetch pay profile" });
    }
  });

  // Create/assign employee pay profile
  app.post('/api/admin/pay-profiles', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      if (!user) return res.status(401).json({ message: "User not found" });

      if (user.role !== USER_ROLES.PRINCIPAL) {
        const hasPerm = await storage.hasPermission(userId, PERMISSION_KEYS.OVERTIME_POLICY_ASSIGN);
        if (!hasPerm) return res.status(403).json({ message: "Insufficient permissions" });
      }

      const parsed = payProfileSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: "Validation failed", errors: parsed.error.flatten().fieldErrors });
      }

      // Verify the policy exists
      const policy = await storage.getOvertimePolicyById(parsed.data.overtimePolicyId);
      if (!policy) return res.status(400).json({ message: "Overtime policy not found" });

      const profile = await storage.createEmployeePayProfile({
        ...parsed.data,
        createdBy: userId,
      });

      await storage.createAuditLog({
        userId,
        targetUserId: parsed.data.userId,
        action: AUDIT_ACTIONS.OVERTIME_POLICY_ASSIGNED,
        details: { 
          policyName: policy.policyName, 
          policyId: policy.id,
          baseHourlyRate: parsed.data.baseHourlyRate,
          employeeUserId: parsed.data.userId,
        },
        newValue: profile as any,
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.status(201).json(profile);
    } catch (error) {
      console.error("Error creating pay profile:", error);
      res.status(500).json({ message: "Failed to create pay profile" });
    }
  });

  // Bulk assign policy to employees
  app.post('/api/admin/pay-profiles/bulk-assign', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      if (!user) return res.status(401).json({ message: "User not found" });

      if (user.role !== USER_ROLES.PRINCIPAL) {
        const hasPerm = await storage.hasPermission(userId, PERMISSION_KEYS.OVERTIME_POLICY_ASSIGN);
        if (!hasPerm) return res.status(403).json({ message: "Insufficient permissions" });
      }

      const { employeeIds, overtimePolicyId, baseHourlyRate, effectiveFrom, awardTag, agreementTag } = req.body;
      if (!Array.isArray(employeeIds) || employeeIds.length === 0) {
        return res.status(400).json({ message: "employeeIds array is required" });
      }

      const policy = await storage.getOvertimePolicyById(overtimePolicyId);
      if (!policy) return res.status(400).json({ message: "Overtime policy not found" });

      const results = [];
      for (const empId of employeeIds) {
        // Deactivate existing active profiles for this user
        const existingProfiles = await storage.getEmployeePayProfiles({ userId: empId, activeOnly: true });
        for (const ep of existingProfiles) {
          await storage.updateEmployeePayProfile(ep.id, { isActive: false, effectiveTo: effectiveFrom || new Date().toISOString().split('T')[0] });
        }

        const profile = await storage.createEmployeePayProfile({
          userId: empId,
          overtimePolicyId,
          baseHourlyRate: baseHourlyRate || '0.00',
          effectiveFrom: effectiveFrom || new Date().toISOString().split('T')[0],
          awardTag: awardTag || null,
          agreementTag: agreementTag || null,
          isActive: true,
          createdBy: userId,
        });
        results.push(profile);

        await storage.createAuditLog({
          userId,
          targetUserId: empId,
          action: AUDIT_ACTIONS.OVERTIME_POLICY_ASSIGNED,
          details: { policyName: policy.policyName, policyId: policy.id, bulkAssign: true },
          newValue: profile as any,
          ipAddress: getClientIp(req),
          userAgent: req.headers['user-agent'],
        });
      }

      res.status(201).json({ assigned: results.length, profiles: results });
    } catch (error) {
      console.error("Error bulk assigning pay profiles:", error);
      res.status(500).json({ message: "Failed to bulk assign pay profiles" });
    }
  });

  // Update employee pay profile
  app.patch('/api/admin/pay-profiles/:id', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      if (!user) return res.status(401).json({ message: "User not found" });

      if (user.role !== USER_ROLES.PRINCIPAL) {
        const hasPerm = await storage.hasPermission(userId, PERMISSION_KEYS.OVERTIME_POLICY_ASSIGN);
        if (!hasPerm) return res.status(403).json({ message: "Insufficient permissions" });
      }

      const existing = await storage.getEmployeePayProfileById(req.params.id);
      if (!existing) return res.status(404).json({ message: "Pay profile not found" });

      const profile = await storage.updateEmployeePayProfile(req.params.id, req.body);
      res.json(profile);
    } catch (error) {
      console.error("Error updating pay profile:", error);
      res.status(500).json({ message: "Failed to update pay profile" });
    }
  });

  // Delete employee pay profile
  app.delete('/api/admin/pay-profiles/:id', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const existing = await storage.getEmployeePayProfileById(req.params.id);
      if (!existing) return res.status(404).json({ message: "Pay profile not found" });

      await storage.deleteEmployeePayProfile(req.params.id);

      await storage.createAuditLog({
        userId,
        targetUserId: existing.userId,
        action: AUDIT_ACTIONS.OVERTIME_POLICY_UNASSIGNED,
        details: { profileId: existing.id, policyId: existing.overtimePolicyId },
        previousValue: existing as any,
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json({ message: "Pay profile deleted" });
    } catch (error) {
      console.error("Error deleting pay profile:", error);
      res.status(500).json({ message: "Failed to delete pay profile" });
    }
  });

  // ═══════════════════════════════════════════════════════════════
  // OVERTIME CALCULATION PREVIEW
  // ═══════════════════════════════════════════════════════════════

  // Calculate pay breakdown preview (for live UI display)
  app.post('/api/overtime/calculate', isAuthenticated, async (req: any, res) => {
    try {
      const { hoursWorked, policyId } = req.body;
      const userId = req.user.claims.sub;

      let policy;
      if (policyId) {
        policy = await storage.getOvertimePolicyById(policyId);
      } else {
        const profile = await storage.getActivePayProfileForUser(userId);
        if (profile) {
          policy = await storage.getOvertimePolicyById(profile.overtimePolicyId);
        }
      }

      if (!policy) {
        return res.json({ breakdown: null, message: "No overtime policy assigned" });
      }

      const profile = await storage.getActivePayProfileForUser(userId);
      const baseRate = req.body.baseRate != null ? parseFloat(req.body.baseRate) : (profile ? parseFloat(profile.baseHourlyRate) : 0);

      if (typeof hoursWorked === 'number') {
        const breakdown = calculateDailyPayBreakdown(hoursWorked, baseRate, policy);
        return res.json({ breakdown });
      }

      if (Array.isArray(hoursWorked)) {
        const result = calculateWeeklyPayBreakdown(hoursWorked, baseRate, policy);
        return res.json(result);
      }

      res.status(400).json({ message: "hoursWorked must be a number or array of numbers" });
    } catch (error) {
      console.error("Error calculating overtime:", error);
      res.status(500).json({ message: "Failed to calculate overtime" });
    }
  });

  // ═══════════════════════════════════════════════════════════════
  // USER PROFILE DASHBOARD ENDPOINTS
  // ═══════════════════════════════════════════════════════════════

  app.get('/api/admin/users/:id/summary', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const targetUserId = req.params.id;
      const range = (req.query.range as string) || 'FY';

      const targetUser = await storage.getUser(targetUserId);
      if (!targetUser) {
        return res.status(404).json({ message: "User not found" });
      }

      const now = new Date();
      let fromDate: Date;
      if (range === '12M') {
        fromDate = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
      } else if (range === 'YTD') {
        fromDate = new Date(now.getFullYear(), 0, 1);
      } else {
        const fyStartMonth = 6;
        const fyYear = now.getMonth() >= fyStartMonth ? now.getFullYear() : now.getFullYear() - 1;
        fromDate = new Date(fyYear, fyStartMonth, 1);
      }

      const fromDateStr = fromDate.toISOString().split('T')[0];
      const userTimesheets = await storage.getTimesheetsByUser(targetUserId);
      const filtered = userTimesheets.filter(t => {
        if (!t.weekEnding) return false;
        return t.weekEnding >= fromDateStr && (t.status === 'submitted' || t.status === 'foreman_approved' || t.status === 'approved' || t.status === 'locked');
      });

      let totalHours = 0, ordinaryHours = 0, ot1Hours = 0, ot2Hours = 0;
      let annualLeaveDays = 0, sickLeaveDays = 0, rdoDays = 0, personalLeaveDays = 0, unpaidLeaveDays = 0, publicHolidayDays = 0;
      let totalKilometers = 0;
      let submissionCount = filtered.length;
      let rejectionCount = 0, editAckCount = 0;

      const dayKeys = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;

      for (const ts of filtered) {
        totalHours += parseFloat(String(ts.totalHours || 0));
        totalKilometers += parseFloat(String(ts.totalKilometers || 0));

        if (ts.rejectedAt) rejectionCount++;
        if (ts.editApprovedAt) editAckCount++;

        const breakdown = ts.payBreakdown as any;
        if (breakdown) {
          ordinaryHours += breakdown.ordinaryHours || 0;
          ot1Hours += breakdown.otHoursBand1 || 0;
          ot2Hours += breakdown.otHoursBand2 || 0;
        } else {
          ordinaryHours += totalHours;
        }

        for (const day of dayKeys) {
          const entry = (ts as any)[day] as any;
          if (!entry) continue;
          const lt = entry.leaveType;
          if (lt === 'annual') annualLeaveDays++;
          else if (lt === 'sick') sickLeaveDays++;
          else if (lt === 'rdo') rdoDays++;
          else if (lt === 'personal') personalLeaveDays++;
          else if (lt === 'unpaid') unpaidLeaveDays++;
          if (entry.dayType === 'public_holiday') publicHolidayDays++;
        }
      }

      const complianceFlags = await storage.getAdminFlags({ status: 'open' });
      const userFlags = complianceFlags.filter(f => f.userId === targetUserId);

      const payProfile = await storage.getActivePayProfileForUser(targetUserId);
      let policyInfo = null;
      if (payProfile) {
        const policy = await storage.getOvertimePolicyById(payProfile.overtimePolicyId);
        policyInfo = {
          baseRate: payProfile.baseHourlyRate,
          policyName: policy?.policyName || 'Unknown',
        };
      }

      res.json({
        user: {
          id: targetUser.id,
          firstName: targetUser.firstName,
          lastName: targetUser.lastName,
          email: targetUser.email,
          role: targetUser.role,
          isApprentice: targetUser.isApprentice,
          employmentType: targetUser.employmentType,
          isActive: targetUser.isActive,
          foremanUserId: targetUser.foremanUserId,
          employmentStartDate: targetUser.employmentStartDate,
          productivityEnabled: targetUser.productivityEnabled,
        },
        range,
        fromDate: fromDateStr,
        totals: {
          totalHours: Math.round(totalHours * 100) / 100,
          ordinaryHours: Math.round(ordinaryHours * 100) / 100,
          ot1Hours: Math.round(ot1Hours * 100) / 100,
          ot2Hours: Math.round(ot2Hours * 100) / 100,
          totalKilometers: Math.round(totalKilometers * 100) / 100,
          submissionCount,
          rejectionCount,
          editAckCount,
          openFlags: userFlags.length,
        },
        leave: {
          annualLeaveDays,
          sickLeaveDays,
          rdoDays,
          personalLeaveDays,
          unpaidLeaveDays,
          publicHolidayDays,
        },
        payProfile: policyInfo,
      });
    } catch (error) {
      console.error("Error fetching user summary:", error);
      res.status(500).json({ message: "Failed to fetch user summary" });
    }
  });

  app.get('/api/admin/users/:id/timeline', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const targetUserId = req.params.id;
      const from = req.query.from as string | undefined;
      const to = req.query.to as string | undefined;
      const filter = req.query.filter as string | undefined;

      const targetUser = await storage.getUser(targetUserId);
      if (!targetUser) {
        return res.status(404).json({ message: "User not found" });
      }

      const events: Array<{
        id: string;
        eventType: string;
        eventDate: string;
        summaryText: string;
        severity: 'INFO' | 'WARN' | 'HIGH';
        category: string;
        relatedEntityType?: string;
        relatedEntityId?: string;
      }> = [];

      const auditLogs = await storage.getAuditLogs({ userId: targetUserId, limit: 500 });
      for (const log of auditLogs) {
        if (!log.createdAt) continue;
        const dateStr = new Date(log.createdAt).toISOString();

        if (from && dateStr < from) continue;
        if (to && dateStr > to + 'T23:59:59') continue;

        let category = 'admin';
        let severity: 'INFO' | 'WARN' | 'HIGH' = 'INFO';
        let summaryText = log.action.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

        if (log.action.includes('submitted')) {
          category = 'submission';
          summaryText = `Timesheet Submitted`;
        } else if (log.action.includes('approved') || log.action.includes('foreman_approved')) {
          category = 'approval';
          summaryText = `Timesheet Approved`;
        } else if (log.action.includes('rejected')) {
          category = 'admin';
          severity = 'WARN';
          const details = log.details as any;
          summaryText = `Timesheet Rejected${details?.reason ? ` — ${details.reason}` : ''}`;
        } else if (log.action.includes('edited') || log.action.includes('edit_requested')) {
          category = 'admin';
          severity = 'WARN';
          summaryText = `Admin Edit`;
          const details = log.details as any;
          if (details?.reason) summaryText += ` — ${details.reason}`;
        } else if (log.action.includes('locked')) {
          category = 'admin';
          summaryText = `Timesheet Locked`;
        } else if (log.action.includes('edit_approved')) {
          category = 'approval';
          summaryText = `Edit Acknowledged (Accepted)`;
        } else if (log.action.includes('edit_rejected')) {
          category = 'admin';
          severity = 'WARN';
          summaryText = `Edit Acknowledged (Rejected)`;
        } else if (log.action.includes('reminder')) {
          category = 'reminder';
          summaryText = `Reminder Sent`;
        } else if (log.action.includes('flag') || log.action.includes('violation')) {
          category = 'compliance';
          severity = 'HIGH';
          summaryText = log.action.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
        }

        events.push({
          id: log.id,
          eventType: log.action,
          eventDate: dateStr,
          summaryText,
          severity,
          category,
          relatedEntityType: log.timesheetId ? 'timesheet' : undefined,
          relatedEntityId: log.timesheetId || undefined,
        });
      }

      const userTimesheets = await storage.getTimesheetsByUser(targetUserId);
      const dayKeys = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;
      const dayOffsets: Record<string, number> = { monday: 6, tuesday: 5, wednesday: 4, thursday: 3, friday: 2, saturday: 1, sunday: 0 };

      for (const ts of userTimesheets) {
        if (!ts.weekEnding) continue;
        if (ts.status === 'draft') continue;

        for (const day of dayKeys) {
          const entry = (ts as any)[day] as any;
          if (!entry) continue;

          const weDate = new Date(ts.weekEnding + 'T00:00:00');
          const dayDate = new Date(weDate);
          dayDate.setDate(dayDate.getDate() - dayOffsets[day]);
          const dayDateStr = dayDate.toISOString().split('T')[0];

          if (from && dayDateStr < from) continue;
          if (to && dayDateStr > to) continue;

          const lt = entry.leaveType;
          if (lt && lt !== 'none') {
            const leaveLabels: Record<string, string> = {
              sick: 'Sick Leave', annual: 'Annual Leave', personal: 'Personal Leave',
              rdo: 'RDO', unpaid: 'Unpaid Leave', other: 'Other Leave'
            };
            const hours = entry.hours || 0;
            events.push({
              id: `leave-${ts.id}-${day}`,
              eventType: 'LEAVE_TAKEN',
              eventDate: dayDateStr + 'T00:00:00.000Z',
              summaryText: `${leaveLabels[lt] || lt} — ${hours}h`,
              severity: 'INFO',
              category: 'leave',
              relatedEntityType: 'timesheet',
              relatedEntityId: ts.id,
            });
          }

          const hours = parseFloat(String(entry.hours || 0));
          if (hours > 0) {
            const breakdown = ts.payBreakdown as any;
            const hasOT = breakdown && (breakdown.otHoursBand1 > 0 || breakdown.otHoursBand2 > 0);
            if (hasOT && hours > 8) {
              const otHours = Math.max(0, hours - 8);
              events.push({
                id: `ot-${ts.id}-${day}`,
                eventType: 'OVERTIME_WORKED',
                eventDate: dayDateStr + 'T00:00:00.000Z',
                summaryText: `OT Worked — ${otHours.toFixed(1)}h`,
                severity: 'INFO',
                category: 'overtime',
                relatedEntityType: 'timesheet',
                relatedEntityId: ts.id,
              });
            }
          }
        }
      }

      const adminFlagsData = await storage.getAdminFlags();
      const userAdminFlags = adminFlagsData.filter(f => f.userId === targetUserId || f.targetUserId === targetUserId);
      for (const flag of userAdminFlags) {
        if (!flag.createdAt) continue;
        const dateStr = new Date(flag.createdAt).toISOString();
        if (from && dateStr < from) continue;
        if (to && dateStr > to + 'T23:59:59') continue;

        const details = flag.details as any;
        events.push({
          id: `flag-${flag.id}`,
          eventType: flag.status === 'resolved' ? 'FLAG_RESOLVED' : 'FLAG_CREATED',
          eventDate: dateStr,
          summaryText: details?.message || flag.flagType.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()),
          severity: flag.status === 'open' ? 'HIGH' : 'WARN',
          category: 'compliance',
          relatedEntityType: flag.timesheetId ? 'timesheet' : undefined,
          relatedEntityId: flag.timesheetId || undefined,
        });
      }

      if (filter) {
        const filtered = events.filter(e => e.category === filter);
        filtered.sort((a, b) => b.eventDate.localeCompare(a.eventDate));
        return res.json({ events: filtered });
      }

      events.sort((a, b) => b.eventDate.localeCompare(a.eventDate));
      res.json({ events });
    } catch (error) {
      console.error("Error fetching user timeline:", error);
      res.status(500).json({ message: "Failed to fetch user timeline" });
    }
  });

  app.get('/api/admin/users/:id/charts', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const targetUserId = req.params.id;
      const range = (req.query.range as string) || 'FY';

      const targetUser = await storage.getUser(targetUserId);
      if (!targetUser) {
        return res.status(404).json({ message: "User not found" });
      }

      const now = new Date();
      let fromDate: Date;
      if (range === '12M') {
        fromDate = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
      } else if (range === 'YTD') {
        fromDate = new Date(now.getFullYear(), 0, 1);
      } else {
        const fyStartMonth = 6;
        const fyYear = now.getMonth() >= fyStartMonth ? now.getFullYear() : now.getFullYear() - 1;
        fromDate = new Date(fyYear, fyStartMonth, 1);
      }

      const fromDateStr = fromDate.toISOString().split('T')[0];
      const userTimesheets = await storage.getTimesheetsByUser(targetUserId);
      const filtered = userTimesheets.filter(t => {
        if (!t.weekEnding) return false;
        return t.weekEnding >= fromDateStr && (t.status === 'submitted' || t.status === 'foreman_approved' || t.status === 'approved' || t.status === 'locked');
      });

      const dayKeys = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;
      const dayOffsets: Record<string, number> = { monday: 6, tuesday: 5, wednesday: 4, thursday: 3, friday: 2, saturday: 1, sunday: 0 };

      const monthlyLeave: Record<string, { annual: number; sick: number; rdo: number; personal: number; unpaid: number; publicHoliday: number }> = {};
      const weeklyOT: Record<string, { ot1: number; ot2: number; ordinary: number }> = {};

      for (const ts of filtered) {
        if (!ts.weekEnding) continue;

        const weekKey = ts.weekEnding;
        if (!weeklyOT[weekKey]) weeklyOT[weekKey] = { ot1: 0, ot2: 0, ordinary: 0 };

        const breakdown = ts.payBreakdown as any;
        if (breakdown) {
          weeklyOT[weekKey].ordinary += breakdown.ordinaryHours || 0;
          weeklyOT[weekKey].ot1 += breakdown.otHoursBand1 || 0;
          weeklyOT[weekKey].ot2 += breakdown.otHoursBand2 || 0;
        } else {
          weeklyOT[weekKey].ordinary += parseFloat(String(ts.totalHours || 0));
        }

        for (const day of dayKeys) {
          const entry = (ts as any)[day] as any;
          if (!entry) continue;

          const weDate = new Date(ts.weekEnding + 'T00:00:00');
          const dayDate = new Date(weDate);
          dayDate.setDate(dayDate.getDate() - dayOffsets[day]);
          const monthKey = `${dayDate.getFullYear()}-${String(dayDate.getMonth() + 1).padStart(2, '0')}`;

          if (!monthlyLeave[monthKey]) monthlyLeave[monthKey] = { annual: 0, sick: 0, rdo: 0, personal: 0, unpaid: 0, publicHoliday: 0 };

          const lt = entry.leaveType;
          if (lt === 'annual') monthlyLeave[monthKey].annual++;
          else if (lt === 'sick') monthlyLeave[monthKey].sick++;
          else if (lt === 'rdo') monthlyLeave[monthKey].rdo++;
          else if (lt === 'personal') monthlyLeave[monthKey].personal++;
          else if (lt === 'unpaid') monthlyLeave[monthKey].unpaid++;
          if (entry.dayType === 'public_holiday') monthlyLeave[monthKey].publicHoliday++;
        }
      }

      const leaveChart = Object.entries(monthlyLeave)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, data]) => ({ month, ...data }));

      const otChart = Object.entries(weeklyOT)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([weekEnding, data]) => ({
          weekEnding,
          ordinary: Math.round(data.ordinary * 100) / 100,
          ot1: Math.round(data.ot1 * 100) / 100,
          ot2: Math.round(data.ot2 * 100) / 100,
        }));

      const workPatterns = {
        averageWeeklyHours: filtered.length > 0 ? Math.round(filtered.reduce((s, t) => s + parseFloat(String(t.totalHours || 0)), 0) / filtered.length * 100) / 100 : 0,
        weeksWithOT: filtered.filter(t => {
          const b = t.payBreakdown as any;
          return b && ((b.otHoursBand1 || 0) > 0 || (b.otHoursBand2 || 0) > 0);
        }).length,
        totalWeeks: filtered.length,
        averageKmPerWeek: filtered.length > 0 ? Math.round(filtered.reduce((s, t) => s + parseFloat(String(t.totalKilometers || 0)), 0) / filtered.length * 100) / 100 : 0,
      };

      res.json({ leaveChart, otChart, workPatterns });
    } catch (error) {
      console.error("Error fetching user charts:", error);
      res.status(500).json({ message: "Failed to fetch user charts" });
    }
  });

  // ═══════════════════════════════════════════════════════════════
  // SEED DATA ENDPOINT (Dev/Test only)
  // ═══════════════════════════════════════════════════════════════
  app.post('/api/admin/seed-test-data', isAuthenticated, isPrincipalAdmin, async (req: any, res) => {
    try {
      const actorId = req.user.claims.sub;

      const testUsers: Array<{id: string; email: string; firstName: string; lastName: string; role: number; isAdmin: number; isActive: boolean; employmentType: string; isApprentice: boolean; foremanUserId?: string}> = [
        { id: 'PA_1', email: 'pa1@test.com', firstName: 'Peter', lastName: 'Admin', role: USER_ROLES.PRINCIPAL, isAdmin: 1, isActive: true, employmentType: 'FT', isApprentice: false },
        { id: 'AD_1', email: 'ad1@test.com', firstName: 'Alice', lastName: 'Davis', role: USER_ROLES.ADMIN, isAdmin: 1, isActive: true, employmentType: 'FT', isApprentice: false },
        { id: 'AD_2', email: 'ad2@test.com', firstName: 'Bob', lastName: 'Johnson', role: USER_ROLES.ADMIN, isAdmin: 1, isActive: true, employmentType: 'FT', isApprentice: false },
        { id: 'FM_A', email: 'fma@test.com', firstName: 'Frank', lastName: 'Miller', role: USER_ROLES.USER, isAdmin: 0, isActive: true, employmentType: 'FT', isApprentice: false },
        { id: 'FM_B', email: 'fmb@test.com', firstName: 'Gary', lastName: 'Wilson', role: USER_ROLES.USER, isAdmin: 0, isActive: true, employmentType: 'FT', isApprentice: false },
        { id: 'FM_C', email: 'fmc@test.com', firstName: 'Henry', lastName: 'Brown', role: USER_ROLES.USER, isAdmin: 0, isActive: true, employmentType: 'FT', isApprentice: false },
        { id: 'TR_1', email: 'tr1@test.com', firstName: 'Tom', lastName: 'Reynolds', role: USER_ROLES.USER, isAdmin: 0, isActive: true, employmentType: 'FT', isApprentice: false, foremanUserId: 'FM_A' },
        { id: 'TR_2', email: 'tr2@test.com', firstName: 'Jack', lastName: 'Harris', role: USER_ROLES.USER, isAdmin: 0, isActive: true, employmentType: 'FT', isApprentice: false, foremanUserId: 'FM_A' },
        { id: 'TR_3', email: 'tr3@test.com', firstName: 'Luke', lastName: 'Martin', role: USER_ROLES.USER, isAdmin: 0, isActive: true, employmentType: 'FT', isApprentice: false, foremanUserId: 'FM_A' },
        { id: 'TR_4', email: 'tr4@test.com', firstName: 'Mark', lastName: 'Garcia', role: USER_ROLES.USER, isAdmin: 0, isActive: true, employmentType: 'FT', isApprentice: false, foremanUserId: 'FM_A' },
        { id: 'TR_5', email: 'tr5@test.com', firstName: 'Nick', lastName: 'Lopez', role: USER_ROLES.USER, isAdmin: 0, isActive: true, employmentType: 'FT', isApprentice: false, foremanUserId: 'FM_A' },
        { id: 'TR_6', email: 'tr6@test.com', firstName: 'Oscar', lastName: 'Lee', role: USER_ROLES.USER, isAdmin: 0, isActive: true, employmentType: 'FT', isApprentice: false, foremanUserId: 'FM_B' },
        { id: 'TR_7', email: 'tr7@test.com', firstName: 'Paul', lastName: 'Walker', role: USER_ROLES.USER, isAdmin: 0, isActive: true, employmentType: 'FT', isApprentice: false, foremanUserId: 'FM_B' },
        { id: 'TR_8', email: 'tr8@test.com', firstName: 'Quinn', lastName: 'Hall', role: USER_ROLES.USER, isAdmin: 0, isActive: true, employmentType: 'FT', isApprentice: false, foremanUserId: 'FM_B' },
        { id: 'TR_9', email: 'tr9@test.com', firstName: 'Ryan', lastName: 'Allen', role: USER_ROLES.USER, isAdmin: 0, isActive: true, employmentType: 'FT', isApprentice: false, foremanUserId: 'FM_B' },
        { id: 'TR_10', email: 'tr10@test.com', firstName: 'Sam', lastName: 'Young', role: USER_ROLES.USER, isAdmin: 0, isActive: true, employmentType: 'FT', isApprentice: false, foremanUserId: 'FM_B' },
        { id: 'TR_11', email: 'tr11@test.com', firstName: 'Tim', lastName: 'King', role: USER_ROLES.USER, isAdmin: 0, isActive: true, employmentType: 'FT', isApprentice: false, foremanUserId: 'FM_C' },
        { id: 'TR_12', email: 'tr12@test.com', firstName: 'Vince', lastName: 'Wright', role: USER_ROLES.USER, isAdmin: 0, isActive: true, employmentType: 'FT', isApprentice: false, foremanUserId: 'FM_C' },
        { id: 'TR_13', email: 'tr13@test.com', firstName: 'Wayne', lastName: 'Scott', role: USER_ROLES.USER, isAdmin: 0, isActive: true, employmentType: 'FT', isApprentice: false, foremanUserId: 'FM_C' },
        { id: 'TR_14', email: 'tr14@test.com', firstName: 'Zach', lastName: 'Adams', role: USER_ROLES.USER, isAdmin: 0, isActive: true, employmentType: 'FT', isApprentice: false, foremanUserId: 'FM_C' },
        { id: 'TR_15', email: 'tr15@test.com', firstName: 'Dan', lastName: 'Nelson', role: USER_ROLES.USER, isAdmin: 0, isActive: false, employmentType: 'FT', isApprentice: false, foremanUserId: 'FM_C' },
        { id: 'AP_1', email: 'ap1@test.com', firstName: 'Alex', lastName: 'Parker', role: USER_ROLES.USER, isAdmin: 0, isActive: true, employmentType: 'Apprentice', isApprentice: true, foremanUserId: 'FM_A' },
        { id: 'AP_2', email: 'ap2@test.com', firstName: 'Ben', lastName: 'Cooper', role: USER_ROLES.USER, isAdmin: 0, isActive: true, employmentType: 'Apprentice', isApprentice: true, foremanUserId: 'FM_A' },
        { id: 'AP_3', email: 'ap3@test.com', firstName: 'Chris', lastName: 'Reed', role: USER_ROLES.USER, isAdmin: 0, isActive: true, employmentType: 'Apprentice', isApprentice: true, foremanUserId: 'FM_B' },
        { id: 'AP_4', email: 'ap4@test.com', firstName: 'Dave', lastName: 'Morgan', role: USER_ROLES.USER, isAdmin: 0, isActive: true, employmentType: 'Apprentice', isApprentice: true, foremanUserId: 'FM_B' },
        { id: 'AP_5', email: 'ap5@test.com', firstName: 'Ed', lastName: 'Bailey', role: USER_ROLES.USER, isAdmin: 0, isActive: true, employmentType: 'Apprentice', isApprentice: true, foremanUserId: 'FM_C' },
        { id: 'AP_6', email: 'ap6@test.com', firstName: 'Finn', lastName: 'Howard', role: USER_ROLES.USER, isAdmin: 0, isActive: true, employmentType: 'Apprentice', isApprentice: true, foremanUserId: 'FM_C' },
        { id: 'AP_7', email: 'ap7@test.com', firstName: 'George', lastName: 'Ward', role: USER_ROLES.USER, isAdmin: 0, isActive: true, employmentType: 'Apprentice', isApprentice: true, foremanUserId: 'FM_A' },
        { id: 'AP_8', email: 'ap8@test.com', firstName: 'Harry', lastName: 'Cox', role: USER_ROLES.USER, isAdmin: 0, isActive: true, employmentType: 'Apprentice', isApprentice: true, foremanUserId: 'FM_B' },
        { id: 'AP_9', email: 'ap9@test.com', firstName: 'Ian', lastName: 'Bell', role: USER_ROLES.USER, isAdmin: 0, isActive: true, employmentType: 'Apprentice', isApprentice: true, foremanUserId: 'FM_C' },
        { id: 'AP_10', email: 'ap10@test.com', firstName: 'Jake', lastName: 'Murphy', role: USER_ROLES.USER, isAdmin: 0, isActive: false, employmentType: 'Apprentice', isApprentice: true, foremanUserId: 'FM_A' },
      ];

      const createdUsers = [];
      for (const u of testUsers) {
        await storage.upsertUser({ id: u.id, email: u.email, firstName: u.firstName, lastName: u.lastName, profileImageUrl: null });
        const updated = await storage.updateUser(u.id, { 
          role: u.role, 
          isAdmin: u.isAdmin, 
          isActive: u.isActive, 
          employmentType: u.employmentType, 
          isApprentice: u.isApprentice,
          foremanUserId: u.foremanUserId || null,
        } as any);
        createdUsers.push(updated);
      }

      const testJobs = [
        { jobNo: 'RES-001', address: '12 Oak Street, Parramatta NSW 2150', clientName: 'Smith Residence', isActive: true },
        { jobNo: 'RES-002', address: '45 Elm Avenue, Chatswood NSW 2067', clientName: 'Jones Family Home', isActive: true },
        { jobNo: 'RES-003', address: '78 Pine Road, Bondi NSW 2026', clientName: 'Williams House', isActive: true },
        { jobNo: 'RES-004', address: '23 Maple Crescent, Ryde NSW 2112', clientName: 'Brown Residence', isActive: true },
        { jobNo: 'RES-005', address: '91 Cedar Lane, Epping NSW 2121', clientName: 'Taylor Home', isActive: true },
        { jobNo: 'COM-001', address: '100 George Street, Sydney NSW 2000', clientName: 'CBD Office Tower', isActive: true },
        { jobNo: 'COM-002', address: '250 Pitt Street, Sydney NSW 2000', clientName: 'Pitt Street Mall Retail', isActive: true },
        { jobNo: 'COM-003', address: '88 Walker Street, North Sydney NSW 2060', clientName: 'North Shore Medical Centre', isActive: true },
        { jobNo: 'COM-004', address: '15 Blue Street, North Sydney NSW 2060', clientName: 'Harbour View Apartments', isActive: true },
        { jobNo: 'COM-005', address: '500 Pacific Highway, St Leonards NSW 2065', clientName: 'Pacific Business Park', isActive: true },
        { jobNo: 'COM-006', address: '33 Berry Street, North Sydney NSW 2060', clientName: 'Berry Street Complex', isActive: true },
        { jobNo: 'COM-007', address: '1 Olympic Drive, Homebush NSW 2127', clientName: 'Olympic Park Arena', isActive: true },
        { jobNo: 'CIV-001', address: 'Great Western Highway, Penrith NSW 2750', clientName: 'Penrith Council Infrastructure', isActive: true },
        { jobNo: 'CIV-002', address: 'Parramatta Road, Auburn NSW 2144', clientName: 'Auburn Stormwater Upgrade', isActive: true },
        { jobNo: 'CIV-003', address: 'Victoria Road, Gladesville NSW 2111', clientName: 'Gladesville Bridge Works', isActive: true },
        { jobNo: 'CIV-004', address: 'Old Windsor Road, Castle Hill NSW 2154', clientName: 'Hills District Sewer Main', isActive: true },
        { jobNo: 'CIV-005', address: 'Canterbury Road, Canterbury NSW 2193', clientName: 'Canterbury Rd Water Main', isActive: true },
        { jobNo: 'RES-006', address: '55 Beach Road, Coogee NSW 2034', clientName: 'Coogee Beach Villa', isActive: true },
        { jobNo: 'COM-008', address: '200 Crown Street, Wollongong NSW 2500', clientName: 'Wollongong Shopping Centre', isActive: false },
        { jobNo: 'RES-007', address: '10 Station Street, Penrith NSW 2750', clientName: 'Penrith Duplex', isActive: false },
      ];

      const createdJobs = [];
      for (const j of testJobs) {
        const existingJob = await storage.getJobByJobNo(j.jobNo);
        if (existingJob) {
          const updated = await storage.updateJob(existingJob.id, { address: j.address, clientName: j.clientName, isActive: j.isActive });
          createdJobs.push(updated);
        } else {
          const created = await storage.createJob({ ...j, normalizedAddress: j.address.toLowerCase().replace(/[^a-z0-9]/g, ''), createdBy: actorId });
          createdJobs.push(created);
        }
      }

      const testHolidays = [
        { name: 'New Year\'s Day', date: '2026-01-01', type: 'PUBLIC_HOLIDAY', isPaidDefault: true, defaultHours: 8, notes: 'National public holiday', isActive: true },
        { name: 'Australia Day', date: '2026-01-26', type: 'PUBLIC_HOLIDAY', isPaidDefault: true, defaultHours: 8, notes: 'National public holiday', isActive: true },
        { name: 'Good Friday', date: '2026-04-03', type: 'PUBLIC_HOLIDAY', isPaidDefault: true, defaultHours: 8, notes: 'National public holiday', isActive: true },
        { name: 'Company Picnic Day', date: '2026-06-15', type: 'COMPANY_HOLIDAY', isPaidDefault: true, defaultHours: 4, notes: 'Annual company picnic - half day', isActive: true },
        { name: 'Christmas Day', date: '2026-12-25', type: 'PUBLIC_HOLIDAY', isPaidDefault: true, defaultHours: 8, notes: 'National public holiday', isActive: true },
      ];

      const createdHolidays = [];
      for (const h of testHolidays) {
        try {
          const holiday = await storage.createHoliday({
            ...h,
            createdByUserId: actorId,
          });
          createdHolidays.push(holiday);
        } catch (e: any) {
          if (e.message?.includes('duplicate') || e.code === '23505') {
            createdHolidays.push({ name: h.name, date: h.date, skipped: true });
          } else {
            throw e;
          }
        }
      }

      let policy;
      const existingPolicies = await storage.getOvertimePolicies();
      const existingSeed = existingPolicies.find(p => p.policyName === 'Default Test Policy');
      if (existingSeed) {
        policy = existingSeed;
      } else {
        policy = await storage.createOvertimePolicy({
          policyName: 'Default Test Policy',
          ordinaryDailyHours: '8',
          otBand1Hours: '2',
          otBand1Multiplier: '1.5',
          otBand2Multiplier: '2.0',
          minShiftHours: null,
          roundingIncrement: '0.25',
          appliesBy: 'daily',
          effectiveFrom: '2025-01-01',
          isActive: true,
          createdBy: actorId,
        });
      }

      const payProfileDefs = [
        { userId: 'TR_1', baseHourlyRate: '55.00' },
        { userId: 'TR_2', baseHourlyRate: '55.00' },
        { userId: 'TR_3', baseHourlyRate: '52.00' },
        { userId: 'TR_4', baseHourlyRate: '52.00' },
        { userId: 'TR_5', baseHourlyRate: '50.00' },
        { userId: 'TR_6', baseHourlyRate: '50.00' },
        { userId: 'TR_7', baseHourlyRate: '48.00' },
        { userId: 'TR_8', baseHourlyRate: '48.00' },
        { userId: 'TR_9', baseHourlyRate: '45.00' },
        { userId: 'TR_10', baseHourlyRate: '45.00' },
        { userId: 'TR_11', baseHourlyRate: '55.00' },
        { userId: 'TR_12', baseHourlyRate: '50.00' },
        { userId: 'TR_13', baseHourlyRate: '50.00' },
        { userId: 'TR_14', baseHourlyRate: '48.00' },
        { userId: 'TR_15', baseHourlyRate: '45.00' },
        { userId: 'AP_1', baseHourlyRate: '28.00' },
        { userId: 'AP_2', baseHourlyRate: '28.00' },
        { userId: 'AP_3', baseHourlyRate: '26.00' },
        { userId: 'AP_4', baseHourlyRate: '26.00' },
        { userId: 'AP_5', baseHourlyRate: '24.00' },
        { userId: 'AP_6', baseHourlyRate: '24.00' },
        { userId: 'AP_7', baseHourlyRate: '22.00' },
        { userId: 'AP_8', baseHourlyRate: '22.00' },
        { userId: 'AP_9', baseHourlyRate: '20.00' },
        { userId: 'AP_10', baseHourlyRate: '20.00' },
        { userId: 'FM_A', baseHourlyRate: '65.00' },
        { userId: 'FM_B', baseHourlyRate: '62.00' },
        { userId: 'FM_C', baseHourlyRate: '60.00' },
      ];

      const createdProfiles = [];
      for (const pp of payProfileDefs) {
        const existing = await storage.getEmployeePayProfiles({ userId: pp.userId, activeOnly: true });
        for (const ep of existing) {
          await storage.updateEmployeePayProfile(ep.id, { isActive: false });
        }
        const profile = await storage.createEmployeePayProfile({
          userId: pp.userId,
          overtimePolicyId: policy.id,
          baseHourlyRate: pp.baseHourlyRate,
          effectiveFrom: '2025-01-01',
          isActive: true,
          createdBy: actorId,
        });
        createdProfiles.push(profile);
      }

      await storage.createAuditLog({
        userId: actorId,
        action: 'seed_test_data',
        details: { 
          usersCreated: testUsers.map(u => u.id),
          jobsCreated: createdJobs.length,
          holidaysCreated: createdHolidays.length,
          policyId: policy.id,
          profilesCreated: createdProfiles.length,
        },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json({
        message: 'Full test company seeded successfully',
        summary: {
          users: { total: createdUsers.length, principals: 1, admins: 2, foremen: 3, tradespeople: 15, apprentices: 10, inactive: 2 },
          jobs: { total: createdJobs.length, active: testJobs.filter(j => j.isActive).length, archived: testJobs.filter(j => !j.isActive).length },
          holidays: createdHolidays.length,
          payProfiles: createdProfiles.length,
          policy: { id: policy.id, name: policy.policyName },
        },
        users: createdUsers.map(u => ({ id: u?.id, name: `${u?.firstName} ${u?.lastName}`, role: u?.role, isActive: u?.isActive, foremanUserId: (u as any)?.foremanUserId })),
      });
    } catch (error) {
      console.error("Error seeding test data:", error);
      res.status(500).json({ message: "Failed to seed test data" });
    }
  });

  // ==========================================
  // Public Holidays CRUD
  // ==========================================
  // ==========================================
  // Holiday Calendar API (unified public + company holidays)
  // ==========================================

  app.get('/api/holidays', isAuthenticated, async (req: any, res) => {
    try {
      const year = req.query.year ? parseInt(req.query.year as string) : undefined;
      const type = req.query.type as string | undefined;
      const inactiveOnly = req.query.inactiveOnly === 'true';
      const activeOnly = inactiveOnly ? false : (req.query.activeOnly !== 'false');
      const result = await storage.getHolidays({ activeOnly, inactiveOnly, year, type });
      res.json(result);
    } catch (error) {
      console.error("Error fetching holidays:", error);
      res.status(500).json({ message: "Failed to fetch holidays" });
    }
  });

  app.get('/api/admin/holidays', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const year = req.query.year ? parseInt(req.query.year as string) : undefined;
      const type = req.query.type as string | undefined;
      const inactiveOnly = req.query.inactiveOnly === 'true';
      const activeOnly = inactiveOnly ? false : (req.query.activeOnly === 'true');
      const result = await storage.getHolidays({ activeOnly, inactiveOnly, year, type });
      res.json(result);
    } catch (error) {
      console.error("Error fetching admin holidays:", error);
      res.status(500).json({ message: "Failed to fetch holidays" });
    }
  });

  app.get('/api/holidays/for-week', isAuthenticated, async (req: any, res) => {
    try {
      const weekEnding = req.query.weekEnding as string;
      if (!weekEnding) {
        return res.status(400).json({ message: "weekEnding query parameter required" });
      }
      const endDate = new Date(weekEnding + 'T00:00:00');
      const startDate = new Date(endDate);
      startDate.setDate(startDate.getDate() - 6);
      const startStr = startDate.toISOString().split('T')[0];
      const endStr = endDate.toISOString().split('T')[0];
      const result = await storage.getHolidaysForDateRange(startStr, endStr);
      res.json(result);
    } catch (error) {
      console.error("Error fetching holidays for week:", error);
      res.status(500).json({ message: "Failed to fetch holidays" });
    }
  });

  app.get('/api/holidays/:id', isAuthenticated, async (req: any, res) => {
    try {
      const holiday = await storage.getHolidayById(req.params.id);
      if (!holiday) {
        return res.status(404).json({ message: "Holiday not found" });
      }
      res.json(holiday);
    } catch (error) {
      console.error("Error fetching holiday:", error);
      res.status(500).json({ message: "Failed to fetch holiday" });
    }
  });

  app.post('/api/admin/holidays', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const userId = req.user?.claims?.sub;
      const { date, name, type, isPaidDefault, defaultHours, notes } = req.body;
      if (!date || !name) {
        return res.status(400).json({ message: "Date and name are required" });
      }
      if (type && !['PUBLIC_HOLIDAY', 'COMPANY_HOLIDAY'].includes(type)) {
        return res.status(400).json({ message: "Type must be PUBLIC_HOLIDAY or COMPANY_HOLIDAY" });
      }
      const existing = await storage.getHolidayForDate(date);
      if (existing) {
        return res.status(409).json({ message: `A holiday already exists on ${date}: "${existing.name}"` });
      }
      const holiday = await storage.createHoliday({
        date,
        name: name.trim(),
        type: type || 'PUBLIC_HOLIDAY',
        isPaidDefault: isPaidDefault !== false,
        defaultHours: defaultHours != null ? parseFloat(defaultHours) : null,
        notes: notes?.trim() || null,
        isActive: true,
        createdByUserId: userId,
      });

      await storage.createAuditLog({
        userId,
        action: 'holiday_created',
        details: { holidayId: holiday.id, date, name: holiday.name, type: holiday.type },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      const refillCount = await applyHolidayToTimesheets(date, holiday.id, holiday.name, holiday.type, true);

      res.json({ ...holiday, refillCount });
    } catch (error) {
      console.error("Error creating holiday:", error);
      res.status(500).json({ message: "Failed to create holiday" });
    }
  });

  app.patch('/api/admin/holidays/:id', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const userId = req.user?.claims?.sub;
      const { id } = req.params;
      const existing = await storage.getHolidayById(id);
      if (!existing) {
        return res.status(404).json({ message: "Holiday not found" });
      }
      const updateData: any = {};
      if (req.body.date !== undefined) updateData.date = req.body.date;
      if (req.body.name !== undefined) updateData.name = req.body.name.trim();
      if (req.body.type !== undefined) {
        if (!['PUBLIC_HOLIDAY', 'COMPANY_HOLIDAY'].includes(req.body.type)) {
          return res.status(400).json({ message: "Type must be PUBLIC_HOLIDAY or COMPANY_HOLIDAY" });
        }
        updateData.type = req.body.type;
      }
      if (req.body.isPaidDefault !== undefined) updateData.isPaidDefault = req.body.isPaidDefault;
      if (req.body.defaultHours !== undefined) updateData.defaultHours = req.body.defaultHours != null ? parseFloat(req.body.defaultHours) : null;
      if (req.body.notes !== undefined) updateData.notes = req.body.notes?.trim() || null;
      if (req.body.isActive !== undefined) updateData.isActive = req.body.isActive;

      const holiday = await storage.updateHoliday(id, updateData);

      await storage.createAuditLog({
        userId,
        action: 'holiday_updated',
        details: { holidayId: id, changes: updateData, previousName: existing.name },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      if (holiday.isActive) {
        const refillCount = await applyHolidayToTimesheets(holiday.date, holiday.id, holiday.name, holiday.type, true);
        res.json({ ...holiday, refillCount });
      } else {
        const refillCount = await applyHolidayToTimesheets(existing.date, id, existing.name, existing.type, false);
        res.json({ ...holiday, refillCount });
      }
    } catch (error) {
      console.error("Error updating holiday:", error);
      res.status(500).json({ message: "Failed to update holiday" });
    }
  });

  app.post('/api/admin/holidays/:id/deactivate', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const userId = req.user?.claims?.sub;
      const { id } = req.params;
      const existing = await storage.getHolidayById(id);
      if (!existing) {
        return res.status(404).json({ message: "Holiday not found" });
      }
      const holiday = await storage.deactivateHoliday(id);

      await storage.createAuditLog({
        userId,
        action: 'holiday_deactivated',
        details: { holidayId: id, name: existing.name, date: existing.date },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      const refillCount = await applyHolidayToTimesheets(existing.date, id, existing.name, existing.type, false);
      res.json({ ...holiday, refillCount });
    } catch (error) {
      console.error("Error deactivating holiday:", error);
      res.status(500).json({ message: "Failed to deactivate holiday" });
    }
  });

  app.delete('/api/admin/holidays/:id', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const userId = req.user?.claims?.sub;
      const { id } = req.params;
      const existing = await storage.getHolidayById(id);
      if (!existing) {
        return res.status(404).json({ message: "Holiday not found" });
      }
      const refillCount = await applyHolidayToTimesheets(existing.date, id, existing.name, existing.type, false);
      await storage.deleteHoliday(id);

      await storage.createAuditLog({
        userId,
        action: 'holiday_deleted',
        details: { holidayId: id, name: existing.name, date: existing.date },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json({ message: "Holiday deleted", refillCount });
    } catch (error) {
      console.error("Error deleting holiday:", error);
      res.status(500).json({ message: "Failed to delete holiday" });
    }
  });

  app.post('/api/admin/holidays/bulk-refill', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const userId = req.user?.claims?.sub;
      const holidays = await storage.getHolidays({ activeOnly: true });
      let totalRefilled = 0;
      const results: { holidayId: string; name: string; date: string; refillCount: number }[] = [];
      
      for (const holiday of holidays) {
        const refillCount = await applyHolidayToTimesheets(holiday.date, holiday.id, holiday.name, holiday.type, true);
        totalRefilled += refillCount;
        if (refillCount > 0) {
          results.push({ holidayId: holiday.id, name: holiday.name, date: holiday.date, refillCount });
        }
      }

      await storage.createAuditLog({
        userId,
        action: 'holidays_bulk_refill',
        details: { totalRefilled, holidayCount: holidays.length, results },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json({ totalRefilled, holidayCount: holidays.length, results });
    } catch (error) {
      console.error("Error bulk refilling holidays:", error);
      res.status(500).json({ message: "Failed to bulk refill holidays" });
    }
  });

  // Legacy public-holidays routes (redirect to new holidays API)
  app.get('/api/public-holidays', isAuthenticated, async (req: any, res) => {
    try {
      const year = req.query.year ? parseInt(req.query.year) : undefined;
      const result = await storage.getHolidays({ activeOnly: true, year });
      res.json(result);
    } catch (error) {
      console.error("Error fetching public holidays:", error);
      res.status(500).json({ message: "Failed to fetch public holidays" });
    }
  });

  app.get('/api/public-holidays/for-week', isAuthenticated, async (req: any, res) => {
    try {
      const weekEnding = req.query.weekEnding as string;
      if (!weekEnding) {
        return res.status(400).json({ message: "weekEnding query parameter required" });
      }
      const endDate = new Date(weekEnding + 'T00:00:00');
      const startDate = new Date(endDate);
      startDate.setDate(startDate.getDate() - 6);
      const startStr = startDate.toISOString().split('T')[0];
      const endStr = endDate.toISOString().split('T')[0];
      const result = await storage.getHolidaysForDateRange(startStr, endStr);
      res.json(result);
    } catch (error) {
      console.error("Error fetching public holidays for week:", error);
      res.status(500).json({ message: "Failed to fetch public holidays" });
    }
  });

  app.post('/api/admin/public-holidays', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const userId = req.user?.claims?.sub;
      const { date, name, region } = req.body;
      if (!date || !name) {
        return res.status(400).json({ message: "Date and name are required" });
      }
      const holiday = await storage.createHoliday({
        date,
        name: name.trim(),
        type: 'PUBLIC_HOLIDAY',
        isPaidDefault: true,
        isActive: true,
        createdByUserId: userId,
      });
      res.json(holiday);
    } catch (error) {
      console.error("Error creating public holiday:", error);
      res.status(500).json({ message: "Failed to create public holiday" });
    }
  });

  app.patch('/api/admin/public-holidays/:id', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const { id } = req.params;
      const existing = await storage.getHolidayById(id);
      if (!existing) {
        return res.status(404).json({ message: "Public holiday not found" });
      }
      const updateData: any = {};
      if (req.body.date !== undefined) updateData.date = req.body.date;
      if (req.body.name !== undefined) updateData.name = req.body.name;
      if (req.body.isEnabled !== undefined) updateData.isActive = req.body.isEnabled;
      const holiday = await storage.updateHoliday(id, updateData);
      res.json(holiday);
    } catch (error) {
      console.error("Error updating public holiday:", error);
      res.status(500).json({ message: "Failed to update public holiday" });
    }
  });

  app.delete('/api/admin/public-holidays/:id', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const { id } = req.params;
      await storage.deleteHoliday(id);
      res.json({ message: "Public holiday deleted" });
    } catch (error) {
      console.error("Error deleting public holiday:", error);
      res.status(500).json({ message: "Failed to delete public holiday" });
    }
  });

  // ==========================================
  // Standard Shift Settings
  // ==========================================
  app.get('/api/shift-settings', isAuthenticated, async (req: any, res) => {
    try {
      const shiftSettings = await storage.getShiftSettings();
      res.json(shiftSettings);
    } catch (error) {
      console.error("Error fetching shift settings:", error);
      res.status(500).json({ message: "Failed to fetch shift settings" });
    }
  });

  app.post('/api/admin/shift-settings', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const allowedKeys = ['standard_shift_start', 'standard_shift_end', 'default_break_minutes', 'week_start_day', 'leave_hours_mode'];
      const updates: Record<string, string> = {};
      for (const [key, value] of Object.entries(req.body)) {
        if (allowedKeys.includes(key) && typeof value === 'string') {
          updates[key] = value;
        }
      }
      if (Object.keys(updates).length === 0) {
        return res.status(400).json({ message: "No valid settings provided" });
      }

      const beforeSettings = await storage.getShiftSettings();
      await storage.updateShiftSettings(updates);
      const afterSettings = await storage.getShiftSettings();

      await storage.createAuditLog({
        userId,
        action: 'shift_settings_updated',
        details: { before: beforeSettings, after: afterSettings, changes: updates },
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.json(afterSettings);
    } catch (error) {
      console.error("Error updating shift settings:", error);
      res.status(500).json({ message: "Failed to update shift settings" });
    }
  });

  // Start reminder scheduler on server init (but don't block)
  setTimeout(() => {
    reminderScheduler.start().catch(err => {
      console.error('[Server] Failed to start reminder scheduler:', err);
    });
  }, 5000);

  const httpServer = createServer(app);
  return httpServer;
}

import type { Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { setupAuth, isAuthenticated } from "./replitAuth";
import { z } from "zod";
import { 
  dailyEntrySchema, 
  jobEntrySchema, 
  USER_ROLES, 
  PERMISSION_KEYS, 
  AUDIT_ACTIONS,
  TIMESHEET_STATUS 
} from "@shared/schema";
import { registerObjectStorageRoutes } from "./replit_integrations/object_storage";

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
    if (!user || (user.role !== USER_ROLES.ADMIN && user.role !== USER_ROLES.PRINCIPAL)) {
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
    if (!user || user.role !== USER_ROLES.PRINCIPAL) {
      return res.status(403).json({ message: "Principal admin access required" });
    }

    next();
  } catch (error) {
    console.error("Principal admin check error:", error);
    res.status(500).json({ message: "Principal admin check failed" });
  }
};

// Helper to get client IP
const getClientIp = (req: Request): string => {
  return (req.headers['x-forwarded-for'] as string)?.split(',')[0] || req.socket.remoteAddress || '';
};

// Helper function to normalize daily entries and recalculate totals
const normalizeDailyEntry = (entry: any): any => {
  if (!entry) return entry;
  
  // Ensure jobs array exists and normalize it
  const jobs = Array.isArray(entry.jobs) ? entry.jobs.map((job: any) => ({
    jobNo: job?.jobNo || '',
    location: job?.location || '',
    kilometers: typeof job?.kilometers === 'number' ? job.kilometers : undefined,
  })) : [];
  
  // Recalculate totalKilometers from jobs
  const totalKilometers = jobs.reduce((sum: number, job: any) => sum + (job.kilometers || 0), 0);
  
  return {
    ...entry,
    jobs,
    totalKilometers: totalKilometers > 0 ? totalKilometers : undefined,
  };
};

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;

export async function registerRoutes(app: Express): Promise<Server> {
  // Auth middleware
  await setupAuth(app);
  
  // Object storage routes for file uploads
  registerObjectStorageRoutes(app);

  // Auth routes
  app.get('/api/auth/user', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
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
      
      // Normalize daily entries and recalculate totals
      const normalizedDays: Record<string, any> = {};
      let totalKilometersFromDays = 0;
      
      for (const day of DAYS) {
        const normalized = normalizeDailyEntry(req.body[day]);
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

  app.post('/api/timesheets/submit', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      
      // Validate employee declaration - must be true to submit
      if (req.body.employeeDeclaration !== true) {
        return res.status(400).json({ 
          error: 'Employee declaration is required. You must confirm that the information provided is true and accurate before submitting.' 
        });
      }
      
      // Normalize daily entries and recalculate totals
      const normalizedDays: Record<string, any> = {};
      let totalKilometersFromDays = 0;
      
      for (const day of DAYS) {
        const normalized = normalizeDailyEntry(req.body[day]);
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
        status: TIMESHEET_STATUS.SUBMITTED,
        submittedAt: new Date(),
        submittedIpAddress: getClientIp(req),
        submittedUserAgent: req.headers['user-agent'],
        employeeDeclaration: req.body.employeeDeclaration === true,
        totalHours: toNumberOrNull(req.body.totalHours),
        overtimeR1: toNumberOrNull(req.body.overtimeR1),
        overtimeR2: toNumberOrNull(req.body.overtimeR2),
        sickLeave: toNumberOrNull(req.body.sickLeave),
        rdo: toNumberOrNull(req.body.rdo),
        annualLeave: toNumberOrNull(req.body.annualLeave),
        totalKilometers: totalKilometersFromDays > 0 ? totalKilometersFromDays : toNumberOrNull(req.body.totalKilometers),
      };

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
      
      // TODO: Send email with timesheet PDF
      // This will be implemented when email integration is set up
      
      res.json(timesheet);
    } catch (error) {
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

  app.get('/api/timesheets/:id', isAuthenticated, async (req: any, res) => {
    try {
      const timesheet = await storage.getTimesheetById(req.params.id);
      if (!timesheet) {
        return res.status(404).json({ message: "Timesheet not found" });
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

  // Distance calculation endpoint using Google Maps Distance Matrix API
  app.post('/api/calculate-distance', isAuthenticated, async (req: any, res) => {
    try {
      const { origin, destination } = req.body;
      
      if (!origin || !destination) {
        return res.status(400).json({ message: "Origin and destination are required" });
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
      const kilometers = Math.round((distanceInMeters / 1000) * 10) / 10; // Round to 1 decimal

      res.json({ 
        kilometers,
        distance: element.distance.text,
        duration: element.duration.text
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

  // ============= PERMISSION ROUTES =============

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

  // Approve timesheet (admin only)
  app.post('/api/admin/timesheets/:id/approve', isAuthenticated, isAdminOrPrincipal, async (req: any, res) => {
    try {
      const timesheetId = req.params.id;
      const actorId = req.user.claims.sub;

      const timesheet = await storage.getTimesheetById(timesheetId);
      if (!timesheet) {
        return res.status(404).json({ message: "Timesheet not found" });
      }

      if (timesheet.status !== TIMESHEET_STATUS.SUBMITTED) {
        return res.status(400).json({ message: "Timesheet must be in submitted status to approve" });
      }

      const updatedTimesheet = await storage.updateTimesheet(timesheetId, {
        status: TIMESHEET_STATUS.APPROVED,
        approvedBy: actorId,
        approvedAt: new Date(),
        isLocked: true,
        lockedBy: actorId,
        lockedAt: new Date(),
      } as any);

      // Create audit log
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

      if (timesheet.status !== TIMESHEET_STATUS.SUBMITTED) {
        return res.status(400).json({ message: "Timesheet must be in submitted status to reject" });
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

        const updatedTimesheet = await storage.updateTimesheet(timesheetId, {
          ...pendingData,
          status: TIMESHEET_STATUS.APPROVED,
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

  const httpServer = createServer(app);
  return httpServer;
}

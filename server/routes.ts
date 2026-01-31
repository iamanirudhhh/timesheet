import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { setupAuth, isAuthenticated } from "./replitAuth";
import { z } from "zod";
import type { DailyEntry } from "@shared/schema";
import { registerObjectStorageRoutes } from "./replit_integrations/object_storage";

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
      
      // Clean and prepare data - properly coerce numbers
      const cleanedData = {
        ...req.body,
        userId,
        status: 'draft',
        totalHours: toNumberOrNull(req.body.totalHours),
        overtimeR1: toNumberOrNull(req.body.overtimeR1),
        overtimeR2: toNumberOrNull(req.body.overtimeR2),
        sickLeave: toNumberOrNull(req.body.sickLeave),
        rdo: toNumberOrNull(req.body.rdo),
        annualLeave: toNumberOrNull(req.body.annualLeave),
        totalTravel: toNumberOrNull(req.body.totalTravel),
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
      
      // Clean and prepare data - properly coerce numbers
      const cleanedData = {
        ...req.body,
        userId,
        status: 'submitted',
        totalHours: toNumberOrNull(req.body.totalHours),
        overtimeR1: toNumberOrNull(req.body.overtimeR1),
        overtimeR2: toNumberOrNull(req.body.overtimeR2),
        sickLeave: toNumberOrNull(req.body.sickLeave),
        rdo: toNumberOrNull(req.body.rdo),
        annualLeave: toNumberOrNull(req.body.annualLeave),
        totalTravel: toNumberOrNull(req.body.totalTravel),
      };

      const timesheet = await storage.createTimesheet(cleanedData);
      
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

  const httpServer = createServer(app);
  return httpServer;
}

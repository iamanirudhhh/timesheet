import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { setupAuth, isAuthenticated } from "./replitAuth";
import { z } from "zod";
import { dailyEntrySchema, jobEntrySchema } from "@shared/schema";
import { registerObjectStorageRoutes } from "./replit_integrations/object_storage";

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
        status: 'submitted',
        totalHours: toNumberOrNull(req.body.totalHours),
        overtimeR1: toNumberOrNull(req.body.overtimeR1),
        overtimeR2: toNumberOrNull(req.body.overtimeR2),
        sickLeave: toNumberOrNull(req.body.sickLeave),
        rdo: toNumberOrNull(req.body.rdo),
        annualLeave: toNumberOrNull(req.body.annualLeave),
        totalKilometers: totalKilometersFromDays > 0 ? totalKilometersFromDays : toNumberOrNull(req.body.totalKilometers),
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

  const httpServer = createServer(app);
  return httpServer;
}

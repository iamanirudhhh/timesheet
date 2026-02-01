import * as cron from 'node-cron';
import { storage } from './storage';
import { emailService } from './emailService';

interface ReminderSettings {
  daysBefore: number;
  dayOfWeek: number; // 0 = Sunday, 1 = Monday, etc.
  reminderTime: string; // HH:MM format
  maxReminders: number;
  escalateAfter: number; // Escalate to admin after X reminders
  enabled: boolean;
}

interface UserReminder {
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  weekEnding: string;
  reminderType: 'missing' | 'overdue' | 'rejected';
  reminderNumber: number;
}

class ReminderScheduler {
  private cronJob: cron.ScheduledTask | null = null;
  private isRunning: boolean = false;
  private lastRunTime: Date | null = null;

  constructor() {
    console.log('[ReminderScheduler] Initializing...');
  }

  async start() {
    if (this.cronJob) {
      console.log('[ReminderScheduler] Already running');
      return;
    }

    const settings = await this.getSettings();
    if (!settings.enabled) {
      console.log('[ReminderScheduler] Reminders are disabled');
      return;
    }

    // Validate daysBefore/dayOfWeek alignment
    // dayOfWeek: 0=Sunday, 5=Friday, 6=Saturday
    // For optimal results, dayOfWeek should be (7 - daysBefore) % 7
    const expectedDayOfWeek = (7 - settings.daysBefore) % 7;
    if (settings.daysBefore > 0 && settings.dayOfWeek !== expectedDayOfWeek) {
      console.warn(`[ReminderScheduler] Warning: daysBefore=${settings.daysBefore} but dayOfWeek=${settings.dayOfWeek}. ` +
        `For optimal alignment, dayOfWeek should be ${expectedDayOfWeek} (${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][expectedDayOfWeek]}). ` +
        `Reminders may target a different week than expected.`);
    }

    const cronExpression = this.buildCronExpression(settings);
    console.log(`[ReminderScheduler] Starting with cron: ${cronExpression} (daysBefore: ${settings.daysBefore}, dayOfWeek: ${settings.dayOfWeek})`);

    this.cronJob = cron.schedule(cronExpression, async () => {
      await this.runReminderJob();
    }, {
      timezone: 'Australia/Sydney',
    });

    console.log('[ReminderScheduler] Started successfully');
  }

  stop() {
    if (this.cronJob) {
      this.cronJob.stop();
      this.cronJob = null;
      console.log('[ReminderScheduler] Stopped');
    }
  }

  async restart() {
    this.stop();
    await this.start();
  }

  private buildCronExpression(settings: ReminderSettings): string {
    const [hours, minutes] = settings.reminderTime.split(':');
    return `${minutes} ${hours} * * ${settings.dayOfWeek}`;
  }

  private async getSettings(): Promise<ReminderSettings> {
    try {
      const daysBefore = await storage.getSetting('reminder_days_before');
      const dayOfWeek = await storage.getSetting('reminder_day_of_week');
      const reminderTime = await storage.getSetting('reminder_time');
      const maxReminders = await storage.getSetting('reminder_max_count');
      const escalateAfter = await storage.getSetting('reminder_escalate_after');
      const enabled = await storage.getSetting('reminders_enabled');

      return {
        daysBefore: parseInt(daysBefore?.value || '2'),
        dayOfWeek: parseInt(dayOfWeek?.value || '5'), // Friday
        reminderTime: reminderTime?.value || '09:00',
        maxReminders: parseInt(maxReminders?.value || '3'),
        escalateAfter: parseInt(escalateAfter?.value || '2'),
        enabled: enabled?.value !== 'false',
      };
    } catch (error) {
      console.error('[ReminderScheduler] Error loading settings:', error);
      return {
        daysBefore: 2,
        dayOfWeek: 5,
        reminderTime: '09:00',
        maxReminders: 3,
        escalateAfter: 2,
        enabled: true,
      };
    }
  }

  async runReminderJob() {
    if (this.isRunning) {
      console.log('[ReminderScheduler] Job already running, skipping');
      return;
    }

    this.isRunning = true;
    this.lastRunTime = new Date();
    console.log(`[ReminderScheduler] Running reminder job at ${this.lastRunTime.toISOString()}`);

    try {
      const settings = await this.getSettings();
      const reminders = await this.getUsersNeedingReminders(settings);

      console.log(`[ReminderScheduler] Found ${reminders.length} users needing reminders`);

      for (const reminder of reminders) {
        await this.sendReminder(reminder, settings);
      }

      console.log('[ReminderScheduler] Job completed');
    } catch (error) {
      console.error('[ReminderScheduler] Job failed:', error);
    } finally {
      this.isRunning = false;
    }
  }

  private async getUsersNeedingReminders(settings: ReminderSettings): Promise<UserReminder[]> {
    const reminders: UserReminder[] = [];

    try {
      // Calculate which week ending we should remind about using daysBefore setting
      const weekEnding = this.getTargetWeekEnding(settings.daysBefore);
      console.log(`[ReminderScheduler] Checking timesheets for week ending: ${weekEnding} (daysBefore: ${settings.daysBefore})`);
      const users = await storage.getAllActiveUsers();

      for (const user of users) {
        if (!user.email || !user.isActive) continue;

        const existingTimesheet = await storage.getTimesheetByUserAndWeek(user.id, weekEnding);
        
        const existingReminders = await storage.getReminderLogsForUserWeek(user.id, weekEnding);
        const reminderCount = existingReminders.length;

        if (reminderCount >= settings.maxReminders) {
          continue;
        }

        let reminderType: 'missing' | 'overdue' | 'rejected' | null = null;

        if (!existingTimesheet) {
          reminderType = 'missing';
        } else if (existingTimesheet.status === 'draft') {
          reminderType = 'overdue';
        } else if (existingTimesheet.status === 'rejected') {
          reminderType = 'rejected';
        }

        if (reminderType) {
          reminders.push({
            userId: user.id,
            email: user.email,
            firstName: user.firstName || '',
            lastName: user.lastName || '',
            weekEnding,
            reminderType,
            reminderNumber: reminderCount + 1,
          });
        }
      }
    } catch (error) {
      console.error('[ReminderScheduler] Error getting users needing reminders:', error);
    }

    return reminders;
  }

  private getCurrentWeekEnding(): string {
    return this.getTargetWeekEnding(0);
  }

  /**
   * Calculate the target week ending date based on daysBefore setting.
   * 
   * Business logic:
   * - daysBefore indicates how many days before week end to remind
   * - If we're within daysBefore days of a Sunday, remind about that week
   * - If we're past Sunday (e.g., Monday), remind about the PREVIOUS week's timesheets
   *   (since employees may have missed submitting for last week)
   * 
   * Examples:
   * - daysBefore=2, today is Friday: remind about upcoming Sunday (2 days away)
   * - daysBefore=2, today is Monday: remind about LAST Sunday (yesterday's week)
   * - daysBefore=0, today is Sunday: remind about today's week ending
   */
  private getTargetWeekEnding(daysBefore: number): string {
    const now = new Date();
    const dayOfWeek = now.getDay(); // 0 = Sunday, 6 = Saturday
    
    // Calculate days until next Sunday
    const daysUntilSunday = dayOfWeek === 0 ? 0 : (7 - dayOfWeek);
    
    // If we're more than daysBefore days from Sunday, we should remind about last week
    // This handles the case where scheduler runs early in the week
    if (daysUntilSunday > daysBefore && daysBefore > 0) {
      // Remind about LAST week's timesheets (may be overdue)
      const lastSunday = new Date(now);
      lastSunday.setDate(now.getDate() - dayOfWeek);
      console.log(`[ReminderScheduler] Today is ${daysUntilSunday} days from Sunday, but daysBefore=${daysBefore}. Targeting last Sunday.`);
      return lastSunday.toISOString().split('T')[0];
    }
    
    // Otherwise, remind about the upcoming (or current) week ending
    const weekEnding = new Date(now);
    weekEnding.setDate(now.getDate() + daysUntilSunday);
    return weekEnding.toISOString().split('T')[0];
  }

  private async sendReminder(reminder: UserReminder, settings: ReminderSettings) {
    const subject = this.getEmailSubject(reminder);
    const body = this.getEmailBody(reminder);

    const logEntry = {
      userId: reminder.userId,
      weekEnding: reminder.weekEnding,
      reminderType: reminder.reminderType,
      reminderNumber: reminder.reminderNumber,
      emailTo: reminder.email,
      emailSubject: subject,
      emailStatus: 'pending' as const,
    };

    try {
      const result = await emailService.send({
        to: reminder.email,
        subject,
        text: body,
        html: this.getEmailHtml(reminder),
      });

      if (result.success) {
        await storage.createReminderLog({
          ...logEntry,
          emailStatus: emailService.isReady() ? 'sent' : 'skipped',
        });

        if (reminder.reminderNumber >= settings.escalateAfter) {
          await this.escalateToAdmin(reminder, settings);
        }
      } else {
        await storage.createReminderLog({
          ...logEntry,
          emailStatus: 'failed',
          errorMessage: result.error,
        });
      }
    } catch (error: any) {
      await storage.createReminderLog({
        ...logEntry,
        emailStatus: 'failed',
        errorMessage: error.message,
      });
    }
  }

  private async escalateToAdmin(reminder: UserReminder, settings: ReminderSettings) {
    const admins = await storage.getAdminUsers();
    
    for (const admin of admins) {
      if (!admin.email) continue;

      const subject = `[ESCALATION] Timesheet not submitted: ${reminder.firstName} ${reminder.lastName}`;
      const body = `
Employee ${reminder.firstName} ${reminder.lastName} has not submitted their timesheet for the week ending ${reminder.weekEnding}.

This is reminder #${reminder.reminderNumber} and the employee has not responded.

Reason: ${reminder.reminderType === 'missing' ? 'No timesheet created' : 
         reminder.reminderType === 'rejected' ? 'Timesheet was rejected' : 
         'Timesheet saved as draft but not submitted'}

Please follow up with this employee.
      `.trim();

      await emailService.send({
        to: admin.email,
        subject,
        text: body,
      });

      console.log(`[ReminderScheduler] Escalated to admin: ${admin.email}`);
    }
  }

  private getEmailSubject(reminder: UserReminder): string {
    switch (reminder.reminderType) {
      case 'missing':
        return `[Reminder ${reminder.reminderNumber}] Please submit your timesheet for week ending ${reminder.weekEnding}`;
      case 'overdue':
        return `[Reminder ${reminder.reminderNumber}] Your draft timesheet needs to be submitted - Week ending ${reminder.weekEnding}`;
      case 'rejected':
        return `[Action Required] Your timesheet for week ending ${reminder.weekEnding} was rejected`;
      default:
        return `Timesheet Reminder - Week ending ${reminder.weekEnding}`;
    }
  }

  private getEmailBody(reminder: UserReminder): string {
    const greeting = `Hi ${reminder.firstName || 'there'},`;
    
    let message = '';
    switch (reminder.reminderType) {
      case 'missing':
        message = `This is a reminder to submit your timesheet for the week ending ${reminder.weekEnding}.\n\nPlease log in and create your timesheet as soon as possible.`;
        break;
      case 'overdue':
        message = `Your timesheet for the week ending ${reminder.weekEnding} has been saved as a draft but not yet submitted.\n\nPlease log in and submit your timesheet to ensure you get paid on time.`;
        break;
      case 'rejected':
        message = `Your timesheet for the week ending ${reminder.weekEnding} was rejected and requires your attention.\n\nPlease log in to review the rejection reason and resubmit your corrected timesheet.`;
        break;
    }

    return `${greeting}\n\n${message}\n\nThank you,\nPrestige Plumbing & Drains`;
  }

  private getEmailHtml(reminder: UserReminder): string {
    const body = this.getEmailBody(reminder);
    return `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        ${body.split('\n').map(line => `<p style="margin: 10px 0;">${line || '&nbsp;'}</p>`).join('')}
      </div>
    `;
  }

  getStatus() {
    return {
      running: !!this.cronJob,
      lastRunTime: this.lastRunTime,
      isJobRunning: this.isRunning,
      emailConfigured: emailService.isReady(),
      emailProvider: emailService.getStatus().provider,
    };
  }

  async runNow() {
    console.log('[ReminderScheduler] Manual run triggered');
    await this.runReminderJob();
  }
}

export const reminderScheduler = new ReminderScheduler();

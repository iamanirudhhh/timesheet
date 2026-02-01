import nodemailer from 'nodemailer';

export interface EmailConfig {
  provider: 'smtp' | 'sendgrid' | 'resend' | 'none';
  from: string;
  smtpHost?: string;
  smtpPort?: number;
  smtpUser?: string;
  smtpPass?: string;
  apiKey?: string;
}

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface EmailResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

class EmailService {
  private transporter: nodemailer.Transporter | null = null;
  private config: EmailConfig;
  private isConfigured: boolean = false;

  constructor() {
    this.config = this.loadConfig();
    this.initializeTransporter();
  }

  private loadConfig(): EmailConfig {
    const provider = (process.env.EMAIL_PROVIDER || 'none') as EmailConfig['provider'];
    
    return {
      provider,
      from: process.env.EMAIL_FROM || 'noreply@example.com',
      smtpHost: process.env.SMTP_HOST,
      smtpPort: parseInt(process.env.SMTP_PORT || '587'),
      smtpUser: process.env.SMTP_USER,
      smtpPass: process.env.SMTP_PASS,
      apiKey: process.env.EMAIL_API_KEY || process.env.SENDGRID_API_KEY || process.env.RESEND_API_KEY,
    };
  }

  private initializeTransporter() {
    if (this.config.provider === 'none') {
      console.log('[EmailService] No email provider configured. Emails will be logged but not sent.');
      this.isConfigured = false;
      return;
    }

    try {
      if (this.config.provider === 'smtp' && this.config.smtpHost) {
        this.transporter = nodemailer.createTransport({
          host: this.config.smtpHost,
          port: this.config.smtpPort,
          secure: this.config.smtpPort === 465,
          auth: this.config.smtpUser ? {
            user: this.config.smtpUser,
            pass: this.config.smtpPass,
          } : undefined,
        });
        this.isConfigured = true;
        console.log('[EmailService] SMTP transport configured');
      } else if (this.config.provider === 'sendgrid' && this.config.apiKey) {
        this.transporter = nodemailer.createTransport({
          host: 'smtp.sendgrid.net',
          port: 587,
          auth: {
            user: 'apikey',
            pass: this.config.apiKey,
          },
        });
        this.isConfigured = true;
        console.log('[EmailService] SendGrid transport configured');
      } else if (this.config.provider === 'resend' && this.config.apiKey) {
        this.transporter = nodemailer.createTransport({
          host: 'smtp.resend.com',
          port: 465,
          secure: true,
          auth: {
            user: 'resend',
            pass: this.config.apiKey,
          },
        });
        this.isConfigured = true;
        console.log('[EmailService] Resend transport configured');
      } else {
        console.log(`[EmailService] Provider ${this.config.provider} not fully configured`);
        this.isConfigured = false;
      }
    } catch (error) {
      console.error('[EmailService] Failed to initialize transporter:', error);
      this.isConfigured = false;
    }
  }

  async send(message: EmailMessage): Promise<EmailResult> {
    if (!this.isConfigured || !this.transporter) {
      console.log(`[EmailService] Would send email to ${message.to}: ${message.subject}`);
      console.log(`[EmailService] Body: ${message.text.substring(0, 200)}...`);
      return {
        success: true,
        messageId: `mock-${Date.now()}`,
        error: 'Email not configured - message logged only',
      };
    }

    try {
      const result = await this.transporter.sendMail({
        from: this.config.from,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html || message.text,
      });

      console.log(`[EmailService] Email sent to ${message.to}: ${result.messageId}`);
      return {
        success: true,
        messageId: result.messageId,
      };
    } catch (error: any) {
      console.error(`[EmailService] Failed to send email to ${message.to}:`, error);
      return {
        success: false,
        error: error.message || 'Unknown error',
      };
    }
  }

  isReady(): boolean {
    return this.isConfigured;
  }

  getStatus(): { configured: boolean; provider: string } {
    return {
      configured: this.isConfigured,
      provider: this.config.provider,
    };
  }
}

export const emailService = new EmailService();

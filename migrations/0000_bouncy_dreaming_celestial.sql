CREATE TABLE "admin_flags" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"flag_type" varchar NOT NULL,
	"timesheet_id" varchar,
	"user_id" varchar,
	"target_user_id" varchar,
	"details" jsonb,
	"status" varchar DEFAULT 'open' NOT NULL,
	"resolved_by" varchar,
	"resolved_at" timestamp,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" varchar,
	"target_user_id" varchar,
	"timesheet_id" varchar,
	"action" varchar NOT NULL,
	"details" jsonb,
	"previous_value" jsonb,
	"new_value" jsonb,
	"ip_address" varchar,
	"user_agent" text,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "compliance_rules" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rule_type" varchar NOT NULL,
	"rule_name" varchar NOT NULL,
	"rule_description" text,
	"threshold" numeric(5, 2) NOT NULL,
	"action" varchar DEFAULT 'flag' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" varchar,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "compliance_violations" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"timesheet_id" varchar NOT NULL,
	"rule_id" varchar NOT NULL,
	"day_of_week" varchar,
	"violation_details" jsonb,
	"acknowledged_by" varchar,
	"acknowledged_at" timestamp,
	"status" varchar DEFAULT 'open' NOT NULL,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "declaration_versions" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer NOT NULL,
	"declaration_text" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" varchar,
	"created_at" timestamp DEFAULT now(),
	"effective_from" timestamp DEFAULT now(),
	"effective_to" timestamp
);
--> statement-breakpoint
CREATE TABLE "distance_cache" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"from_address" text NOT NULL,
	"to_address" text NOT NULL,
	"normalized_from" text NOT NULL,
	"normalized_to" text NOT NULL,
	"distance_km" numeric(7, 1) NOT NULL,
	"duration_minutes" integer,
	"fetched_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "jobs" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_no" varchar NOT NULL,
	"address" text NOT NULL,
	"normalized_address" text NOT NULL,
	"client_name" varchar,
	"site_contact" varchar,
	"site_phone" varchar,
	"supervisor" varchar,
	"notes" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" varchar,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "jobs_job_no_unique" UNIQUE("job_no")
);
--> statement-breakpoint
CREATE TABLE "permissions" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" varchar NOT NULL,
	"permission" varchar NOT NULL,
	"granted" boolean DEFAULT true NOT NULL,
	"granted_by" varchar,
	"granted_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "reminder_logs" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" varchar NOT NULL,
	"week_ending" date NOT NULL,
	"reminder_type" varchar NOT NULL,
	"reminder_number" integer DEFAULT 1 NOT NULL,
	"sent_at" timestamp DEFAULT now() NOT NULL,
	"email_to" varchar,
	"email_subject" varchar,
	"email_status" varchar DEFAULT 'pending' NOT NULL,
	"error_message" text,
	"escalated_to" varchar,
	"escalated_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "reminder_schedules" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar NOT NULL,
	"is_enabled" boolean DEFAULT true NOT NULL,
	"days" jsonb NOT NULL,
	"time" varchar DEFAULT '17:00' NOT NULL,
	"timezone" varchar DEFAULT 'Australia/Sydney' NOT NULL,
	"target_group" varchar DEFAULT 'all' NOT NULL,
	"target_user_ids" jsonb,
	"is_escalation" boolean DEFAULT false NOT NULL,
	"template_type" varchar,
	"created_by" varchar,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "reminder_settings" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"is_enabled" boolean DEFAULT true NOT NULL,
	"reminder_day" integer DEFAULT 5 NOT NULL,
	"reminder_time" varchar DEFAULT '09:00' NOT NULL,
	"timezone" varchar DEFAULT 'Australia/Sydney' NOT NULL,
	"max_reminders" integer DEFAULT 3 NOT NULL,
	"reminder_interval_hours" integer DEFAULT 24 NOT NULL,
	"escalate_to_admin_after" integer DEFAULT 3 NOT NULL,
	"updated_by" varchar,
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "role_templates" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar NOT NULL,
	"description" text,
	"permissions" jsonb NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_by" varchar,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "role_templates_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"sid" varchar PRIMARY KEY NOT NULL,
	"sess" jsonb NOT NULL,
	"expire" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" varchar NOT NULL,
	"value" text NOT NULL,
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "settings_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "submission_reminders" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" varchar NOT NULL,
	"week_ending" date NOT NULL,
	"reminder_count" integer DEFAULT 0 NOT NULL,
	"last_reminder_sent_at" timestamp,
	"next_reminder_scheduled_at" timestamp,
	"escalated_to_admin" boolean DEFAULT false NOT NULL,
	"escalated_at" timestamp,
	"status" varchar DEFAULT 'pending' NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "timesheets" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" varchar NOT NULL,
	"employee_name" varchar NOT NULL,
	"week_ending" date NOT NULL,
	"monday" jsonb,
	"tuesday" jsonb,
	"wednesday" jsonb,
	"thursday" jsonb,
	"friday" jsonb,
	"saturday" jsonb,
	"sunday" jsonb,
	"total_hours" numeric(5, 2),
	"overtime_r1" numeric(5, 2),
	"overtime_r2" numeric(5, 2),
	"sick_leave" numeric(5, 2),
	"rdo" numeric(5, 2),
	"annual_leave" numeric(5, 2),
	"productivity" text,
	"total_kilometers" numeric(7, 2),
	"employee_signature" text,
	"foreman_signature" text,
	"signature_date" date,
	"signed_by_user_id" varchar,
	"signed_at" timestamp,
	"comments" text,
	"attachments" jsonb,
	"status" varchar DEFAULT 'draft' NOT NULL,
	"submitted_at" timestamp,
	"submitted_ip_address" varchar,
	"submitted_user_agent" text,
	"employee_declaration" boolean DEFAULT false,
	"foreman_approved_by" varchar,
	"foreman_approved_at" timestamp,
	"foreman_rejected_by" varchar,
	"foreman_rejected_at" timestamp,
	"foreman_rejection_reason" text,
	"approved_by" varchar,
	"approved_at" timestamp,
	"rejected_by" varchar,
	"rejected_at" timestamp,
	"rejection_reason" text,
	"pending_edit_by" varchar,
	"pending_edit_at" timestamp,
	"pending_edit_data" jsonb,
	"pending_edit_reason" text,
	"edit_approved_by" varchar,
	"edit_approved_at" timestamp,
	"original_data" jsonb,
	"edit_history" jsonb,
	"is_locked" boolean DEFAULT false,
	"locked_by" varchar,
	"locked_at" timestamp,
	"payroll_exported_at" timestamp,
	"payroll_exported_by" varchar,
	"payroll_export_id" varchar,
	"payroll_status" varchar,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" varchar,
	"first_name" varchar,
	"last_name" varchar,
	"profile_image_url" varchar,
	"role" integer DEFAULT 0 NOT NULL,
	"is_admin" integer DEFAULT 0 NOT NULL,
	"employment_start_date" date,
	"employment_end_date" date,
	"is_active" boolean DEFAULT true NOT NULL,
	"employment_type" varchar,
	"pay_category" varchar,
	"xero_employee_id" varchar,
	"xero_linked_at" timestamp,
	"xero_linked_by" varchar,
	"productivity_enabled" boolean DEFAULT false NOT NULL,
	"foreman_user_id" varchar,
	"is_apprentice" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "xero_export_logs" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"export_type" varchar NOT NULL,
	"export_format" varchar NOT NULL,
	"pay_period_start" date NOT NULL,
	"pay_period_end" date NOT NULL,
	"timesheet_ids" jsonb NOT NULL,
	"employee_ids" jsonb NOT NULL,
	"total_ordinary_hours" numeric(10, 2),
	"total_overtime_hours" numeric(10, 2),
	"total_leave_hours" numeric(10, 2),
	"exported_by" varchar NOT NULL,
	"exported_at" timestamp DEFAULT now(),
	"xero_pay_run_id" varchar,
	"status" varchar DEFAULT 'completed' NOT NULL,
	"error_message" text,
	"ip_address" varchar,
	"user_agent" text
);
--> statement-breakpoint
CREATE TABLE "xero_pay_item_mappings" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"timesheet_category" varchar NOT NULL,
	"xero_earnings_rate_id" varchar,
	"xero_earnings_rate_name" varchar,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" varchar,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "xero_pay_item_mappings_timesheet_category_unique" UNIQUE("timesheet_category")
);
--> statement-breakpoint
ALTER TABLE "admin_flags" ADD CONSTRAINT "admin_flags_timesheet_id_timesheets_id_fk" FOREIGN KEY ("timesheet_id") REFERENCES "public"."timesheets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_flags" ADD CONSTRAINT "admin_flags_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_flags" ADD CONSTRAINT "admin_flags_target_user_id_users_id_fk" FOREIGN KEY ("target_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_flags" ADD CONSTRAINT "admin_flags_resolved_by_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_target_user_id_users_id_fk" FOREIGN KEY ("target_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_timesheet_id_timesheets_id_fk" FOREIGN KEY ("timesheet_id") REFERENCES "public"."timesheets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compliance_rules" ADD CONSTRAINT "compliance_rules_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compliance_violations" ADD CONSTRAINT "compliance_violations_timesheet_id_timesheets_id_fk" FOREIGN KEY ("timesheet_id") REFERENCES "public"."timesheets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compliance_violations" ADD CONSTRAINT "compliance_violations_rule_id_compliance_rules_id_fk" FOREIGN KEY ("rule_id") REFERENCES "public"."compliance_rules"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compliance_violations" ADD CONSTRAINT "compliance_violations_acknowledged_by_users_id_fk" FOREIGN KEY ("acknowledged_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "declaration_versions" ADD CONSTRAINT "declaration_versions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permissions" ADD CONSTRAINT "permissions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permissions" ADD CONSTRAINT "permissions_granted_by_users_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reminder_logs" ADD CONSTRAINT "reminder_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reminder_logs" ADD CONSTRAINT "reminder_logs_escalated_to_users_id_fk" FOREIGN KEY ("escalated_to") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reminder_schedules" ADD CONSTRAINT "reminder_schedules_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reminder_settings" ADD CONSTRAINT "reminder_settings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_templates" ADD CONSTRAINT "role_templates_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submission_reminders" ADD CONSTRAINT "submission_reminders_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timesheets" ADD CONSTRAINT "timesheets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timesheets" ADD CONSTRAINT "timesheets_signed_by_user_id_users_id_fk" FOREIGN KEY ("signed_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timesheets" ADD CONSTRAINT "timesheets_foreman_approved_by_users_id_fk" FOREIGN KEY ("foreman_approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timesheets" ADD CONSTRAINT "timesheets_foreman_rejected_by_users_id_fk" FOREIGN KEY ("foreman_rejected_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timesheets" ADD CONSTRAINT "timesheets_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timesheets" ADD CONSTRAINT "timesheets_rejected_by_users_id_fk" FOREIGN KEY ("rejected_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timesheets" ADD CONSTRAINT "timesheets_pending_edit_by_users_id_fk" FOREIGN KEY ("pending_edit_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timesheets" ADD CONSTRAINT "timesheets_edit_approved_by_users_id_fk" FOREIGN KEY ("edit_approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timesheets" ADD CONSTRAINT "timesheets_locked_by_users_id_fk" FOREIGN KEY ("locked_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timesheets" ADD CONSTRAINT "timesheets_payroll_exported_by_users_id_fk" FOREIGN KEY ("payroll_exported_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "xero_export_logs" ADD CONSTRAINT "xero_export_logs_exported_by_users_id_fk" FOREIGN KEY ("exported_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "xero_pay_item_mappings" ADD CONSTRAINT "xero_pay_item_mappings_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "IDX_session_expire" ON "sessions" USING btree ("expire");
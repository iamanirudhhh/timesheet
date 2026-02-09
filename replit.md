# Prestige Plumbing & Drains Timesheet Application

## Overview

This project is a mobile-first timesheet management application designed for Prestige Plumbing & Drains employees. It enables workers to efficiently track daily hours, leave, travel, and job-related details through a weekly timesheet interface. The core purpose is to provide a streamlined, user-friendly experience for field workers while ensuring a professional and consistent design. The system aims for high utility and efficiency in timesheet management.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture

The frontend is built with React 18 and TypeScript using Vite. It leverages `shadcn/ui` components based on Radix UI, styled with Tailwind CSS following Material Design principles, and utilizes the Inter font. Responsive layouts are implemented with a mobile-first approach. State management is handled by TanStack Query for server state and React Hook Form with Zod for form state. Wouter is used for lightweight client-side routing, defining routes for the landing page, timesheet history, foreman inbox, and admin dashboards.

### Backend Architecture

The backend is an Express.js server in Node.js with TypeScript and ES modules, exposing a RESTful API. Key API categories include authentication, timesheet operations (draft, submit, retrieve, edit response), admin operations (user/timesheet management, approval, rejection, editing, locking, audit logs), principal-only operations (role updates, permission management, force actions, reminder settings, compliance rules, declaration versioning), and export functionalities (PDF/CSV for timesheets and audit logs). Authentication is integrated with Replit Auth using Passport.js and `connect-pg-simple` for PostgreSQL-backed session management. The server employs a robust middleware stack for parsing, logging, and security, including Helmet for security headers, rate limiting, and CSRF protection.

### Database Architecture

The application uses Neon serverless PostgreSQL with Drizzle ORM for type-safe schema definitions and migrations. The database schema includes tables for:

- **Sessions**: For Replit Auth persistence.
- **Users**: Employee details, roles, and status, including Xero integration fields.
- **Permissions**: Granular access control.
- **Audit Logs**: Comprehensive action history.
- **Timesheets**: Weekly records with detailed daily entries, approval workflow, and status tracking.
- **Settings**: System configurations.
- **Xero Pay Item Mappings**: Links timesheet categories to Xero earnings rates.
- **Xero Export Logs**: Tracks payroll exports.
- **Compliance Rules**: Defines break time and overtime monitoring.
- **Declarations**: Versioned legal text for timesheet submissions.
- **Overtime Policies**: Configurable overtime rules engine with support for multiple bands, rounding, and daily/weekly application.
- **Employee Pay Profiles**: Assigns overtime policies and base rates to users.

An Overtime Rules Engine calculates daily and weekly pay breakdowns, storing policy snapshots for historical accuracy. User roles (Employee, Administrator, Principal Admin) enforce access control throughout the system. Data validation is implemented using Drizzle-Zod schemas.

## External Dependencies

- **Authentication Service**: Replit Auth (OpenID Connect provider) for user identity and token management.
- **Database**: Neon Serverless PostgreSQL for persistent data storage.
- **Session Store**: `connect-pg-simple` for PostgreSQL-backed session management.
- **Font Service**: Google Fonts for the Inter font family.
- **Development Tools**: Replit-specific Vite plugins, TypeScript, and ESBuild.
- **Email Services**: Configurable for reminders (SMTP, SendGrid, Resend, or none).
- **Mapping Service**: Google Maps API for distance calculation (backend).
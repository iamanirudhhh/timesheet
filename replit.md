# Prestige Plumbing & Drains Timesheet Application

## Overview

This is a mobile-first timesheet management system for Prestige Plumbing & Drains employees. The application allows workers to track daily hours, leave, travel, and job details through a weekly timesheet interface. The system is designed for utility and efficiency, prioritizing mobile usability for field workers while maintaining a clean, professional design.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture

**Framework**: React 18 with TypeScript using Vite as the build tool and development server.

**UI Component Library**: shadcn/ui components built on Radix UI primitives, following the "new-york" style variant. This provides accessible, customizable components with consistent styling.

**Design System**: Material Design principles implemented through Tailwind CSS with custom design tokens. The system uses:
- Inter font family for clean readability
- Responsive grid layouts (mobile-first: single column → tablet: 2-column → desktop: 3-column)
- Custom spacing primitives (2, 4, 6, 8 Tailwind units)
- Card-based layouts with elevation shadows for visual hierarchy

**Styling**: Tailwind CSS with CSS custom properties for theming. The configuration includes:
- Custom border radius values (lg: 9px, md: 6px, sm: 3px)
- HSL color system with alpha value support
- Theme variables for light/dark mode support
- Hover and active state elevation utilities

**State Management**: 
- TanStack Query (React Query) for server state management and data fetching
- React Hook Form with Zod validation for form state
- Custom hooks for authentication state (`useAuth`)

**Routing**: Wouter for lightweight client-side routing with two main routes:
- Landing page (unauthenticated)
- Timesheet page (authenticated)

**Form Validation**: Zod schemas integrated with React Hook Form through `@hookform/resolvers`. Includes custom number coercion logic to handle empty strings and null values gracefully.

### Backend Architecture

**Framework**: Express.js server running on Node.js with TypeScript and ES modules.

**API Design**: RESTful API with the following endpoints:
- `GET /api/auth/user` - Fetch authenticated user information
- `POST /api/timesheets/draft` - Save timesheet as draft
- `POST /api/timesheets/submit` - Submit timesheet for approval
- `GET /api/timesheets` - Retrieve user's timesheets
- `POST /api/calculate-distance` - Calculate driving distance between two locations using Google Maps API

**Authentication**: Replit Auth integration using OpenID Connect (OIDC) with Passport.js strategy. Session management includes:
- PostgreSQL-backed session storage using `connect-pg-simple`
- 7-day session TTL
- Secure, HTTP-only cookies
- Token refresh mechanism with user claims

**Middleware Stack**:
- JSON body parsing with raw body preservation for webhooks
- URL-encoded form data support
- Request logging with duration tracking for API routes
- Authentication middleware for protected routes

**Development Server**: Vite dev server integrated with Express in middleware mode for hot module replacement during development.

### Database Architecture

**ORM**: Drizzle ORM with type-safe schema definitions and migrations.

**Database Provider**: Neon serverless PostgreSQL with WebSocket connections for serverless compatibility.

**Schema Design**:

1. **Sessions Table** - Required for Replit Auth session persistence
   - `sid` (primary key)
   - `sess` (JSONB for session data)
   - `expire` (timestamp with index)

2. **Users Table** - Employee information
   - `id` (UUID primary key)
   - `email` (unique)
   - `firstName`, `lastName`
   - `profileImageUrl`
   - `isAdmin` (integer flag: 0 = employee, 1 = admin)
   - Timestamps for created/updated

3. **Timesheets Table** - Weekly timesheet records
   - `id` (UUID primary key)
   - `userId` (foreign key to users)
   - `employeeName`, `weekEnding`
   - Daily entries (Monday-Sunday) stored as JSONB with structure:
     - start/finish times
     - calculated hours
     - job number
     - comments
     - travel hours
     - leave type
   - Aggregate fields: totalHours, overtime (R1/R2), leave types, totalTravel
   - `status` (draft/submitted/approved)
   - Timestamps

4. **Settings Table** - Admin configuration
   - Key-value pairs for system settings

**Data Validation**: Dual-layer validation using Drizzle-Zod schemas that generate both TypeScript types and Zod validators from the database schema.

### External Dependencies

**Authentication Service**: Replit Auth (OIDC provider)
- Issuer URL: `https://replit.com/oidc`
- Handles user identity, authentication flows, and token management
- Provides user profile information (email, name, profile image)

**Database**: Neon Serverless PostgreSQL
- Accessed via `@neondatabase/serverless` package
- Connection pooling for efficient resource usage
- WebSocket support for serverless environments
- Requires `DATABASE_URL` environment variable

**Session Store**: PostgreSQL via `connect-pg-simple`
- Sessions persisted to database instead of memory
- Automatic session cleanup based on TTL

**Font Service**: Google Fonts
- Inter font family loaded from Google Fonts CDN
- Variable font weights (100-900) with italic support

**Development Tools**:
- Replit-specific Vite plugins for runtime error overlay, cartographer (file mapping), and dev banner
- TypeScript compiler for type checking
- ESBuild for production builds

**Environment Requirements**:
- `DATABASE_URL` - PostgreSQL connection string (required)
- `SESSION_SECRET` - Secret for session encryption (required)
- `REPL_ID` - Replit application identifier (required for auth)
- `ISSUER_URL` - OIDC issuer URL (defaults to Replit)
- `NODE_ENV` - Environment flag (development/production)
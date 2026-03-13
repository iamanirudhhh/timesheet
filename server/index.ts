import express, { type Request, Response, NextFunction } from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { registerRoutes } from "./routes";
import { setupVite, serveStatic, log } from "./vite";

const app = express();

// Security headers with helmet - stricter in production
const isDevelopment = process.env.NODE_ENV !== 'production';
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: isDevelopment 
        ? ["'self'", "'unsafe-inline'", "'unsafe-eval'"] // Dev needs these for Vite HMR
        : ["'self'"], // Production: strict CSP
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      imgSrc: ["'self'", "data:", "https:", "blob:"],
      connectSrc: isDevelopment
        ? ["'self'", "https://replit.com", "wss:", "ws:"] // Dev needs WebSocket
        : ["'self'", "https://replit.com"], // Production: no WS
      frameSrc: ["'self'", "https://replit.com"],
    },
  },
  crossOriginEmbedderPolicy: false,
  crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
}));

// Global rate limiter - generous in dev, stricter in production
const globalLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: isDevelopment ? 500 : 100,
  message: { message: "Too many requests, please try again later." },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(globalLimiter);

// Strict rate limiter for auth endpoints - 10 attempts per 15 minutes
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  message: { message: "Too many login attempts, please try again after 15 minutes." },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true, // Only count failed attempts
});

// Apply auth limiter to login/auth routes
app.use("/api/login", authLimiter);
app.use("/api/auth", authLimiter);

// Rate limiter for sensitive admin actions - 20 per hour
const adminActionLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 20,
  message: { message: "Too many sensitive actions, please try again later." },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use("/api/principal", adminActionLimiter);
app.use("/api/admin/users/:id/role", adminActionLimiter);
app.use("/api/admin/users/:id/permissions", adminActionLimiter);

// Rate limiter for timesheet mutations - 30 per hour (covers draft saves and submissions)
const timesheetMutationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 30,
  message: { message: "Too many timesheet submissions, please try again later." },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use("/api/timesheets/draft", timesheetMutationLimiter);
app.use("/api/timesheets/submit", timesheetMutationLimiter);

// Rate limiter for admin approvals/rejections - 50 per hour
const adminApprovalLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 50,
  message: { message: "Too many approval actions, please try again later." },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use("/api/admin/timesheets/:id/approve", adminApprovalLimiter);
app.use("/api/admin/timesheets/:id/reject", adminApprovalLimiter);
app.use("/api/admin/timesheets/:id/edit", adminApprovalLimiter);

// CSRF protection - validate Origin header for mutating requests
const ALLOWED_ORIGINS = [
  'replit.com',
  '.replit.dev',
  '.repl.co',
  '.replit.app', // Production Replit apps
];

// Add custom production domains from environment if configured
if (process.env.ALLOWED_ORIGINS) {
  ALLOWED_ORIGINS.push(...process.env.ALLOWED_ORIGINS.split(','));
}

app.use((req: Request, res: Response, next: NextFunction) => {
  // Skip for safe methods
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }
  
  // Skip for non-API routes
  if (!req.path.startsWith('/api')) {
    return next();
  }
  
  // Check Origin or Referer header
  const origin = req.headers.origin || req.headers.referer;
  const host = req.headers.host;
  
  if (origin && host) {
    try {
      const originUrl = new URL(origin);
      const hostParts = host.split(':');
      const hostName = hostParts[0];
      
      // Check if origin matches host (same-origin)
      if (originUrl.hostname === hostName) {
        return next();
      }
      
      // Check if origin is in allowed list
      const isAllowed = ALLOWED_ORIGINS.some(allowed => {
        if (allowed.startsWith('.')) {
          return originUrl.hostname.endsWith(allowed);
        }
        return originUrl.hostname === allowed;
      });
      
      if (isAllowed) {
        return next();
      }
    } catch (e) {
      // Invalid URL, continue to check
    }
  }
  
  // For requests without Origin (same-origin browser requests), allow them
  // Note: This is safe for browser requests but APIs should require Origin
  if (!origin) {
    return next();
  }
  
  log(`CSRF blocked: Origin ${origin} does not match allowed origins`);
  return res.status(403).json({ message: "CSRF validation failed" });
});

declare module 'http' {
  interface IncomingMessage {
    rawBody: unknown
  }
}
app.use(express.json({
  verify: (req, _res, buf) => {
    req.rawBody = buf;
  }
}));
app.use(express.urlencoded({ extended: false }));

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "…";
      }

      log(logLine);
    }
  });

  next();
});

(async () => {
  const server = await registerRoutes(app);

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    res.status(status).json({ message });
    throw err;
  });

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (app.get("env") === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  // ALWAYS serve the app on the port specified in the environment variable PORT
  // Other ports are firewalled. Default to 5000 if not specified.
  // this serves both the API and the client.
  // It is the only port that is not firewalled.
  const port = parseInt(process.env.PORT || '5000', 10);

  // `reusePort` is not supported on all platforms (notably some Windows setups),
  // so only enable it where supported to avoid ENOTSUP errors.
  const listenOptions: any = {
    port,
    host: "0.0.0.0",
  };
  if (process.platform !== "win32") {
    listenOptions.reusePort = true;
  }

  server.listen(listenOptions, () => {
    log(`serving on port ${port}`);
  });
})();

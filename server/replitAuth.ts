import * as client from "openid-client";
import { Strategy, type VerifyFunction } from "openid-client/passport";

import passport from "passport";
import session from "express-session";
import type { Express, RequestHandler } from "express";
import memoize from "memoizee";
import connectPg from "connect-pg-simple";
import { storage } from "./storage";

const hasDatabaseUrl = !!process.env.DATABASE_URL;
const hasAuthEnv =
  !!process.env.REPL_ID &&
  !!process.env.SESSION_SECRET &&
  !!process.env.ISSUER_URL &&
  hasDatabaseUrl;

const getOidcConfig = memoize(
  async () => {
    return await client.discovery(
      new URL(process.env.ISSUER_URL ?? "https://replit.com/oidc"),
      process.env.REPL_ID!
    );
  },
  { maxAge: 3600 * 1000 }
);

export function getSession() {
  const sessionTtl = 7 * 24 * 60 * 60 * 1000; // 1 week

  // In full mode, use Postgres-backed session store.
  if (hasDatabaseUrl) {
    const pgStore = connectPg(session);
    const sessionStore = new pgStore({
      conString: process.env.DATABASE_URL,
      createTableIfMissing: false,
      ttl: sessionTtl,
      tableName: "sessions",
    });
    return session({
      secret: process.env.SESSION_SECRET!,
      store: sessionStore,
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        secure: true,
        maxAge: sessionTtl,
        sameSite: 'lax', // CSRF protection
      },
    });
  }

  // Fallback for "no database" mode: use in-memory store so the app can start.
  console.warn(
    "[Auth] DATABASE_URL not set – using in-memory session store. This is for local/dev only."
  );
  return session({
    secret: process.env.SESSION_SECRET || "dev-secret",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: false,
      maxAge: sessionTtl,
      sameSite: "lax",
    },
  });
}

function updateUserSession(
  user: any,
  tokens: client.TokenEndpointResponse & client.TokenEndpointResponseHelpers
) {
  user.claims = tokens.claims();
  user.access_token = tokens.access_token;
  user.refresh_token = tokens.refresh_token;
  user.expires_at = user.claims?.exp;
}

async function upsertUser(
  claims: any,
) {
  // In "no database" mode, skip user persistence.
  if (!hasDatabaseUrl) {
    return;
  }

  await storage.upsertUser({
    id: claims["sub"],
    email: claims["email"],
    firstName: claims["first_name"],
    lastName: claims["last_name"],
    profileImageUrl: claims["profile_image_url"],
  });
}

const DEV_USER_ID = "dev-principal-admin";
const DEV_USER = {
  id: DEV_USER_ID,
  email: "admin@prestigeplumbing.com",
  firstName: "Dev",
  lastName: "Admin",
  profileImageUrl: null,
};

async function setupDevAuth(app: Express) {
  app.set("trust proxy", 1);
  app.use(getSession());

  if (hasDatabaseUrl) {
    await storage.upsertUser(DEV_USER);
    const existingUser = await storage.getUser(DEV_USER_ID);
    if (!existingUser || existingUser.role !== 2) {
      await storage.updateUser(DEV_USER_ID, { role: 2, isAdmin: 1 });
    }
  }
  console.log("[DEV MODE] Auto-login enabled as Principal Admin (Dev Admin)");

  app.use((req: any, _res, next) => {
    req.user = {
      claims: { sub: DEV_USER_ID },
      expires_at: Math.floor(Date.now() / 1000) + 86400,
    };
    req.isAuthenticated = () => true;
    next();
  });

  app.get("/api/login", (_req, res) => res.redirect("/"));
  app.get("/api/callback", (_req, res) => res.redirect("/"));
  app.get("/api/logout", (_req, res) => res.redirect("/"));
}

export async function setupAuth(app: Express) {
  // If we don't have full auth configuration, run in "no-auth" dev mode:
  // - in-memory sessions
  // - every request is treated as authenticated as the dev admin user
  if (!hasAuthEnv) {
    console.warn(
      "[Auth] REPL_ID / SESSION_SECRET / ISSUER_URL / DATABASE_URL not fully configured – running with NO AUTH. All requests are treated as a dev admin user. Do not use this in production."
    );
    app.set("trust proxy", 1);
    app.use(getSession());

    app.use((req: any, _res, next) => {
      req.user = {
        claims: { sub: DEV_USER_ID },
        expires_at: Math.floor(Date.now() / 1000) + 86400,
      };
      req.isAuthenticated = () => true;
      next();
    });

    app.get("/api/login", (_req, res) => res.redirect("/"));
    app.get("/api/callback", (_req, res) => res.redirect("/"));
    app.get("/api/logout", (_req, res) => res.redirect("/"));
    return;
  }

  if (process.env.DEV_MODE === "true") {
    return setupDevAuth(app);
  }

  app.set("trust proxy", 1);
  app.use(getSession());
  app.use(passport.initialize());
  app.use(passport.session());

  const config = await getOidcConfig();

  const verify: VerifyFunction = async (
    tokens: client.TokenEndpointResponse & client.TokenEndpointResponseHelpers,
    verified: passport.AuthenticateCallback
  ) => {
    const user = {};
    updateUserSession(user, tokens);
    await upsertUser(tokens.claims());
    verified(null, user);
  };

  const registeredStrategies = new Set<string>();

  const ensureStrategy = (domain: string) => {
    const strategyName = `replitauth:${domain}`;
    if (!registeredStrategies.has(strategyName)) {
      const strategy = new Strategy(
        {
          name: strategyName,
          config,
          scope: "openid email profile offline_access",
          callbackURL: `https://${domain}/api/callback`,
        },
        verify,
      );
      passport.use(strategy);
      registeredStrategies.add(strategyName);
    }
  };

  passport.serializeUser((user: Express.User, cb) => cb(null, user));
  passport.deserializeUser((user: Express.User, cb) => cb(null, user));

  app.get("/api/login", (req, res, next) => {
    ensureStrategy(req.hostname);
    passport.authenticate(`replitauth:${req.hostname}`, {
      prompt: "login consent",
      scope: ["openid", "email", "profile", "offline_access"],
    })(req, res, next);
  });

  app.get("/api/callback", (req, res, next) => {
    ensureStrategy(req.hostname);
    passport.authenticate(`replitauth:${req.hostname}`, {
      successReturnToOrRedirect: "/",
      failureRedirect: "/api/login",
    })(req, res, next);
  });

  app.get("/api/logout", (req, res) => {
    req.logout(() => {
      res.redirect(
        client.buildEndSessionUrl(config, {
          client_id: process.env.REPL_ID!,
          post_logout_redirect_uri: `${req.protocol}://${req.hostname}`,
        }).href
      );
    });
  });
}

export const isAuthenticated: RequestHandler = async (req, res, next) => {
  // When auth is disabled, allow all requests through.
  if (!hasAuthEnv) {
    return next();
  }

  const user = req.user as any;

  if (!req.isAuthenticated() || !user.expires_at) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const now = Math.floor(Date.now() / 1000);
  if (now > user.expires_at) {
    const refreshToken = user.refresh_token;
    if (!refreshToken) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    try {
      const config = await getOidcConfig();
      const tokenResponse = await client.refreshTokenGrant(config, refreshToken);
      updateUserSession(user, tokenResponse);
    } catch (error) {
      return res.status(401).json({ message: "Unauthorized" });
    }
  }

  const userId = user.claims?.sub;
  if (userId && hasDatabaseUrl) {
    const dbUser = await storage.getUser(userId);
    if (dbUser && dbUser.isActive === false) {
      return res.status(403).json({ message: "Account is deactivated. Contact your administrator." });
    }
  }

  return next();
};

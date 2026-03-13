import { Pool, neonConfig } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-serverless';
import ws from "ws";
import * as schema from "@shared/schema";

neonConfig.webSocketConstructor = ws;

const hasDatabaseUrl = !!process.env.DATABASE_URL;

export const pool = hasDatabaseUrl
  ? new Pool({ connectionString: process.env.DATABASE_URL })
  : null;

// When DATABASE_URL is not set, export a proxy that clearly fails on use
// so the server can start, but any DB-backed route will respond with an error.
export const db = hasDatabaseUrl
  ? drizzle({ client: pool as Pool, schema })
  : new Proxy(
      {},
      {
        get() {
          throw new Error(
            "Database is not configured (missing DATABASE_URL). This instance is running without a database.",
          );
        },
      },
    ) as any;

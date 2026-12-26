import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import { env } from "#/env";
import * as schema from "./schema";

const pool = new Pool({
	connectionString: env.DATABASE_URL,
	connectionTimeoutMillis: 10_000,
	// Opening a connection takes several round trips, so keep idle ones around
	// instead of dropping them after pg's default of 10 seconds.
	idleTimeoutMillis: 5 * 60_000,
	keepAlive: true,
});

// Without a listener, an idle connection closed by the database would crash
// the server. The pool replaces it on the next query.
pool.on("error", (error) => {
	console.error("Idle database connection closed:", error.message);
});

export const db = drizzle(pool, { schema });

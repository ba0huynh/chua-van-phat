/** Applies pending migrations from ./drizzle. Runs each time the container starts. */
import { config } from "dotenv";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";

config({ path: [".env.local", ".env"], quiet: true });

async function main() {
	const client = new Client({ connectionString: process.env.DATABASE_URL });
	await client.connect();
	try {
		await migrate(drizzle(client), { migrationsFolder: "drizzle" });
		console.log("Database is up to date.");
	} finally {
		await client.end();
	}
}

main().catch((error) => {
	console.error("Migration failed:", error);
	process.exit(1);
});

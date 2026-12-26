/** Removes the admin role from an existing account: bun run remove-admin someone@example.com */
import { config } from "dotenv";
import { Client } from "pg";

config({ path: [".env.local", ".env"], quiet: true });

async function main() {
	const email = process.argv[2]?.trim().toLowerCase();
	if (!email) throw new Error("Pass the email of an existing account.");

	const client = new Client({ connectionString: process.env.DATABASE_URL });
	await client.connect();
	try {
		const { rowCount } = await client.query(
			`update "user" set role = 'user', updated_at = now() where email = $1`,
			[email],
		);
		if (!rowCount) throw new Error(`No account uses ${email}.`);
		console.log(`${email} is no longer an admin.`);
	} finally {
		await client.end();
	}
}

main().catch((error) => {
	console.error(error instanceof Error ? error.message : error);
	process.exit(1);
});

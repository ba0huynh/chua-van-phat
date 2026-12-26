import { DrizzleQueryError } from "drizzle-orm";

export const EMAIL_TAKEN = "Email này đã có tài khoản.";

export const isUniqueViolation = (error: unknown) =>
	error instanceof DrizzleQueryError &&
	(error.cause as { code?: string } | undefined)?.code === "23505";

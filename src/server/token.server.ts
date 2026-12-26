import { createHash, randomBytes } from "node:crypto";

export const createToken = () => randomBytes(32).toString("base64url");

/** Tokens are long and random, so a fast hash is enough here, unlike for passwords. */
export const hashToken = (token: string) =>
	createHash("sha256").update(token).digest("base64url");
